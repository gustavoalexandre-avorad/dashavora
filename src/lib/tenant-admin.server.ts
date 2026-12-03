import { hasSeat, type ClinicRole } from "./access-policy";
import { z } from "zod";

type Admin = (typeof import("@/integrations/supabase/client.server"))["supabaseAdmin"];
const FOREVER = "876000h";

export async function audit(admin: Admin, row: { actor_id: string; organization_id?: string | null; action: string; target_user_id?: string | null; target_email?: string | null; details?: Record<string, unknown> }) {
  const { error } = await admin.from("admin_audit_logs").insert({ ...row, details: (row.details ?? {}) as never });
  if (error) console.error("audit log failed", error.message);
}

async function findUserIdByEmail(admin: Admin, email: string) {
  const { data, error } = await admin.rpc("find_account_id_by_email", { _email: email });
  if (error) throw error;
  return data;
}

export async function accessLink(admin: Admin, email: string, origin: string) {
  const { data, error } = await admin.auth.admin.generateLink({ type: "recovery", email, options: { redirectTo: `${origin}/reset-password` } });
  if (error) throw new Error("Não foi possível gerar o link de acesso.");
  return data.properties.action_link;
}

export async function provisionMember(admin: Admin, input: { actorId: string; organizationId: string; email: string; fullName: string; role: ClinicRole; origin: string }) {
  const email = input.email.toLowerCase().trim();
  const [{ data: org, error: orgError }, { count, error: countError }] = await Promise.all([
    admin.from("organizations").select("max_users,status").eq("id", input.organizationId).maybeSingle(),
    admin.from("organization_members").select("user_id", { count: "exact", head: true }).eq("organization_id", input.organizationId),
  ]);
  if (orgError || !org || org.status !== "active") throw new Error("Cliente indisponível.");
  if (countError) throw countError;
  if (!hasSeat(count ?? 0, org.max_users)) throw new Error("Limite de usuários deste cliente atingido.");
  let userId: string | null = null;
  const created = await admin.auth.admin.createUser({ email, email_confirm: true, user_metadata: { full_name: input.fullName } });
  if (created.data.user) userId = created.data.user.id;
  else userId = await findUserIdByEmail(admin, email);
  if (!userId) throw new Error(created.error?.message ?? "Não foi possível criar o usuário.");
  if (!created.data.user) {
    const actor = await admin.rpc("has_role", { _user_id: input.actorId, _role: "admin" });
    if (actor.error || !actor.data) throw new Error("Esta conta já existe. Solicite a associação ao administrador da plataforma.");
  }
  const { data: existing } = await admin.from("organization_members").select("user_id").eq("organization_id", input.organizationId).eq("user_id", userId).maybeSingle();
  if (existing) throw new Error("Este e-mail já tem acesso a este cliente.");
  const { error } = await admin.rpc("mutate_client_member", { _actor: input.actorId, _org: input.organizationId, _target: userId, _action: "create", _role: input.role, _name: input.fullName, _email: email });
  if (error) {
    // A newly created unattached account must not remain usable after reservation failure.
    if (created.data.user) {
      const banned = await admin.auth.admin.updateUserById(userId, { ban_duration: FOREVER });
      if (banned.error) console.error("provisioning_compensation_failed");
    }
    throw error;
  }
  const unbanned = await admin.auth.admin.updateUserById(userId, { ban_duration: "none" });
  if (unbanned.error) throw new Error("Usuário associado; não foi possível liberar a conta. Reative o acesso para tentar novamente.");
  const preferences = await admin.from("user_preferences").upsert({ user_id: userId, active_organization_id: input.organizationId, active_connection_id: null });
  if (preferences.error) throw new Error("Usuário associado; não foi possível selecionar o cliente inicial.");
  return { userId, email, url: await accessLink(admin, email, input.origin) };
}

/** Bans the account when it has no active membership left, so blocked users cannot keep signing in. */
export async function syncBan(admin: Admin, userId: string) {
  const { data: roles, error: rolesError } = await admin.from("user_roles").select("role").eq("user_id", userId).eq("role", "admin");
  if (rolesError) throw rolesError;
  if (roles?.length) return;
  const { count, error } = await admin.from("organization_members").select("user_id,organizations!inner(status)", { count: "exact", head: true }).eq("user_id", userId).eq("status", "active").eq("organizations.status", "active");
  if (error) throw error;
  const updated = await admin.auth.admin.updateUserById(userId, { ban_duration: (count ?? 0) > 0 ? "none" : FOREVER });
  if (updated.error) throw new Error("Alteração salva; a conta precisa de nova sincronização de acesso.");
}

export async function mutateMember(admin: Admin, actorId: string, organizationId: string, userId: string, action: "activate" | "disable" | "remove" | "role", role?: ClinicRole) {
  const { error } = await admin.rpc("mutate_client_member", { _actor: actorId, _org: organizationId, _target: userId, _action: action, ...(role ? { _role: role } : {}) });
  if (error) throw error;
  if (action !== "role") await syncBan(admin, userId);
}

export const setMemberStatus = (admin: Admin, organizationId: string, userId: string, status: "active" | "disabled", actorId: string) => mutateMember(admin, actorId, organizationId, userId, status === "active" ? "activate" : "disable");
export const removeMember = (admin: Admin, organizationId: string, userId: string, actorId: string) => mutateMember(admin, actorId, organizationId, userId, "remove");

export async function membersWithAccounts(admin: Admin, organizationId: string, page = 0) {
  const { data, error } = await admin.rpc("client_members_with_accounts", { _org: organizationId, _page: page });
  if (error) throw error;
  const rows = z.array(z.object({ user_id: z.string(), role: z.enum(["owner", "manager", "operator"]), full_name: z.string().nullable(), status: z.string(), created_at: z.string(), email: z.string().nullable(), last_sign_in_at: z.string().nullable() })).parse(data);
  return { members: rows.slice(0, 50).map((row) => ({ ...row, email: row.email ?? "Conta sem e-mail" })), hasMore: rows.length > 50 };
}
