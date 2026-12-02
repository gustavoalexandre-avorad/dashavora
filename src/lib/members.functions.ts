import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { canManageClinic, canChangeMember, canManageMember, assignableRoles, hashToken } from "./access-policy";

const orgInput = z.object({ organizationId: z.string().uuid(), page: z.number().int().min(0).default(0) });
export const listMembers = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).inputValidator(orgInput).handler(async ({ context, data }) => {
  const { data: role } = await context.supabase.rpc("org_role_of", { _org: data.organizationId, _user: context.userId });
  if (!canManageClinic(role)) throw new Error("Somente gestores e administradores do cliente podem gerenciar usuários.");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { membersWithAccounts } = await import("./tenant-admin.server");
  const invites = await context.supabase.from("organization_invitations").select("id,email,role,expires_at,accepted_at,revoked_at").eq("organization_id", data.organizationId).order("created_at", { ascending: false });
  if (invites.error) throw new Error(invites.error.message);
  return { ...await membersWithAccounts(supabaseAdmin, data.organizationId, data.page), invites: invites.data ?? [] };
});
export const addMember = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator(orgInput.extend({ email: z.string().trim().email().max(254), fullName: z.string().trim().min(2).max(120), role: z.enum(["operator", "manager"]) })).handler(async ({ context, data }) => {
  const { data: role } = await context.supabase.rpc("org_role_of", { _org: data.organizationId, _user: context.userId });
  if (!assignableRoles(role, false).includes(data.role)) throw new Error("Sem permissão para criar este nível de acesso.");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { provisionMember } = await import("./tenant-admin.server");
  const r = await provisionMember(supabaseAdmin, { ...data, actorId: context.userId, origin: new URL(getRequest().url).origin });
  return { url: r.url };
});
export const updateMemberAccess = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator(orgInput.extend({ userId: z.string().uuid(), action: z.enum(["activate", "disable", "reset"]) })).handler(async ({ context, data }) => {
  const { data: actor } = await context.supabase.rpc("org_role_of", { _org: data.organizationId, _user: context.userId });
  if (data.action === "reset") throw new Error("Links de recuperação de contas existentes são restritos ao administrador da plataforma.");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: target } = await supabaseAdmin.from("organization_members").select("role").eq("organization_id", data.organizationId).eq("user_id", data.userId).maybeSingle();
  if (!target || !canManageMember(actor, target.role, context.userId === data.userId, false)) throw new Error("Sem permissão para alterar este usuário.");
  const { setMemberStatus } = await import("./tenant-admin.server");
  await setMemberStatus(supabaseAdmin, data.organizationId, data.userId, data.action === "activate" ? "active" : "disabled", context.userId);
  return { url: null };
});
export const revokeInvitation = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator(orgInput.extend({ id: z.string().uuid() })).handler(async ({ context, data }) => {
  const { data: role } = await context.supabase.rpc("org_role_of", { _org: data.organizationId, _user: context.userId });
  if (!canManageClinic(role)) throw new Error("Sem permissão.");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { error } = await supabaseAdmin.from("organization_invitations").update({ revoked_at: new Date().toISOString() }).eq("id", data.id).eq("organization_id", data.organizationId).is("accepted_at", null);
  if (error) throw error;
  return { ok: true };
});
export const changeMember = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator(orgInput.extend({ userId: z.string().uuid(), role: z.enum(["operator", "manager"]).nullable() })).handler(async ({ context, data }) => {
  const { data: actor } = await context.supabase.rpc("org_role_of", { _org: data.organizationId, _user: context.userId });
  const { data: target } = await context.supabase.from("organization_members").select("role").eq("organization_id", data.organizationId).eq("user_id", data.userId).maybeSingle();
  if (!actor || !target || !canChangeMember(actor, target.role, context.userId === data.userId) || actor === "manager" && data.role === "manager") throw new Error("Sem permissão para alterar este membro.");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { mutateMember } = await import("./tenant-admin.server");
  await mutateMember(supabaseAdmin, context.userId, data.organizationId, data.userId, data.role ? "role" : "remove", data.role ?? undefined);
  return { ok: true };
});
export const acceptInvitation = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator(z.object({ token: z.string().min(60).max(100) })).handler(async ({ context, data }) => {
  const { data: organizationId, error } = await context.supabase.rpc("accept_organization_invitation", { _hash: await hashToken(data.token) });
  if (error) throw error;
  const { error: preferenceError } = await context.supabase.from("user_preferences").upsert({ user_id: context.userId, active_organization_id: organizationId, active_connection_id: null });
  if (preferenceError) throw preferenceError;
  return { ok: true };
});