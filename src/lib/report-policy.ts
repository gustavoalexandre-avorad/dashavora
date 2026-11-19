export function canShareReport(role: string | null) {
  return role === "owner" || role === "manager";
}
