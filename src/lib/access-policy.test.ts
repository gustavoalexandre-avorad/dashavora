import { expect, it } from "vitest";
import { canManageClinic, canChangeMember, assignableRoles, canManageMember, hasSeat, canViewClientPanels } from "./access-policy";
it("platform admins can view client panels without membership", () => {
  expect(canViewClientPanels(true, false, "active")).toBe(true);
});
it("ordinary users cannot view another client's panels", () => {
  expect(canViewClientPanels(false, false, "active")).toBe(false);
  expect(canViewClientPanels(false, true, "active")).toBe(true);
});
it("blocked clients remain unavailable for panel selection", () => {
  expect(canViewClientPanels(true, false, "blocked")).toBe(false);
  expect(canViewClientPanels(false, true, "blocked")).toBe(false);
});
it("operational users cannot manage members or connections", () => {
  expect(canManageClinic("operator")).toBe(false);
  expect(canChangeMember("operator", "operator", false)).toBe(false);
});
it("owners cannot be removed and managers cannot change peer managers", () => {
  expect(canChangeMember("owner", "owner", false)).toBe(false);
  expect(canChangeMember("manager", "manager", false)).toBe(false);
  expect(canChangeMember("manager", "operator", false)).toBe(true);
});it("only the platform admin may create client admins; client admins add managers and users", () => {
  expect(assignableRoles(null, true)).toContain("owner");
  expect(assignableRoles("owner", false)).toEqual(["manager", "operator"]);
  expect(assignableRoles("manager", false)).toEqual(["operator"]);
  expect(assignableRoles("operator", false)).toEqual([]);
});
it("platform admin manages any member except themselves", () => {
  expect(canManageMember(null, "owner", false, true)).toBe(true);
  expect(canManageMember(null, "owner", true, true)).toBe(false);
  expect(canManageMember("owner", "owner", false, false)).toBe(false);
});
it("user limit per client is enforced when configured", () => {
  expect(hasSeat(4, 5)).toBe(true);
  expect(hasSeat(5, 5)).toBe(false);
  expect(hasSeat(500, null)).toBe(true);
});
