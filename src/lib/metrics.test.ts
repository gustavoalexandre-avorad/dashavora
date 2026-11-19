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

  it("counts won deals as having reached every stage", () => {
    const rows = funnel(applyFilters(deals, {}), stages, 1);
    expect(rows.map((r) => r.reached)).toEqual([4, 3, 2]);
  });

  it("returns null variation when the previous period is empty", () => {
    expect(pctChange(10, 0)).toBeNull();
    expect(pctChange(15, 10)).toBeCloseTo(0.5);
  });

  it("builds a previous period of the same length", () => {
    expect(previousPeriod("2026-03-01", "2026-03-31")).toEqual({ from: "2026-01-29", to: "2026-02-28" });
  });
});
