import { expect, it } from "vitest";
import { cohorts, conversionAverages, regression, monthlySeries, cohortWindowDeals } from "./analytics";
import type { Deal } from "./metrics";
const deal: Deal = { id: 1, title: "fixture", value: 100, status: "won", stageId: 1, pipelineId: 1, ownerId: 1, ownerName: "QA", addTime: "2026-01-01T00:00:00Z", wonTime: "2026-01-10T00:00:00Z", lostReason: null, activitiesCount: 0, orgName: null, personName: null, custom: {} };
it("cohorts use actual creation/won times and do not mark immature windows as zero", () => {
  const row = cohorts([deal], new Date("2026-01-20T00:00:00Z"))[0];
  expect(row?.windows.map((w) => w.rate)).toEqual([0, 1, null, null, null]);
});
it("aggregated conversion differs from arithmetic mean", () => {
  expect(conversionAverages([{ won: 1, total: 2 }, { won: 0, total: 8 }])).toEqual({ aggregated: 0.1, simple: 0.25 });
});
it("cohort drill-down contains only real wins within the chosen window", () => {
  expect(cohortWindowDeals([deal], "2026-01", "month", 7)).toHaveLength(0);
  expect(cohortWindowDeals([deal], "2026-01", "month", 15).map(d => d.id)).toEqual([1]);
  expect(cohortWindowDeals([deal], "2026-02", "month", 90)).toHaveLength(0);
});
it("OLS recovers an exact trend and suppresses insufficient observations", () => {
  expect(regression([{ x: 0, y: 1 }, { x: 1, y: 3 }, { x: 2, y: 5 }, { x: 3, y: 7 }])).toEqual({ slope: 2, intercept: 1, r2: 1 });
  expect(regression([{ x: 0, y: 1 }, { x: 1, y: 3 }])).toBeNull();
});
it("monthly time series include zero-opportunity months", () => {
  expect(monthlySeries([deal], "2026-01-01", "2026-03-31").map((r) => r.leads)).toEqual([1, 0, 0]);
  expect(monthlySeries([deal], "2026-01-01", "2026-03-31").map((r) => r.conversion)).toEqual([1, null, null]);
});
it("keeps cohort and monthly acquisition denominators when gains are date-scoped", () => {
  const input = [deal, { ...deal, id: 2, wonTime: "2026-01-20T00:00:00Z" }, { ...deal, id: 3, status: "open" as const, wonTime: null }];
  const filters = { wonFrom: "2026-01-10", wonTo: "2026-01-10" };
  const row = cohorts(input, new Date("2026-12-01T00:00:00Z"), "month", filters)[0];
  expect(row?.total).toBe(3);
  expect(row?.wonValue).toBe(100);
  expect(row?.windows.find((w) => w.days === 30)?.rate).toBeCloseTo(1 / 3);
  expect(monthlySeries(input, "2026-01-01", "2026-01-31", filters)[0]).toMatchObject({ leads: 3, won: 1, wonValue: 100 });
  expect(cohortWindowDeals(input, "2026-01", "month", 30, filters).map((d) => d.id)).toEqual([1]);
});