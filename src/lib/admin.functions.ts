import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { canManageMember } from "./access-policy";
import { HIDEABLE_TABS } from "./panel-tabs";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
type Ctx = { supabase: SupabaseClient<Database>; userId: string };
async function requireAdmin(context: Ctx) {
  const { data } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
  if (!data) throw new Error("Acesso restrito ao administrador da plataforma.");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}
const origin = () => new URL(getRequest().url).origin;
const id = z.string().uuid();
const role = z.enum(["owner", "manager", "operator"]);
const clientInput = z.object({
  name: z.string().trim().min(2).max(120),
  responsible_name: z.string().trim().max(120).optional().default(""),
  contact_email: z.string().trim().email().max(254).or(z.literal("")).default(""),
  phone: z.string().trim().max(40).optional().default(""),
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9][a-z0-9-]{1,48}$/, "Identificador: letras minúsculas, números e hífen."),
  status: z.enum(["active", "blocked"]),
  max_users: z.number().int().positive().nullable(),
});

export const amIPlatformAdmin = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { data } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
  return { admin: !!data };
});

export const adminOverview = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).inputValidator(z.object({ page: z.number().int().min(0).default(0), search: z.string().max(120).default("") })).handler(async ({ context, data }) => {
  const admin = await requireAdmin(context);
  const result = await admin.rpc("platform_admin_overview", { _page: data.page, _search: data.search });
  if (result.error) throw result.error;
  const parsed = z.object({ clients: z.array(z.object({ id: z.string(), name: z.string(), responsible_name: z.string().nullable(), contact_email: z.string().nullable(), phone: z.string().nullable(), slug: z.string().nullable(), status: z.string(), max_users: z.number().nullable(), created_at: z.string(), users: z.number() })), totals: z.object({ clients: z.number(), active: z.number(), blocked: z.number(), users: z.number(), activeUsers: z.number() }) }).parse(result.data);
  return { ...parsed, clients: parsed.clients.slice(0, 50), hasMore: parsed.clients.length > 50 };
});

export const adminGetClient = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).inputValidator(z.object({ id, page: z.number().int().min(0).default(0) })).handler(async ({ context, data }) => {
  const admin = await requireAdmin(context);
  const { membersWithAccounts } = await import("./tenant-admin.server");
  const [org, logs] = await Promise.all([
    admin.from("organizations").select("id,name,responsible_name,contact_email,phone,slug,status,max_users,hidden_tabs,created_at").eq("id", data.id).maybeSingle(),
    admin.from("admin_audit_logs").select("id,action,target_email,details,created_at,actor_id").eq("organization_id", data.id).order("created_at", { ascending: false }).limit(50),
  ]);
  if (org.error) throw org.error;
  if (!org.data) throw new Error("Cliente não encontrado.");
  return { client: org.data, ...await membersWithAccounts(admin, data.id, data.page), logs: logs.data ?? [] };
});

export const adminSaveClient = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator(clientInput.extend({ id: id.optional() })).handler(async ({ context, data }) => {
  const admin = await requireAdmin(context);
  const { audit } = await import("./tenant-admin.server");
  const { id: orgId, ...fields } = data;
  const row = { ...fields, responsible_name: fields.responsible_name || null, contact_email: fields.contact_email || null, phone: fields.phone || null };
  const result = orgId
    ? await admin.from("organizations").update(row).eq("id", orgId).select("id").maybeSingle()
    : await admin.from("organizations").insert({ ...row, created_by: context.userId }).select("id").single();
  if (result.error) throw new Error(result.error.code === "23505" ? "Identificador já usado por outro cliente." : result.error.message);
  if (!result.data) throw new Error("Cliente não encontrado.");
  await audit(admin, { actor_id: context.userId, organization_id: result.data.id, action: orgId ? "client.updated" : "client.created", details: { name: data.name, status: data.status } });
  return { id: result.data.id };
});

export const adminSetClientStatus = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator(z.object({ id, status: z.enum(["active", "blocked"]) })).handler(async ({ context, data }) => {
  const admin = await requireAdmin(context);
  const { audit } = await import("./tenant-admin.server");
  const { error } = await admin.from("organizations").update({ status: data.status }).eq("id", data.id);
  if (error) throw error;
  await audit(admin, { actor_id: context.userId, organization_id: data.id, action: data.status === "blocked" ? "client.blocked" : "client.activated" });
  return { ok: true };
});

