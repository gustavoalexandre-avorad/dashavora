/* eslint-disable @typescript-eslint/no-explicit-any */
import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Deal, Stage, CustomValue } from "./metrics";

export const getWorkspace = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { pipedriveConfig } = await import("./pipedrive.server");
    const { supabase, userId } = context;
    const [{ data: memberships }, { data: prefs }, { data: connections }] = await Promise.all([
      supabase.from("organization_members").select("role, organization_id, organizations(id, name)").eq("user_id", userId),
      supabase.from("user_preferences").select("*").eq("user_id", userId).maybeSingle(),
      supabase.from("pipedrive_connections").select("*").order("created_at"),
    ]);
    const orgs = (memberships ?? []).map((m) => ({ id: m.organization_id, name: m.organizations?.name ?? "Clínica", role: m.role }));
    const activeOrgId = prefs?.active_organization_id && orgs.some((o) => o.id === prefs.active_organization_id) ? prefs.active_organization_id : orgs[0]?.id ?? null;
    const orgConnections = (connections ?? []).filter((c) => c.organization_id === activeOrgId);
    const activeConnection = orgConnections.find((c) => c.id === prefs?.active_connection_id) ?? orgConnections[0] ?? null;
    return {
      appConfigured: pipedriveConfig().configured,
      orgs,
      activeOrgId,
      role: orgs.find((o) => o.id === activeOrgId)?.role ?? null,
      connections: orgConnections,
      activeConnection,
    };
  });

export const setActive = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ organizationId: z.string().uuid().optional(), connectionId: z.string().uuid().nullable().optional() }))
  .handler(async ({ context, data }) => {
    const patch: { user_id: string; updated_at: string; active_organization_id?: string; active_connection_id?: string | null } = { user_id: context.userId, updated_at: new Date().toISOString() };
    if (data.organizationId) patch.active_organization_id = data.organizationId;
    if (data.connectionId !== undefined) patch.active_connection_id = data.connectionId;
    const { error } = await context.supabase.from("user_preferences").upsert(patch);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const startPipedriveOAuth = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ organizationId: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { pipedriveConfig, redirectUriFor } = await import("./pipedrive.server");
    const cfg = pipedriveConfig();
    if (!cfg.configured) throw new Error("O aplicativo Pipedrive ainda não foi configurado pelo administrador.");
    const { data: role } = await context.supabase.rpc("org_role_of", { _org: data.organizationId, _user: context.userId });
    if (role !== "owner" && role !== "manager") throw new Error("Apenas proprietários e gestores podem conectar o Pipedrive.");
    const state = crypto.randomUUID() + crypto.randomUUID().replace(/-/g, "");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const origin = new URL(getRequest().url).origin;
    const { error } = await supabaseAdmin.from("oauth_states").insert({ state, user_id: context.userId, organization_id: data.organizationId, return_origin: origin });
    if (error) throw new Error(error.message);
    const url = new URL("https://oauth.pipedrive.com/oauth/authorize");
    url.searchParams.set("client_id", cfg.clientId!);
    url.searchParams.set("redirect_uri", redirectUriFor(origin));
    url.searchParams.set("state", state);
    return { url: url.toString() };
  });

export const updateConnectionMapping = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      connectionId: z.string().uuid(),
      primary_pipeline_id: z.number().int().nullable().optional(),
      scheduled_stage_id: z.number().int().nullable().optional(),
      attended_stage_id: z.number().int().nullable().optional(),
      source_field_key: z.string().max(100).nullable().optional(),
    }),
  )
  .handler(async ({ context, data }) => {
    const { connectionId, ...rest } = data;
    const patch = Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined)) as {
      primary_pipeline_id?: number | null; scheduled_stage_id?: number | null; attended_stage_id?: number | null; source_field_key?: string | null;
    };
    const { error } = await context.supabase.from("pipedrive_connections").update(patch).eq("id", connectionId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const disconnectPipedrive = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ connectionId: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { error, count } = await context.supabase.from("pipedrive_connections").delete({ count: "exact" }).eq("id", data.connectionId);
    if (error) throw new Error(error.message);
    if (!count) throw new Error("Somente o proprietário pode remover a conexão.");
    return { ok: true };
  });

export interface FieldMeta {
  key: string;
  name: string;
  type: string;
  scope: "deal" | "person";
  options?: { id: string; label: string }[] | undefined;
}

export interface PipedriveData {
  deals: Deal[];
  stages: Stage[];
  pipelines: { id: number; name: string }[];
  users: { id: number; name: string }[];
  fields: FieldMeta[];
  lostReasons: string[];
  fetchedAt: string;
  truncated: boolean;
  companyDomain: string | null;
}

const MAX_DEALS = 5000;
const FILTERABLE = new Set(["enum", "set", "varchar", "varchar_auto", "text", "double", "monetary", "date", "user", "int", "phone"]);

