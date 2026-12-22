import { describe, expect, it } from "vitest";
import type { Deal } from "./metrics";
import { auditDeals, evaluationToSale, leadArrival, salesByTreatment, sourceDependency, weeklyComparison } from "./clinic-insights";

const base: Deal = {
  id: 1, title: "Teste", value: 100, currency: "BRL", status: "won",
  stageId: 4, pipelineId: 1, ownerId: 1, ownerName: "Equipe",
  addTime: "2026-12-14T02:00:00Z", wonTime: "2026-12-15T12:00:00Z",
  stageChangeTime: "2026-12-15T12:00:00Z", lostReason: null, activitiesCount: 1,
  orgName: null, personName: null, custom: { source: "A", treatment: ["Implante", "Prótese"] },
};
describe("clinical insights", () => {
  it("audits unique deals and keeps overlapping flags", () => {
    const deal = { ...base, ownerId: 0, ownerName: "", value: 0, custom: {} };
    const result = auditDeals([deal, deal], "source");
    expect(result.total).toBe(1);
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]?.flags.map(flag => flag.id)).toEqual(["source", "owner", "value"]);
  });
  it("converts creation timestamps to São Paulo and excludes date-only records", () => {
    const result = leadArrival([base, { ...base, id: 2, addTime: "2026-12-14" }]);
    expect(result.hours[23]?.count).toBe(1);
    expect(result.weekdays[6]?.count).toBe(1);
    expect(result.missing).toBe(1);
  });
  it("uses an exclusive denominator for acquisition dependence", () => {
    const result = sourceDependency([base, { ...base, id: 2, custom: { source: ["A", "B"] } }, { ...base, id: 3, custom: {} }], "source", {});
    expect(result.total).toBe(3);
    expect(result.top?.count).toBe(1);
    expect(result.rows.reduce((sum, row) => sum + row.count, 0)).toBe(3);
  });
  it("keeps separate currencies and treatment groups", () => {
    const rows = salesByTreatment([base, { ...base, id: 2, currency: "USD" }], "treatment");
    expect(rows).toHaveLength(2);
    expect(rows[0]?.count).toBe(2);
    expect(rows[0]?.amounts).toEqual([{ currency: "BRL", value: 100 }, { currency: "USD", value: 100 }]);
  });
  it("uses only the first verified attended event before the win", () => {
    const result = evaluationToSale([base, { ...base, id: 2 }], [
      { id: "1", deal_id: 1, stage_id: 3, previous_stage_id: 2, occurred_at: "2026-12-14T12:00:00Z" },
      { id: "2", deal_id: 1, stage_id: 3, previous_stage_id: 2, occurred_at: "2026-12-15T11:00:00Z" },
    ], 3, "2026-12-01T00:00:00Z");
    expect(result.average).toBe(1);
    expect(result.median).toBe(1);
    expect(result.missing).toHaveLength(1);
  });
  it("compares matching weekdays and independent gain dates", () => {
    const result = weeklyComparison([base, { ...base, id: 2, addTime: "2026-12-21T12:00:00Z", wonTime: "2026-12-22T12:00:00Z" }], "2026-12-22");
    expect(result.current).toEqual({ from: "2026-12-21", to: "2026-12-22" });
    expect(result.previous).toEqual({ from: "2026-12-14", to: "2026-12-15" });
    expect(result.now.wins).toBe(1);
    expect(result.before.wins).toBe(1);
    expect(result.before.leads).toBe(0); // Creation was Sunday in São Paulo.
  });
});
