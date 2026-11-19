import { expect, it, vi } from "vitest";
import { createShortCache } from "./short-cache";

it("deduplicates simultaneous requests and reuses fresh data", async () => {
  const cache = createShortCache<number>(1000);
  const load = vi.fn(async () => 42);
  expect(await Promise.all([cache.get("org-a:conn-a", load), cache.get("org-a:conn-a", load)])).toEqual([42, 42]);
  expect(await cache.get("org-a:conn-a", load)).toBe(42);
  expect(load).toHaveBeenCalledTimes(1);
});
it("isolates connections and bypasses cache for manual refresh", async () => {
  const cache = createShortCache<number>(1000);
  expect(await cache.get("a", async () => 1)).toBe(1);
  expect(await cache.get("b", async () => 2)).toBe(2);
  expect(await cache.get("a", async () => 3, true)).toBe(3);
});