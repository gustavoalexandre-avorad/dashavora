/* eslint-disable @typescript-eslint/no-explicit-any */
import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Deal, Stage, CustomValue } from "./metrics";
import { canViewClientPanels } from "./access-policy";

export const getWorkspace = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { pipedriveConfig } = await import("./pipedrive.server");
    const { supabase, userId } = context;
    const [membershipsR, prefsR, adminR, orgsR] = await Promise.all([
      supabase.from("organization_members").select("role, organization_id").eq("user_id", userId).eq("status", "active"),
      supabase.from("user_preferences").select("active_organization_id,active_connection_id").eq("user_id", userId).maybeSingle(),
      supabase.rpc("has_role", { _user_id: userId, _role: "admin" }),
      supabase.from("organizations").select("id,name,status,hidden_tabs").eq("status", "active").order("name"),
    ]);
    for (const result of [membershipsR, prefsR, adminR, orgsR]) if (result.error) throw new Error(result.error.message);
    const memberships = membershipsR.data; const prefs = prefsR.data;
    const platformAdmin = adminR.data === true;
    const orgs = (orgsR.data ?? []).filter((o) => canViewClientPanels(platformAdmin, (memberships ?? []).some((m) => m.organization_id === o.id), o.status))
      .map((o) => ({ id: o.id, name: o.name, hidden_tabs: o.hidden_tabs, role: memberships?.find((m) => m.organization_id === o.id)?.role ?? null }));
    const activeOrgId = prefs?.active_organization_id && orgs.some((o) => o.id === prefs.active_organization_id) ? prefs.active_organization_id : orgs[0]?.id ?? null;
    const connectionsR = activeOrgId ? await supabase.from("pipedrive_connections").select("id,organization_id,company_name,company_domain,pipedrive_user_name,primary_pipeline_id,status,last_synced_at,created_at,scheduled_stage_id,attended_stage_id,source_field_key,webhook_id").eq("organization_id", activeOrgId).order("created_at") : { data: [], error: null };
    if (connectionsR.error) throw new Error(connectionsR.error.message);
    const connections = connectionsR.data;
    const orgConnections = (connections ?? []).filter((c) => c.organization_id === activeOrgId);
    const activeConnection = orgConnections.find((c) => c.id === prefs?.active_connection_id) ?? orgConnections[0] ?? null;
    return {
      appConfigured: pipedriveConfig().configured,
      platformAdmin,
      orgs,
      activeOrgId,
      role: orgs.find((o) => o.id === activeOrgId)?.role ?? null,
      connections: orgConnections,
      activeConnection,
      hiddenTabs: orgs.find((o) => o.id === activeOrgId)?.hidden_tabs ?? [],
    };
  });

