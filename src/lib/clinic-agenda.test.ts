import { expect, it } from "vitest";
import { agendaDays } from "./clinic-agenda";
import type { Deal } from "./metrics";

const booking = { id: 1, stageChangeTime: "2026-12-09T12:00:00" } as Deal;

it("keeps both stages independent and marks the first observed day as partial", () => {
  expect(agendaDays([booking, booking], [booking], "2026-12-06", "2026-12-10", new Date(2026, 11, 8, 12).toISOString())
    .map(({ day, scheduled, attended, partial }) => [day, scheduled.length, attended.length, partial]))
    .toEqual([["2026-12-10", 0, 0, false], ["2026-12-09", 2, 1, false], ["2026-12-08", 0, 0, true]]);
});
