import { hasSeat, type ClinicRole } from "./access-policy";

type Admin = (typeof import("@/integrations/supabase/client.server"))["supabaseAdmin"];
const FOREVER = "876000h";

export async function audit(admin: Admin, row: { actor_id: string; organization_id?: string | null; action: string; target_user_id?: string | null; target_email?: string | null; details?: Record<string, unknown> }) {
  const { error } = await admin.from("admin_audit_logs").insert({ ...row, details: (row.details ?? {}) as never });
  if (error) console.error("audit log failed", error.message);
}

async function findUserIdByEmail(admin: Admin, email: string) {
  for (let page = 1; page < 50; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const hit = data.users.find((u) => u.email?.toLowerCase() === email);
    if (hit) return hit.id;
    if (data.users.length < 200) break;
  }
  return null;
}

export async function accessLink(admin: Admin, email: string, origin: string) {
  const { data, error } = await admin.auth.admin.generateLink({ type: "recovery", email, options: { redirectTo: `${origin}/reset-password` } });
  if (error) throw new Error("Não foi possível gerar o link de acesso.");
  return data.properties.action_link;
}

export async function provisionMember(admin: Admin, input: { organizationId: string; email: string; fullName: string; role: ClinicRole; origin: string }) {
  const email = input.email.toLowerCase().trim();
  const [{ data: org, error: orgError }, { count }] = await Promise.all([
    admin.from("organizations").select("max_users").eq("id", input.organizationId).single(),
    admin.from("organization_members").select("user_id", { count: "exact", head: true }).eq("organization_id", input.organizationId),
  ]);
  if (orgError || !org) throw new Error("Cliente não encontrado.");
  if (!hasSeat(count ?? 0, org.max_users)) throw new Error("Limite de usuários deste cliente atingido.");
  let userId: string | null = null;
  const created = await admin.auth.admin.createUser({ email, email_confirm: true, user_metadata: { full_name: input.fullName } });
  if (created.data.user) userId = created.data.user.id;
  else userId = await findUserIdByEmail(admin, email);
  if (!userId) throw new Error(created.error?.message ?? "Não foi possível criar o usuário.");
  const { data: existing } = await admin.from("organization_members").select("user_id").eq("organization_id", input.organizationId).eq("user_id", userId).maybeSingle();
  if (existing) throw new Error("Este e-mail já tem acesso a este cliente.");
  const { error } = await admin.from("organization_members").insert({ organization_id: input.organizationId, user_id: userId, role: input.role, full_name: input.fullName, status: "active" });
  if (error) throw error;
  await admin.auth.admin.updateUserById(userId, { ban_duration: "none" });
  await admin.from("user_preferences").upsert({ user_id: userId, active_organization_id: input.organizationId, active_connection_id: null });
  return { userId, email, url: await accessLink(admin, email, input.origin) };
}

/** Bans the account when it has no active membership left, so blocked users cannot keep signing in. */
async function syncBan(admin: Admin, userId: string) {
  const { data: roles } = await admin.from("user_roles").select("role").eq("user_id", userId).eq("role", "admin");
  if (roles?.length) return;
  const { count } = await admin.from("organization_members").select("user_id", { count: "exact", head: true }).eq("user_id", userId).eq("status", "active");
  await admin.auth.admin.updateUserById(userId, { ban_duration: (count ?? 0) > 0 ? "none" : FOREVER });
}

export async function setMemberStatus(admin: Admin, organizationId: string, userId: string, status: "active" | "disabled") {
  const { error } = await admin.from("organization_members").update({ status }).eq("organization_id", organizationId).eq("user_id", userId);
  if (error) throw error;
  await syncBan(admin, userId);
}

export async function removeMember(admin: Admin, organizationId: string, userId: string) {
  const { error } = await admin.from("organization_members").delete().eq("organization_id", organizationId).eq("user_id", userId);
  if (error) throw error;
  await syncBan(admin, userId);
}

export async function membersWithAccounts(admin: Admin, organizationId: string) {
  const { data, error } = await admin.from("organization_members").select("user_id,role,full_name,status,created_at").eq("organization_id", organizationId).order("created_at");
  if (error) throw error;
  return Promise.all((data ?? []).map(async (m) => {
    const { data: account } = await admin.auth.admin.getUserById(m.user_id);
    return { ...m, email: account.user?.email ?? "Conta sem e-mail", last_sign_in_at: account.user?.last_sign_in_at ?? null };
  }));
}
