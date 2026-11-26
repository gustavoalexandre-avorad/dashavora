import { expect, it } from "vitest";
import { aggregateReport, csvText, reportSchema, type Dimension } from "./report-engine";
import type { Deal } from "./metrics";
const d: Deal = {
  id: 1,
  title: "Test",
  value: 100,
  status: "won",
  stageId: 1,
  pipelineId: 1,
  ownerId: 1,
  ownerName: "Ana",
  addTime: "2026-01-01",
  wonTime: null,
  activitiesCount: 0,
  orgName: null,
  personName: null,
  lostReason: null,
  custom: {},
};
const dim: Dimension = { id: "x", label: "X", keys: () => ["a", "a", "b"], labelFor: (k) => k };
it("deduplicates IDs and repeated options in matrix cells", () => {
  expect(aggregateReport([d, d], dim, dim).map((r) => r.values.total)).toEqual([1, 1, 1, 1]);
});
it("recomputes ratio totals rather than summing percentages", () => {
  const rows = aggregateReport([d, { ...d, id: 2, status: "open" }], {
    ...dim,
    keys: () => ["all"],
  });
  expect(rows[0]?.values.conversion).toBe(0.5);
});
it("protects CSV cells from formula injection and escapes quotes", () => {
  expect(csvText([["=1+1", 'a"b']])).toBe('\uFEFF"\'=1+1";"a""b"');
});
it("only accepts supported metrics and visualization types", () => {
  expect(reportSchema.safeParse({ dimension: "owner", metric: "roas", view: "bar" }).success).toBe(
    false,
  );
});
it("preserves both independent date intervals when saving and reopening report configurations", () => {
  const filters = { from: "2026-10-01", to: "2026-10-31", wonFrom: "2026-11-01", wonTo: "2026-11-26" };
  const parsed = reportSchema.parse({ dimension: "owner", metric: "wonValue", filters });
  expect(reportSchema.parse(JSON.parse(JSON.stringify(parsed))).filters).toEqual(filters);
});
