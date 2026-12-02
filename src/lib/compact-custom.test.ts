import { expect, it } from "vitest";
import { compactCustom } from "./compact-custom";
import { applyFilters, type Deal } from "./metrics";
it("removes only null fields while preserving zero, false-like strings and multivalue data", () => {
  expect(compactCustom({ missing: null, value: 0, text: "", source: ["A", "B"] })).toEqual({ value: 0, text: "", source: ["A", "B"] });
});
it("null omission preserves acquisition filter results", () => {
  const deal: Deal = { id: 1, title: "fixture", value: 100, status: "won", stageId: 1, pipelineId: 1, ownerId: 1, ownerName: "A", addTime: "2026-01-01", wonTime: "2026-11-01", activitiesCount: 0, lostReason: null, orgName: null, personName: null, custom: { source: null, score: 0 } };
  const compact = { ...deal, custom: compactCustom(deal.custom) };
  expect(applyFilters([compact], { custom: [{ key: "source", op: "in", value: ["A"] }] })).toEqual(applyFilters([deal], { custom: [{ key: "source", op: "in", value: ["A"] }] }));
  expect(applyFilters([compact], { custom: [{ key: "score", op: "gte", value: 0 }] })).toHaveLength(1);
});