export const setActive = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ organizationId: z.string().uuid().optional(), connectionId: z.string().uuid().nullable().optional() }))
  .handler(async ({ context, data }) => {
    const { data: prefs } = await context.supabase.from("user_preferences").select("active_organization_id").eq("user_id", context.userId).maybeSingle();
    const orgId = data.organizationId ?? prefs?.active_organization_id;
    if (!orgId) throw new Error("Clínica não autorizada.");
    const [adminR, memberR, orgR] = await Promise.all([
      context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" }),
      context.supabase.rpc("is_org_member", { _org: orgId, _user: context.userId }),
      context.supabase.from("organizations").select("status").eq("id", orgId).maybeSingle(),
    ]);
    if (adminR.error || memberR.error || orgR.error || !canViewClientPanels(adminR.data === true, memberR.data === true, orgR.data?.status ?? "")) throw new Error("Clínica não autorizada.");
    if (data.connectionId) {
      const { data: connection, error } = await context.supabase.from("pipedrive_connections").select("organization_id").eq("id", data.connectionId).maybeSingle();
      if (error || !connection || connection.organization_id !== orgId) throw new Error("Conexão não pertence à clínica selecionada.");
    }
    const patch: { user_id: string; updated_at: string; active_organization_id?: string; active_connection_id?: string | null } = { user_id: context.userId, updated_at: new Date().toISOString() };
    if (data.organizationId) { patch.active_organization_id = data.organizationId; patch.active_connection_id = null; }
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
    if (!cfg.configured || !cfg.clientId) throw new Error("O aplicativo Pipedrive ainda não foi configurado pelo administrador.");
    const { data: role } = await context.supabase.rpc("org_role_of", { _org: data.organizationId, _user: context.userId });
    if (role !== "owner" && role !== "manager") throw new Error("Apenas proprietários e gestores podem conectar o Pipedrive.");
    const state = crypto.randomUUID() + crypto.randomUUID().replace(/-/g, "");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const origin = new URL(getRequest().url).origin;
    const { error } = await supabaseAdmin.from("oauth_states").insert({ state, user_id: context.userId, organization_id: data.organizationId, return_origin: origin });
    if (error) throw new Error(error.message);
    const url = new URL("https://oauth.pipedrive.com/oauth/authorize");
    url.searchParams.set("client_id", cfg.clientId);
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
    const { error, count } = await context.supabase.from("pipedrive_connections").update(patch, { count: "exact" }).eq("id", connectionId);
    if (error) throw new Error(error.message);
    if (!count) throw new Error("Sem permissão para alterar o mapeamento.");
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
  partialSince?: string | null;
  companyDomain: string | null;
  filterId?: number;
}

export interface PipedriveDealFilter { id: number; name: string }

export const getPipedriveFilters = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ connectionId: z.string().uuid() }))
  .handler(async ({ context, data }): Promise<PipedriveDealFilter[]> => {
    const { data: conn, error } = await context.supabase.from("pipedrive_connections").select("id,api_domain").eq("id", data.connectionId).maybeSingle();
    if (error || !conn?.api_domain) throw new Error("Conexão não encontrada ou sem permissão.");
    const apiDomain = conn.api_domain;
    const { getAccess, pdGet, dealFiltersCache } = await import("./pipedrive.server");
    return dealFiltersCache.get(conn.id, async () => {
      const access = await getAccess(conn.id, apiDomain);
      const response = await pdGet<{ data: PipedriveDealFilter[] | null }>(access, "/filters", { type: "deals" });
      return (response.data ?? []).map(({ id, name }) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
    });
  });

const FILTERABLE = new Set(["enum", "set", "varchar", "varchar_auto", "text", "double", "monetary", "date", "user", "int", "phone"]);

/** Mapping needs metadata only, never the full CRM history. */
export const getPipedriveMetadata = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ connectionId: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { data: conn, error } = await context.supabase.from("pipedrive_connections").select("id,api_domain").eq("id", data.connectionId).maybeSingle();
    if (error || !conn?.api_domain) throw new Error("Conexão não encontrada ou sem permissão.");
    const { getAccess, pdGet } = await import("./pipedrive.server");
    const access = await getAccess(conn.id, conn.api_domain);
    type Resp<T> = { data: T[] | null };
    const [stages, pipelines, fields] = await Promise.all([
      pdGet<Resp<{ id: number; name: string; pipeline_id: number; order_nr: number }>>(access, "/stages", { limit: 500 }, "v2"),
      pdGet<Resp<{ id: number; name: string }>>(access, "/pipelines", { limit: 500 }, "v2"),
      pdGet<Resp<{ key: string; name: string; field_type: string; edit_flag: boolean }>>(access, "/dealFields", { limit: 500 }),
    ]);
    return {
      stages: (stages.data ?? []).map(s => ({ id: s.id, name: s.name, pipelineId: s.pipeline_id, order: s.order_nr })),
      pipelines: pipelines.data ?? [],
      fields: (fields.data ?? []).filter(f => f.edit_flag ? FILTERABLE.has(f.field_type) : ["origin", "channel", "label", "lost_reason"].includes(f.key)).map(f => ({ key: f.key, name: f.name })),
    };
  });

