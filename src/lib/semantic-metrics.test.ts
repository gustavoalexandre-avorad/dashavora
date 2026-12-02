import { describe, expect, it } from "vitest";
import { semanticMetrics, uniqueDeals } from "./semantic-metrics";
import { applyFilters, byMonth, computeKpis, groupBy, type Deal } from "./metrics";

const base: Deal = { id: 1, title: "Teste", value: 100, status: "won", stageId: 1, pipelineId: 1, ownerId: 1, ownerName: "Ana", addTime: "2026-01-01 00:00:00", wonTime: "2026-01-08 00:00:00", activitiesCount: 2, orgName: null, personName: null, lostReason: null, custom: {} };
describe("semantic metrics", () => {
  it("selective metrics preserve date-scoped acquisition ratios and revenues", () => {
    const input = [base, base, { ...base, id: 2, status: "open" as const }];
    const filters = { wonFrom: "2026-01-01", wonTo: "2026-01-31" };
    const full = semanticMetrics(input, filters);
    const selected = semanticMetrics(input, filters, ["total", "won", "conversion", "wonValue"]);
    expect(selected.total).toBe(2);
    expect(selected.won).toBe(1);
    expect(selected.conversion).toBe(0.5);
    expect(selected.wonValue).toBe(100);
    for (const key of ["total", "won", "conversion", "wonValue"] as const) expect(selected[key]).toBe(full[key]);
    expect(semanticMetrics(input, filters, ["meanSalesDays"]).meanSalesDays).toBe(7);
  });
  it("uses the same intact lead base and date-scoped wins across KPI, source and monthly views", () => {
    const input: Deal[] = [
      { ...base, wonTime: "2026-11-10 00:00:00", custom: { source: "Facebook" } },
      { ...base, id: 2, wonTime: "2026-10-10 00:00:00", custom: { source: "Facebook" } },
      { ...base, id: 3, status: "open", wonTime: null, custom: { source: "Facebook" } },
      { ...base, id: 4, status: "lost", wonTime: null, custom: { source: "Facebook" } },
      { ...base, id: 5, status: "open", wonTime: null, custom: { source: "Instagram" } },
    ];
    const filters = { from: "2026-01-01", to: "2026-01-31", wonFrom: "2026-11-01", wonTo: "2026-11-26" };
    const deals = applyFilters(input, filters);
    const m = semanticMetrics(deals, filters);
    expect(m).toMatchObject({ total: 5, won: 1, lost: 1, open: 2, wonValue: 100, avgTicket: 100, conversion: 0.2, closeRate: 0.5 });
    expect(computeKpis(deals, filters)).toMatchObject({ total: 5, won: 1, conversion: 0.2 });
    const groups = groupBy(deals, (d) => String(d.custom["source"]), filters);
    expect(groups.find((g) => g.key === "Facebook")).toMatchObject({ total: 4, won: 1, wonValue: 100, closeRate: 0.5 });
    expect(groups.find((g) => g.key === "Instagram")).toMatchObject({ total: 1, won: 0, wonValue: 0 });
    expect(byMonth(deals, filters)).toEqual([{ month: "2026-01", leads: 5, won: 1, wonValue: 100 }]);
    expect(semanticMetrics(deals, { wonFrom: "2026-12-01" })).toMatchObject({ total: 5, won: 0, conversion: 0, avgTicket: null });
  });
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