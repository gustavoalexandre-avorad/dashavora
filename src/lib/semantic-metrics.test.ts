import { describe, expect, it } from "vitest";
import { semanticMetrics, uniqueDeals } from "./semantic-metrics";
import { computeKpis, groupBy, type Deal } from "./metrics";

const base: Deal = { id: 1, title: "Teste", value: 100, status: "won", stageId: 1, pipelineId: 1, ownerId: 1, ownerName: "Ana", addTime: "2026-01-01 00:00:00", wonTime: "2026-01-08 00:00:00", activitiesCount: 2, orgName: null, personName: null, lostReason: null, custom: {} };
describe("semantic metrics", () => {
  it("excludes deleted deals and deduplicates deal IDs", () => {
    expect(uniqueDeals([base, base, { ...base, id: 2, status: "deleted" }])).toHaveLength(1);
    expect(semanticMetrics([base, base]).wonValue).toBe(100);
  });
  it("distinguishes general conversion and closed-deal conversion", () => {
    const m = semanticMetrics([base, { ...base, id: 2, status: "lost" }, { ...base, id: 3, status: "open" }]);
    expect(m.conversion).toBeCloseTo(1 / 3);
    expect(m.closeRate).toBe(0.5);
  });
  it("does not represent missing denominators as zero", () => {
    const m = semanticMetrics([]);
    expect([m.avgTicket, m.conversion, m.closeRate, m.meanSalesDays]).toEqual([null, null, null, null]);
    expect(semanticMetrics([{ ...base, status: "open" }]).closeRate).toBeNull();
  });
  it("uses only actual valid dates for mean and median time to sale", () => {
    const m = semanticMetrics([base, { ...base, id: 2, wonTime: "2026-01-22 00:00:00" }, { ...base, id: 3, wonTime: null }, { ...base, id: 4, wonTime: "2025-12-01 00:00:00" }]);
    expect(m.meanSalesDays).toBe(14);
    expect(m.medianSalesDays).toBe(14);
  });
  it("does not duplicate a deal when a multivalue field repeats an option", () => {
    expect(groupBy([base], () => ["Implante", "Implante"])[0]?.total).toBe(1);
  });
  it("uses the same values in dashboards and report groups", () => {
    const deals = [base, { ...base, id: 2, status: "lost" as const }];
    const m = semanticMetrics(deals);
    const k = computeKpis(deals);
    const g = groupBy(deals, () => "Todos")[0];
    expect(k.closeRate).toBe(m.closeRate);
    expect(g?.avgTicket).toBe(m.avgTicket);
    expect(g?.wonValue).toBe(m.wonValue);
  });
});