import { expect, it } from "vitest";
import { clinicManagement } from "./clinic-management";
import type { Deal } from "./metrics";

const base: Deal = {
  id: 1, title: "Negócio", value: 100, currency: "BRL", status: "won",
  stageId: 1, pipelineId: 1, ownerId: 1, ownerName: "Ana", addTime: "2026-10-01",
  wonTime: "2026-12-07", stageChangeTime: null, lostReason: null, activitiesCount: 0,
  orgName: null, personName: null, custom: { origin: "Google" },
};

it("keeps gain dates independent from acquisition and prioritizes open deals with evidence of age", () => {
  const results = clinicManagement([
    base,
    { ...base, id: 2, status: "lost", addTime: "2026-12-01", wonTime: null, lostReason: "Preço" },
    { ...base, id: 3, status: "open", wonTime: null, stageChangeTime: "2026-12-03" },
    { ...base, id: 4, status: "open", wonTime: null },
    { ...base, id: 5, status: "open", wonTime: null, stageChangeTime: "2026-12-04" },
    { ...base, id: 6, pipelineId: 2 },
    { ...base, id: 7, wonTime: "2026-11-28" },
  ], { pipelineId: 1, from: "2026-12-01", to: "2026-12-10", wonFrom: "2026-12-01", wonTo: "2026-12-10" },
  "2026-12-10", 7, "origin");

  expect(results).toMatchObject({ wins: 1, previousWins: 1, leads: 1, open: 3, unknownAge: 1 });
  expect(results.sources).toMatchObject([{ source: "Google", count: 1, amounts: [{ key: "BRL", wonValue: 100 }] }]);
  expect(results.losses).toMatchObject([{ key: "Preço", total: 1 }]);
  expect(results.attention.map(({ deal, days }) => [deal.id, days])).toEqual([[3, 7]]);
});
