import { expect, it } from "vitest";
import { canShareReport } from "./report-policy";
it("operators can read reports but cannot publish clinic-wide configurations", () => {
  expect(canShareReport("operator")).toBe(false);
});
it("only managers and owners may share reports with their clinic", () => {
  expect(canShareReport("manager")).toBe(true);
  expect(canShareReport("owner")).toBe(true);
  expect(canShareReport(null)).toBe(false);
});
