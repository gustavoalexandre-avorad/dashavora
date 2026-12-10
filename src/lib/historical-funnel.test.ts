import { expect, it } from "vitest";
import type { Deal } from "./metrics";
import type { StageEvent } from "./stage-history";
import { historicalFunnel } from "./historical-funnel";

it("requires an ordered sequence within the same cohort and excludes deals older than coverage", () => {
  const deal: Deal = {
    id: 1, title: "Negócio", status: "won", value: 10, pipelineId: 1, stageId: 4,
    ownerId: 1, ownerName: "Ana", addTime: "2026-12-06T12:00:00Z", wonTime: "2026-12-10T12:00:00Z",
    lostReason: null, activitiesCount: 0, orgName: null, personName: null, custom: { origin: "Meta" },
  };
  const event = (dealId: number, day: number, stageId: number): StageEvent => ({
    id: `${dealId}-${day}-${stageId}`, deal_id: dealId, stage_id: stageId, previous_stage_id: 1,
    occurred_at: `2026-12-${String(day).padStart(2, "0")}T12:00:00Z`,
  });
  const result = historicalFunnel([
    deal, { ...deal, id: 2 }, { ...deal, id: 3, addTime: "2026-12-01T12:00:00Z" },
  ], [
    event(1, 7, 2), event(1, 8, 3), event(1, 9, 3),
    event(2, 7, 3), event(2, 8, 2),
  ], 2, 3, "origin", "2026-12-05T12:00:00Z");
  expect(result).toEqual({
    excluded: 1, rows: [{ source: "Meta", leads: 2, scheduled: 2, attended: 1, won: 1 }],
  });
});