export const getPipedriveData = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ connectionId: z.string().uuid() }))
  .handler(async ({ context, data }): Promise<PipedriveData> => {
    // RLS confirms the caller belongs to the connection's organization.
    const { data: conn } = await context.supabase.from("pipedrive_connections").select("*").eq("id", data.connectionId).maybeSingle();
    if (!conn || !conn.api_domain) throw new Error("Conexão não encontrada ou sem permissão.");
    const { getAccess, pdGet } = await import("./pipedrive.server");
    const access = await getAccess(conn.id, conn.api_domain);

    type Resp<T> = { data: T | null; additional_data?: { pagination?: { more_items_in_collection: boolean; next_start: number } } };
    const [stagesR, pipelinesR, usersR, dealFieldsR] = await Promise.all([
      pdGet<Resp<{ id: number; name: string; pipeline_id: number; order_nr: number }[]>>(access, "/stages"),
      pdGet<Resp<{ id: number; name: string }[]>>(access, "/pipelines"),
      pdGet<Resp<{ id: number; name: string }[]>>(access, "/users"),
      pdGet<Resp<{ key: string; name: string; field_type: string; edit_flag: boolean; options?: { id: number | string; label: string }[] }[]>>(access, "/dealFields", { limit: 500 }),
    ]);

    const toMeta = (f: { key: string; name: string; field_type: string; options?: { id: number | string; label: string }[] }, scope: "deal" | "person"): FieldMeta => ({
      key: scope === "person" ? `person:${f.key}` : f.key,
      name: f.name,
      type: f.field_type,
      scope,
      options: f.options?.map((o) => ({ id: String(o.id), label: o.label })),
    });
    const dealCustom = (dealFieldsR.data ?? []).filter((f) => f.edit_flag && FILTERABLE.has(f.field_type)).map((f) => toMeta(f, "deal"));
    const builtin = (dealFieldsR.data ?? []).filter((f) => !f.edit_flag && ["origin", "channel", "label", "lost_reason"].includes(f.key)).map((f) => toMeta(f, "deal"));
    const fields = [...builtin, ...dealCustom];
    const usersById = new Map((usersR.data ?? []).map((u) => [u.id, u.name]));
    const optLabel = (f: FieldMeta, raw: unknown): CustomValue => {
      if (raw === null || raw === undefined || raw === "") return null;
      if (f.type === "enum") return [f.options?.find((o) => o.id === String(raw))?.label ?? String(raw)];
      if (f.type === "set") return String(raw).split(",").map((id) => f.options?.find((o) => o.id === id.trim())?.label ?? id.trim());
      if (f.type === "user") {
        const id = typeof raw === "object" ? (raw as { id: number }).id : Number(raw);
        return [usersById.get(id) ?? String(id)];
      }
      if (typeof raw === "object") return (raw as { name?: string; value?: string }).name ?? (raw as { value?: string }).value ?? null;
      return typeof raw === "number" ? raw : String(raw);
    };

    const deals: Deal[] = [];
    const lost = new Set<string>();
    let start = 0;
    let truncated = false;
    while (true) {
      const r = await pdGet<Resp<any[]>>(access, "/deals", { status: "all_not_deleted", start, limit: 500 });
      for (const d of r.data ?? []) {
        const owner = d.user_id as { id: number; name: string } | number;
        const custom: Record<string, CustomValue> = {};
        for (const f of fields) custom[f.key] = optLabel(f, d[f.key]);
        if (d.lost_reason) lost.add(String(d.lost_reason));
        deals.push({
          id: d.id as number,
          title: String(d.title ?? ""),
          value: Number(d.value ?? 0),
          status: d.status as Deal["status"],
          stageId: d.stage_id as number,
          pipelineId: d.pipeline_id as number,
          ownerId: typeof owner === "object" ? owner.id : owner,
          ownerName: typeof owner === "object" ? owner.name : usersById.get(owner) ?? "—",
          addTime: String(d.add_time ?? ""),
          wonTime: (d.won_time as string) ?? null,
          lostReason: (d.lost_reason as string) ?? null,
          activitiesCount: Number(d.done_activities_count ?? 0),
          orgName: (d.org_name as string) ?? null,
          personName: (d.person_name as string) ?? null,
          custom,
        });
      }
      const p = r.additional_data?.pagination;
      if (!p?.more_items_in_collection) break;
      if (deals.length >= MAX_DEALS) {
        truncated = true;
        break;
      }
      start = p.next_start;
    }

    await context.supabase.from("pipedrive_connections").update({ last_synced_at: new Date().toISOString() }).eq("id", conn.id);

    return {
      deals,
      stages: (stagesR.data ?? []).map((s) => ({ id: s.id, name: s.name, pipelineId: s.pipeline_id, order: s.order_nr })),
      pipelines: (pipelinesR.data ?? []).map((p) => ({ id: p.id, name: p.name })),
      users: (usersR.data ?? []).map((u) => ({ id: u.id, name: u.name })),
      fields,
      lostReasons: [...lost],
      fetchedAt: new Date().toISOString(),
      truncated,
      companyDomain: conn.company_domain,
    };
  });
