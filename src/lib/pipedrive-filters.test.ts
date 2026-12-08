import { expect, it } from "vitest";
import { changePipedriveFilter, scopedFilters } from "./filter-state";
import { readAllDeals } from "./deal-reader";
import { reportSchema } from "./report-engine";

it("starts with the provider filter without the implicit month or primary pipeline", () => {
  const filters = scopedFilters({ scope: "client", filters: changePipedriveFilter(42) }, "client", 9);
  expect(filters).toEqual({ pipedriveFilterId: 42, pipelineId: null });
});

it("clears the provider filter and resets it on connection changes", () => {
  expect(changePipedriveFilter(null)).toEqual({ pipelineId: null });
  expect(scopedFilters({ scope: "old", filters: changePipedriveFilter(42) }, "new", 9).pipedriveFilterId).toBeUndefined();
});

it("sends the exact saved filter on every active and archived cursor page", async () => {
  const ids: number[] = [];
  const paths = new Set<string>();
  await readAllDeals(async (path, params) => {
    paths.add(path);
    expect(params['filter_id']).toBe(42);
    const offset = path === "/deals" ? 0 : 10;
    return params['cursor'] ? { data: [{ id: offset + 2 }] } : { data: [{ id: offset + 1 }], additional_data: { next_cursor: "next" } };
  }, rows => ids.push(...rows.map(r => r.id)), Date.now(), undefined, 42);
  expect([...paths].sort()).toEqual(["/deals", "/deals/archived"]);
  expect(ids.sort((a, b) => a - b)).toEqual([1, 2, 11, 12]);
});

it("preserves saved filter references in report configurations and rejects invalid IDs", () => {
  const config = { dimension: "owner", metric: "total", filters: { pipedriveFilterId: 42 } };
  expect(reportSchema.parse(config).filters?.pipedriveFilterId).toBe(42);
  expect(reportSchema.safeParse({ ...config, filters: { pipedriveFilterId: -1 } }).success).toBe(false);
});