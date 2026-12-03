import { describe, expect, it } from "vitest";
import { defaultFilters } from "./filter-state";
describe("filtro inicial", () => {
  it("começa no mês atual, do dia 1 até hoje", () => {
    expect(defaultFilters(new Date(2026, 11, 3, 9))).toEqual({ from: "2026-12-01", to: "2026-12-03" });
  });
});
