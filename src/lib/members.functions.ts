import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { canManageClinic, canChangeMember, hashToken } from "./access-policy";

const orgInput = z.object({ organizationId: z.string().uuid() });
export const listMembers = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).inputValidator(orgInput).handler(async ({ context, data }) => {
  const { data: role } = await context.supabase.rpc("org_role_of", { _org: data.organizationId, _user: context.userId });
  if (!canManageClinic(role)) throw new Error("Somente gestores e proprietários podem gerenciar membros.");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const [members, invites] = await Promise.all([
    context.supabase.from("organization_members").select("user_id,role,created_at").eq("organization_id", data.organizationId),
    context.supabase.from("organization_invitations").select("id,email,role,expires_at,accepted_at,revoked_at").eq("organization_id", data.organizationId).order("created_at", { ascending: false }),
  ]);
  if (members.error || invites.error) throw new Error(members.error?.message ?? invites.error?.message);
  const rows = await Promise.all((members.data ?? []).map(async (member) => {
    const { data: account, error } = await supabaseAdmin.auth.admin.getUserById(member.user_id);
    if (error) throw error;
    return { ...member, email: account.user?.email ?? "Conta sem e-mail" };
  }));
  return { members: rows, invites: invites.data ?? [] };
});
export const createInvitation = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator(orgInput.extend({ email: z.string().email().max(254), role: z.enum(["operator", "manager"]) })).handler(async ({ context, data }) => {
  const { data: role } = await context.supabase.rpc("org_role_of", { _org: data.organizationId, _user: context.userId });
  if (!canManageClinic(role) || role === "manager" && data.role !== "operator") throw new Error("Sem permissão para convidar este perfil.");
  const token = crypto.randomUUID() + crypto.randomUUID();
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { error } = await supabaseAdmin.from("organization_invitations").insert({ organization_id: data.organizationId, email: data.email.toLowerCase().trim(), role: data.role, invited_by: context.userId, token_hash: await hashToken(token) });
  if (error) throw error;
  return { url: `${new URL(getRequest().url).origin}/convite?token=${encodeURIComponent(token)}` };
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
  const query = data.role ? supabaseAdmin.from("organization_members").update({ role: data.role }) : supabaseAdmin.from("organization_members").delete();
  const { error } = await query.eq("organization_id", data.organizationId).eq("user_id", data.userId);
  if (error) throw error;
  return { ok: true };
});
export const acceptInvitation = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator(z.object({ token: z.string().min(60).max(100) })).handler(async ({ context, data }) => {
  const { data: organizationId, error } = await context.supabase.rpc("accept_organization_invitation", { _hash: await hashToken(data.token) });
  if (error) throw error;
  const { error: preferenceError } = await context.supabase.from("user_preferences").upsert({ user_id: context.userId, active_organization_id: organizationId, active_connection_id: null });
  if (preferenceError) throw preferenceError;
  return { ok: true };
});