export type ClinicRole = "owner" | "manager" | "operator";
export const canManageClinic = (role: string | null | undefined) => role === "owner" || role === "manager";
export const canChangeMember = (actor: string, target: string, self: boolean) => !self && target !== "owner" && (actor === "owner" || actor === "manager" && target === "operator");
export async function hashToken(token: string) {
  return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token))), (v) => v.toString(16).padStart(2, "0")).join("");
}