import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { canManageMember } from "./access-policy";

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

export const adminOverview = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const admin = await requireAdmin(context);
  const [orgs, members] = await Promise.all([
    admin.from("organizations").select("id,name,responsible_name,contact_email,phone,slug,status,max_users,created_at").order("created_at", { ascending: false }),
    admin.from("organization_members").select("organization_id,status"),
  ]);
  if (orgs.error || members.error) throw new Error(orgs.error?.message ?? members.error?.message);
  const count = (orgId: string) => (members.data ?? []).filter((m) => m.organization_id === orgId).length;
  return {
    clients: (orgs.data ?? []).map((o) => ({ ...o, users: count(o.id) })),
    totals: {
      clients: orgs.data?.length ?? 0,
      active: (orgs.data ?? []).filter((o) => o.status === "active").length,
      blocked: (orgs.data ?? []).filter((o) => o.status === "blocked").length,
      users: members.data?.length ?? 0,
      activeUsers: (members.data ?? []).filter((m) => m.status === "active").length,
    },
  };
});

export const adminGetClient = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).inputValidator(z.object({ id })).handler(async ({ context, data }) => {
  const admin = await requireAdmin(context);
  const { membersWithAccounts } = await import("./tenant-admin.server");
  const [org, logs] = await Promise.all([
    admin.from("organizations").select("id,name,responsible_name,contact_email,phone,slug,status,max_users,created_at").eq("id", data.id).maybeSingle(),
    admin.from("admin_audit_logs").select("id,action,target_email,details,created_at,actor_id").eq("organization_id", data.id).order("created_at", { ascending: false }).limit(50),
  ]);
  if (org.error) throw org.error;
  if (!org.data) throw new Error("Cliente não encontrado.");
  return { client: org.data, members: await membersWithAccounts(admin, data.id), logs: logs.data ?? [] };
});

export const adminSaveClient = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator(clientInput.extend({ id: id.optional() })).handler(async ({ context, data }) => {
  const admin = await requireAdmin(context);
  const { audit } = await import("./tenant-admin.server");
  const { id: orgId, ...fields } = data;
  const row = { ...fields, responsible_name: fields.responsible_name || null, contact_email: fields.contact_email || null, phone: fields.phone || null };
  const result = orgId
    ? await admin.from("organizations").update(row).eq("id", orgId).select("id").single()
    : await admin.from("organizations").insert({ ...row, created_by: context.userId }).select("id").single();
  if (result.error) throw new Error(result.error.code === "23505" ? "Identificador já usado por outro cliente." : result.error.message);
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
  const { audit, removeMember } = await import("./tenant-admin.server");
  const { data: members } = await admin.from("organization_members").select("user_id").eq("organization_id", data.id);
  const { data: org } = await admin.from("organizations").select("name").eq("id", data.id).maybeSingle();
  for (const m of members ?? []) await removeMember(admin, data.id, m.user_id);
  const { error } = await context.supabase.rpc("admin_delete_organization", { _org: data.id });
  if (error) throw error;
  await audit(admin, { actor_id: context.userId, action: "client.deleted", details: { id: data.id, name: org?.name ?? null } });
  return { ok: true };
});

export const adminAddUser = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator(z.object({ organizationId: id, email: z.string().trim().email().max(254), fullName: z.string().trim().min(2).max(120), role })).handler(async ({ context, data }) => {
  const admin = await requireAdmin(context);
  const { provisionMember, audit } = await import("./tenant-admin.server");
  const r = await provisionMember(admin, { ...data, origin: origin() });
  await audit(admin, { actor_id: context.userId, organization_id: data.organizationId, action: "user.created", target_user_id: r.userId, target_email: r.email, details: { role: data.role } });
  return { url: r.url };
});

export const adminUpdateUser = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator(z.object({ organizationId: id, userId: id, action: z.enum(["activate", "disable", "remove", "role", "reset"]), role: role.optional() })).handler(async ({ context, data }) => {
  const admin = await requireAdmin(context);
  const { setMemberStatus, removeMember, accessLink, audit } = await import("./tenant-admin.server");
  const { data: target } = await admin.from("organization_members").select("role").eq("organization_id", data.organizationId).eq("user_id", data.userId).maybeSingle();
  if (!target || !canManageMember(null, target.role, data.userId === context.userId, true)) throw new Error("Sem permissão para alterar este usuário.");
  const { data: account } = await admin.auth.admin.getUserById(data.userId);
  const email = account.user?.email ?? null;
  let url: string | null = null;
  if (data.action === "activate" || data.action === "disable") await setMemberStatus(admin, data.organizationId, data.userId, data.action === "activate" ? "active" : "disabled");
  else if (data.action === "remove") await removeMember(admin, data.organizationId, data.userId);
  else if (data.action === "role") {
    if (!data.role) throw new Error("Informe o nível de acesso.");
    const { error } = await admin.from("organization_members").update({ role: data.role }).eq("organization_id", data.organizationId).eq("user_id", data.userId);
    if (error) throw error;
  } else if (email) url = await accessLink(admin, email, origin());
  await audit(admin, { actor_id: context.userId, organization_id: data.organizationId, action: `user.${data.action}`, target_user_id: data.userId, target_email: email, details: data.role ? { role: data.role } : {} });
  return { url };
});
