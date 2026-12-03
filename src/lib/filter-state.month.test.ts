import { describe, expect, it } from "vitest";
import { changeCreationPeriod, defaultFilters } from "./filter-state";
describe("filtro inicial", () => {
  it("começa no mês atual, do dia 1 até hoje", () => {
    expect(defaultFilters(new Date(2026, 11, 3, 9))).toEqual({ from: "2026-12-01", to: "2026-12-03" });
  });
});

describe("changeCreationPeriod no calendário local", () => {
  it("às 23h de 3/12 os últimos 7 dias terminam em 3/12, não em 4/12", () => {
    const late = new Date(2026, 11, 3, 23, 30);
    const f = changeCreationPeriod({}, 7, late);
    expect(f.to).toBe("2026-12-03");
    expect(f.from).toBe("2026-11-27");
  });
});
