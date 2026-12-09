import { expect, it } from "vitest";
import type { Deal } from "./metrics";
import { recordedStageEntries, type StageEvent } from "./stage-history";

it("finds an earlier stage after a deal advances, preserving genuine reentries", () => {
  const deal: Deal = {
    id: 1, title: "Negócio", status: "open", value: 0, pipelineId: 9, stageId: 4,
    ownerId: 2, ownerName: "Ana", addTime: "2026-11-01", wonTime: null, lostReason: null,
    activitiesCount: 0, orgName: null, personName: null, custom: {},
  };
  const first: StageEvent = { id: "a", deal_id: 1, previous_stage_id: 2, stage_id: 3, occurred_at: new Date("2026-12-07T12:00:00").toISOString() };
  const matches = recordedStageEntries([
    first,
    { ...first, id: "duplicate" },
    { ...first, id: "same-stage", previous_stage_id: 3 },
    { ...first, id: "missing-previous", previous_stage_id: null },
    { ...first, id: "reentry", occurred_at: new Date("2026-12-07T14:00:00").toISOString() },
    { ...first, id: "later", occurred_at: new Date("2026-12-08T00:00:00").toISOString() },
  ], [deal], [{ id: 3, name: "Agendado", pipelineId: 8, order: 2 }], { pipelineId: 8, stageId: 3 }, "2026-12-07", "2026-12-07");
  expect(matches.map(({ stageId, stageChangeTime }) => [stageId, stageChangeTime])).toEqual([
    [3, "2026-12-07T12:00:00"],
    [3, "2026-12-07T14:00:00"],
  ]);
});
