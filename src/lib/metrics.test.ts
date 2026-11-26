import { describe, expect, it } from "vitest";
import { applyFilters, computeKpis, funnel, pctChange, previousPeriod, type Deal, type Stage } from "./metrics";

const base: Omit<Deal, "id" | "status" | "stageId" | "value"> = {
  title: "x", pipelineId: 1, ownerId: 1, ownerName: "Ana", addTime: "2026-03-10 10:00:00",
  wonTime: null, lostReason: null, activitiesCount: 0, orgName: null, personName: null, custom: {},
};
const deals: Deal[] = [
  { ...base, id: 1, status: "won", stageId: 3, value: 10000, custom: { trat: ["Implante"] } },
  { ...base, id: 2, status: "won", stageId: 3, value: 5000, custom: { trat: ["Invisalign"] } },
  { ...base, id: 3, status: "lost", stageId: 2, value: 0, custom: { trat: ["Implante"] } },
  { ...base, id: 4, status: "open", stageId: 1, value: 0, custom: {} },
  { ...base, id: 5, status: "deleted", stageId: 1, value: 0, custom: {} },
];
const stages: Stage[] = [
  { id: 1, name: "Lead", pipelineId: 1, order: 1 },
  { id: 2, name: "Agendado", pipelineId: 1, order: 2 },
  { id: 3, name: "Fechamento", pipelineId: 1, order: 3 },
];

describe("metrics", () => {
  it("preserves creation leads while limiting wins to the inclusive won period", () => {
    const history: Deal[] = [
      { ...base, id: 201, status: "won", stageId: 3, value: 100, addTime: "2026-10-01 00:00:00", wonTime: "2026-11-01 00:00:00" },
      { ...base, id: 202, status: "won", stageId: 3, value: 200, addTime: "2026-10-31 23:59:59", wonTime: "2026-11-26 23:59:59" },
      { ...base, id: 203, status: "won", stageId: 3, value: 300, addTime: "2026-09-30 10:00:00", wonTime: "2026-11-20 10:00:00" },
      { ...base, id: 204, status: "won", stageId: 3, value: 400, addTime: "2026-10-10 10:00:00", wonTime: "2026-10-31 23:59:59" },
      { ...base, id: 205, status: "won", stageId: 3, value: 500, addTime: "2026-10-10 10:00:00", wonTime: null },
      { ...base, id: 206, status: "open", stageId: 1, value: 600, addTime: "2026-10-10 10:00:00", wonTime: "2026-11-20 10:00:00" },
      { ...base, id: 207, status: "won", stageId: 3, value: 700, addTime: "2026-10-10 10:00:00", wonTime: "invalid" },
    ];
    const filters = { from: "2026-10-01", to: "2026-10-31", wonFrom: "2026-11-01", wonTo: "2026-11-26" };
    const baseDeals = applyFilters(history, filters);
    expect(baseDeals.map((d) => d.id)).toEqual([201, 202, 204, 205, 206, 207]);
    const k = computeKpis(baseDeals, filters);
    expect(k.total).toBe(6);
    expect(k.won).toBe(2);
    expect(k.wonValue).toBe(300);
    expect(k.avgTicket).toBe(150);
    expect(k.conversion).toBeCloseTo(2 / 6);
    expect(computeKpis(history, { wonFrom: "2026-11-01", wonTo: "2026-11-26" }).won).toBe(3);
    expect(computeKpis(history, { wonTo: "2026-11-01" }).won).toBe(2);
    expect(computeKpis(history, { wonFrom: "2026-11-26" }).won).toBe(1);
    expect(applyFilters(history, { ...filters, status: "open" }).map((d) => d.id)).toEqual([206]);
    expect(computeKpis(baseDeals, { ...filters, wonFrom: "2026-11-27" })).toMatchObject({ total: 6, won: 0, conversion: 0 });
  });
  it("includes deals created in previous months when no creation date limit is selected", () => {
    const history: Deal[] = [
      { ...base, id: 101, status: "open", stageId: 1, value: 0, addTime: "2025-01-01 10:00:00" },
      { ...base, id: 102, status: "won", stageId: 3, value: 100, addTime: "2026-10-31 23:59:59", wonTime: "2026-11-20 10:00:00" },
      { ...base, id: 103, status: "open", stageId: 1, value: 0, addTime: "2026-11-26 23:59:59" },
    ];
    expect(applyFilters(history, {}).map((d) => d.id)).toEqual([101, 102, 103]);
    expect(applyFilters(history, { from: "2026-10-31", to: "2026-11-26" }).map((d) => d.id)).toEqual([102, 103]);
    expect(applyFilters(history, { from: "2026-11-01" }).map((d) => d.id)).toEqual([103]);
    expect(applyFilters(history, { to: "2026-10-31" }).map((d) => d.id)).toEqual([101, 102]);
  });
  it("ignores deleted deals and computes ticket médio from won deals only", () => {
    const k = computeKpis(applyFilters(deals, {}));
    expect(k.total).toBe(4);
    expect(k.wonValue).toBe(15000);
    expect(k.avgTicket).toBe(7500);
    expect(k.closeRate).toBeCloseTo(2 / 3);
  });

  it("filters the whole dataset by a custom option field", () => {
    const f = applyFilters(deals, { custom: [{ key: "trat", op: "in", value: ["Implante"] }] });
    expect(f.map((d) => d.id)).toEqual([1, 3]);
  });

  it("counts current stages without fabricating historical transitions", () => {
    const rows = funnel(applyFilters(deals, {}), stages, 1);
    expect(rows.map((r) => r.reached)).toEqual([1, 1, 2]);
    expect(rows.every((r) => r.conversionFromPrev === null)).toBe(true);
  });

  it("combines period, pipeline, stage, owner, status and custom options", () => {
    expect(applyFilters(deals, { from: "2026-03-01", to: "2026-03-31", pipelineId: 1, stageId: 3, ownerId: 1, status: "won", custom: [{ key: "trat", op: "in", value: ["Implante"] }] }).map((d) => d.id)).toEqual([1]);
  });
  it("handles numeric and date custom fields with inclusive limits", () => {
    const items = [{ ...deals[0], custom: { amount: 20, date: "2026-03-10" } }] as Deal[];
    expect(applyFilters(items, { custom: [{ key: "amount", op: "gte", value: 20 }, { key: "date", op: "lte", value: "2026-03-10" }] })).toHaveLength(1);
    expect(applyFilters(items, { custom: [{ key: "amount", op: "gte", value: 21 }] })).toHaveLength(0);
  });

  it("returns null variation when the previous period is empty", () => {
    expect(pctChange(10, 0)).toBeNull();
    expect(pctChange(15, 10)).toBeCloseTo(0.5);
  });

  it("builds a previous period of the same length", () => {
    expect(previousPeriod("2026-03-01", "2026-03-31")).toEqual({ from: "2026-01-29", to: "2026-02-28" });
  });
});
