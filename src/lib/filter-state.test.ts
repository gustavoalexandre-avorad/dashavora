import { describe, expect, it } from "vitest";
import { changeCreationPeriod, changePipeline, scopedFilters } from "./filter-state";

describe("connection-scoped filters", () => {
  it("keeps an explicit all-pipelines selection instead of restoring the primary", () => {
    expect(scopedFilters({ scope: "a", filters: { pipelineId: null } }, "a", 1).pipelineId).toBeNull();
  });
  it("clears incompatible fields, owner and stage when the organization/connection changes", () => {
    const result = scopedFilters({ scope: "org-a:conn-a", filters: { ownerId: 9, stageId: 3, custom: [{ key: "a", op: "in", value: ["x"] }] } }, "org-b:conn-b", 2);
    expect(result).toMatchObject({ pipelineId: 2 });
    expect(result.ownerId).toBeUndefined();
    expect(result.stageId).toBeUndefined();
    expect(result.custom).toBeUndefined();
  });
  it("clears stage when changing pipelines but retains relevant period and owner", () => {
    expect(changePipeline({ pipelineId: 1, stageId: 5, ownerId: 9, from: "2026-01-01" }, 2)).toEqual({ pipelineId: 2, stageId: undefined, ownerId: 9, from: "2026-01-01" });
  });
});

describe("creation period", () => {
  it("removes only creation dates for the full history", () => {
    expect(changeCreationPeriod({ from: "2026-11-01", to: "2026-11-26", wonFrom: "2026-11-01", wonTo: "2026-11-26", pipelineId: 2, ownerId: 9 }, null)).toEqual({ wonFrom: "2026-11-01", wonTo: "2026-11-26", pipelineId: 2, ownerId: 9 });
  });
  it("selects an inclusive 30-day creation window across months", () => {
    expect(changeCreationPeriod({ stageId: 5 }, 30, new Date("2026-11-26T14:17:00Z"))).toEqual({ stageId: 5, from: "2026-10-28", to: "2026-11-26" });
  });
});