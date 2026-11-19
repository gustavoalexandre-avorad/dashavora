import { describe, expect, it } from "vitest";
import { changePipeline, scopedFilters } from "./filter-state";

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