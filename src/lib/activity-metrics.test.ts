import { expect, it } from "vitest";
import { activitySummary } from "./activity-metrics";
import type { Activity } from "./activities.functions";
const a: Activity = {
  id: 1,
  subject: "Test",
  type: "call",
  ownerId: 1,
  dealId: 1,
  created: "2026-01-01",
  due: "2026-01-08",
  done: false,
  doneAt: null,
};
it("only counts unfinished past-due activities as overdue", () => {
  expect(activitySummary([a, { ...a, id: 2, done: true }], "2026-01-09").overdue).toBe(1);
});
it("calculates on-time rate only from completed activities with both dates", () => {
  expect(
    activitySummary(
      [
        { ...a, done: true, doneAt: "2026-01-08" },
        { ...a, id: 2, done: true, doneAt: null },
      ],
      "2026-01-09",
    ).onTimeRate,
  ).toBe(1);
  expect(activitySummary([a], "2026-01-09").onTimeRate).toBeNull();
});
