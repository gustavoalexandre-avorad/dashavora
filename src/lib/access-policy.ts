export type ClinicRole = "owner" | "manager" | "operator";
export const canViewClientPanels = (platformAdmin: boolean, activeMember: boolean, status: string) =>
  status === "active" && (platformAdmin || activeMember);
export const canManageClinic = (role: string | null | undefined) => role === "owner" || role === "manager";
export const canChangeMember = (actor: string, target: string, self: boolean) => !self && target !== "owner" && (actor === "owner" || actor === "manager" && target === "operator");
export async function hashToken(token: string) {
  return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token))), (v) => v.toString(16).padStart(2, "0")).join("");
}/** Roles an actor may grant: platform admins any role, client admins (owner) managers/operators, managers only operators. */
export function assignableRoles(actor: string | null | undefined, platformAdmin: boolean): ClinicRole[] {
  if (platformAdmin) return ["owner", "manager", "operator"];
  if (actor === "owner") return ["manager", "operator"];
  if (actor === "manager") return ["operator"];
  return [];
}
/** Platform admins manage any member; otherwise canChangeMember applies. */
export const canManageMember = (actor: string | null | undefined, target: string, self: boolean, platformAdmin: boolean) =>
  platformAdmin ? !self : !!actor && canChangeMember(actor, target, self);
/** A null limit means unlimited seats. */
export const hasSeat = (current: number, max: number | null | undefined) => max == null || current < max;
