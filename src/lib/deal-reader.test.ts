import { expect, it } from "vitest";
import { readAllDeals, readAllRecords, updateRanges, type DealPage } from "./deal-reader";

it("covers history without gaps, with inclusive starts and exclusive ends", () => {
  const ranges = updateRanges(Date.parse("2024-01-01"), Date.parse("2026-01-01"));
  expect(ranges).toHaveLength(8);
  expect(ranges[0]?.['updated_until']).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
  expect(ranges[0]?.['updated_since']).toBeUndefined();
  expect(ranges[7]?.['updated_until']).toBeUndefined();
  for (let i = 1; i < ranges.length; i++) expect(ranges[i]?.['updated_since']).toBe(ranges[i - 1]?.['updated_until']);
});

it("returns every active and archived deal with at most four simultaneous reads", async () => {
  const rows = Array.from({ length: 1200 }, (_, id) => ({ id, update_time: new Date(Date.UTC(2024, 0, 1) + id * 60_000).toISOString() }));
  const collected: number[] = [];
  let inFlight = 0, peak = 0;
  await readAllDeals(async (path, params) => {
    inFlight++; peak = Math.max(peak, inFlight);
    await new Promise((resolve) => setTimeout(resolve, 1));
    const selected = rows.filter(r => (path === "/deals" ? r.id < 600 : r.id >= 600)
      && (!params['updated_since'] || r.update_time >= String(params['updated_since']))
      && (!params['updated_until'] || r.update_time < String(params['updated_until'])));
    const start = Number(params['cursor'] ?? 0);
    const data = selected.slice(start, start + 500);
    inFlight--;
    return { data, additional_data: { next_cursor: start + 500 < selected.length ? String(start + 500) : null } };
  }, data => collected.push(...data.map(r => r.id)), Date.UTC(2024, 0, 2));
  expect(collected.sort((a,b) => a-b)).toEqual(rows.map(r => r.id));
  expect(peak).toBeLessThanOrEqual(4);
  expect(peak).toBeGreaterThan(2);
});

it("falls back to full pagination when the provider omits update dates", async () => {
  const result: number[] = [];
  await readAllDeals(async (path, params) => {
    if (path === "/deals/archived") return { data: [] };
    return params['cursor'] ? { data: [{id:2}] } : {data:[{id:1}],additional_data:{next_cursor:"next"}};
  }, rows => result.push(...rows.map(r => r.id)));
  expect(result).toEqual([1,2]);
});

it("rejects a failed partition rather than publishing a partial dataset", async () => {
  await expect(readAllDeals(async () => { throw new Error("Provider unavailable"); }, () => {})).rejects.toThrow("Provider unavailable");
});

it("rejects repeated cursors", async () => {
  const page: DealPage<{id:number}> = {data:[{id:1}],additional_data:{next_cursor:"loop"}};
  await expect(readAllDeals(async () => page, () => {})).rejects.toThrow("Paginação repetida");
});

it("reads activities completely without sending deal-only options", async () => {
  const ids: number[] = [];
  await readAllRecords(async (path, params) => {
    expect(path).toBe("/activities");
    expect(params['include_fields']).toBeUndefined();
    return params['cursor'] ? {data:[{id:2}]} : {data:[{id:1}],additional_data:{next_cursor:"next"}};
  }, rows => ids.push(...rows.map(r => r.id)), {paths:["/activities"]});
  expect(ids).toEqual([1,2]);
});