export const getPipedriveData = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ connectionId: z.string().uuid(), force: z.boolean().optional(), filterId: z.number().int().positive().optional(), since: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/).optional() }))
  .handler(async ({ context, data }): Promise<Response> => {
    // RLS confirms the caller belongs to the connection's organization.
    const { data: conn } = await context.supabase.from("pipedrive_connections").select("id,organization_id,api_domain,company_domain").eq("id", data.connectionId).maybeSingle();
    if (!conn || !conn.api_domain) throw new Error("Conexão não encontrada ou sem permissão.");
    const apiDomain = conn.api_domain;
    const { getAccess, pdGet, datasetCache } = await import("./pipedrive.server");
    const dataset = await datasetCache.get(`${conn.organization_id}:${conn.id}${data.filterId ? `:filter:${data.filterId}` : ""}${data.since ? `:since:${data.since}` : ""}`, async (): Promise<PipedriveData> => {
    const started = Date.now();
    const { READ_BUDGET_MS } = await import("./provider-policy");
    const deadline = started + READ_BUDGET_MS;
    const access = await getAccess(conn.id, apiDomain);

    type Resp<T> = { data: T | null; additional_data?: { pagination?: { more_items_in_collection: boolean; next_start: number } } };
    const [stagesR, pipelinesR, usersR, dealFieldsR] = await Promise.all([
      pdGet<Resp<{ id: number; name: string; pipeline_id: number; order_nr: number }[]>>(access, "/stages", { limit: 500 }, "v2", deadline),
      pdGet<Resp<{ id: number; name: string }[]>>(access, "/pipelines", { limit: 500 }, "v2", deadline),
      pdGet<Resp<{ id: number; name: string }[]>>(access, "/users", {}, "v1", deadline),
      pdGet<Resp<{ key: string; name: string; field_type: string; edit_flag: boolean; options?: { id: number | string; label: string }[] }[]>>(access, "/dealFields", { limit: 500 }, "v1", deadline),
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
      const option = (value: unknown) => {
        const id = typeof value === "object" && value ? (value as { id?: unknown }).id : value;
        const label = typeof value === "object" && value ? (value as { label?: string }).label : undefined;
        return label ?? f.options?.find((o) => o.id === String(id))?.label ?? String(id);
      };
      if (f.type === "enum") return [option(raw)];
      if (f.type === "set") return (Array.isArray(raw) ? raw : String(raw).split(",").map((id) => id.trim())).map(option);
      if (f.type === "user") {
        const id = typeof raw === "object" ? (raw as { id: number }).id : Number(raw);
        return [usersById.get(id) ?? String(id)];
      }
      if (typeof raw === "object") return (raw as { name?: string; value?: string }).name ?? (raw as { value?: string }).value ?? null;
      return typeof raw === "number" ? raw : String(raw);
    };

    const deals: Deal[] = [];
    const lost = new Set<string>();
    const truncated = false;
    const seenIds = new Set<number>();
    const { readAllDeals } = await import("./deal-reader");
    const pages = await readAllDeals<any>(
      (path, params) => pdGet(access, path, params, "v2", deadline),
      (rows) => { for (const d of rows) {
        if (seenIds.has(Number(d.id))) continue;
        seenIds.add(Number(d.id));
        const owner = d.owner_id as number;
        const custom: Record<string, CustomValue> = {};
        for (const f of fields) {
          const value = optLabel(f, d.custom_fields?.[f.key] ?? d[f.key]);
          if (value !== null) custom[f.key] = value;
        }
        if (d.lost_reason) lost.add(String(d.lost_reason));
        deals.push({
          id: d.id as number,
          title: String(d.title ?? ""),
          value: Number(d.value ?? 0),
          currency: String(d.currency ?? ""),
          status: d.status as Deal["status"],
          stageId: d.stage_id as number,
          pipelineId: d.pipeline_id as number,
          ownerId: Number(owner ?? 0),
          ownerName: usersById.get(Number(owner)) ?? "—",
          addTime: String(d.add_time ?? ""),
          wonTime: (d.won_time as string) ?? null,
          stageChangeTime: (d.stage_change_time as string) ?? null,
          lostReason: (d.lost_reason as string) ?? null,
          activitiesCount: Number(d.done_activities_count ?? 0),
          orgName: (d.org_name as string) ?? null,
          personName: (d.person_name as string) ?? null,
          custom,
        });
      } },
      Date.now(),
      data.since,
      data.filterId,
    );

    if (!data.since) await context.supabase.from("pipedrive_connections").update({ last_synced_at: new Date().toISOString() }).eq("id", conn.id);

    console.info("pipedrive_dataset", { connectionId: conn.id, durationMs: Date.now() - started, deals: deals.length, pages });
    return {
      deals,
      stages: (stagesR.data ?? []).map((s) => ({ id: s.id, name: s.name, pipelineId: s.pipeline_id, order: s.order_nr })),
      pipelines: (pipelinesR.data ?? []).map((p) => ({ id: p.id, name: p.name })),
      users: (usersR.data ?? []).map((u) => ({ id: u.id, name: u.name })),
      fields,
      lostReasons: [...lost],
      fetchedAt: new Date().toISOString(),
      truncated,
      partialSince: data.since ?? null,
      companyDomain: conn.company_domain,
      ...(data.filterId ? { filterId: data.filterId } : {}),
    };
    }, data.force);
    const started = Date.now();
    const { compactCustom } = await import("./compact-custom");
    const json = JSON.stringify({ ...dataset, deals: dataset.deals.map((deal) => ({ ...deal, custom: compactCustom(deal.custom) })) });
    console.info("pipedrive_transport", { deals: dataset.deals.length, jsonBytes: new TextEncoder().encode(json).byteLength, serializationMs: Date.now() - started });
    // Keep the verified full-response transport: a large string DTO exceeded RPC output limits.
    return new Response(json, { headers: { "content-type": "application/json", "cache-control": "private, no-store" } });
  });