export const adminDeleteClient = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator(z.object({ id })).handler(async ({ context, data }) => {
  const admin = await requireAdmin(context);
  const { audit, syncBan } = await import("./tenant-admin.server");
  const [membersR, orgR] = await Promise.all([
    admin.from("organization_members").select("user_id").eq("organization_id", data.id),
    admin.from("organizations").select("name").eq("id", data.id).maybeSingle(),
  ]);
  if (membersR.error) throw membersR.error;
  if (orgR.error) throw orgR.error;
  if (!orgR.data) throw new Error("Cliente não encontrado.");
  // Delete the client first; accounts are only blocked after the deletion succeeded.
  const { error } = await context.supabase.rpc("admin_delete_organization", { _org: data.id });
  if (error) throw error;
  const userIds = (membersR.data ?? []).map((m) => m.user_id);
  await audit(admin, { actor_id: context.userId, action: "client.deleted", details: { id: data.id, name: orgR.data.name, removed_users: userIds.length } });
  for (const userId of userIds) await syncBan(admin, userId);
  return { ok: true };
});

export const adminAddUser = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator(z.object({ organizationId: id, email: z.string().trim().email().max(254), fullName: z.string().trim().min(2).max(120), role })).handler(async ({ context, data }) => {
  const admin = await requireAdmin(context);
  const { provisionMember } = await import("./tenant-admin.server");
  const r = await provisionMember(admin, { ...data, actorId: context.userId, origin: origin() });
  return { url: r.url };
});

export const adminUpdateUser = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator(z.object({ organizationId: id, userId: id, action: z.enum(["activate", "disable", "remove", "role", "reset"]), role: role.optional() })).handler(async ({ context, data }) => {
  const admin = await requireAdmin(context);
  const { setMemberStatus, removeMember, mutateMember, accessLink, audit } = await import("./tenant-admin.server");
  const { data: target } = await admin.from("organization_members").select("role").eq("organization_id", data.organizationId).eq("user_id", data.userId).maybeSingle();
  if (!target || !canManageMember(null, target.role, data.userId === context.userId, true)) throw new Error("Sem permissão para alterar este usuário.");
  const { data: account } = await admin.auth.admin.getUserById(data.userId);
  const email = account.user?.email ?? null;
  let url: string | null = null;
  if (data.action === "activate" || data.action === "disable") await setMemberStatus(admin, data.organizationId, data.userId, data.action === "activate" ? "active" : "disabled", context.userId);
  else if (data.action === "remove") await removeMember(admin, data.organizationId, data.userId, context.userId);
  else if (data.action === "role") {
    if (!data.role) throw new Error("Informe o nível de acesso.");
    await mutateMember(admin, context.userId, data.organizationId, data.userId, "role", data.role);
  } else if (email) url = await accessLink(admin, email, origin());
  if (data.action === "reset") await audit(admin, { actor_id: context.userId, organization_id: data.organizationId, action: "user.reset", target_user_id: data.userId, target_email: email });
  return { url };
});

/** Which sidebar tabs a client keeps. At least one tab must stay visible. */
export const adminSetClientTabs = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({
    id,
    hidden_tabs: z.array(z.string().max(60).refine((path) => HIDEABLE_TABS.some((tab) => tab.to === path), "Aba desconhecida."))
      .max(HIDEABLE_TABS.length)
      .refine((paths) => new Set(paths).size === paths.length, "Há abas repetidas.")
      .refine((paths) => paths.length < HIDEABLE_TABS.length, "Deixe ao menos uma aba visível."),
  }))
  .handler(async ({ context, data }) => {
    const admin = await requireAdmin(context);
    const { audit } = await import("./tenant-admin.server");
    const { error } = await admin.from("organizations").update({ hidden_tabs: data.hidden_tabs }).eq("id", data.id);
    if (error) throw error;
    await audit(admin, { actor_id: context.userId, organization_id: data.id, action: "client.tabs", details: { hidden: data.hidden_tabs } });
    return { ok: true };
  });
