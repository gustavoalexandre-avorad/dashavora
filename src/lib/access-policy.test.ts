import { expect, it } from "vitest";
import { canManageClinic, canChangeMember } from "./access-policy";
it("operational users cannot manage members or connections", () => {
  expect(canManageClinic("operator")).toBe(false);
  expect(canChangeMember("operator", "operator", false)).toBe(false);
});
it("owners cannot be removed and managers cannot change peer managers", () => {
  expect(canChangeMember("owner", "owner", false)).toBe(false);
  expect(canChangeMember("manager", "manager", false)).toBe(false);
  expect(canChangeMember("manager", "operator", false)).toBe(true);
});