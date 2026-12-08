import { describe, expect, it } from "vitest";
import { crcFunnel, dealsForBasis, findFunnelStages, isCrc } from "./crc-funnel";
import type { Deal, Stage } from "./metrics";

const stages: Stage[] = [
  { id: 1, name: "Entrada", pipelineId: 9, order: 1 },
  { id: 2, name: "Agendado", pipelineId: 9, order: 2 },
  { id: 3, name: "Negociação/Compareceu", pipelineId: 9, order: 3 },
];
const deal = (id: number, stageId: number, status: Deal["status"] = "open", addTime = "2026-11-01", stageChangeTime: string | null = null): Deal => ({ id, title: "", value: 0, status, stageId, pipelineId: 9, ownerId: 1, ownerName: "Duda Silva", addTime, wonTime: null, stageChangeTime, lostReason: null, activitiesCount: 0, orgName: null, personName: null, custom: {} });

describe("crc funnel", () => {
  it("matches CRC by first name ignoring accents", () => {
    expect(isCrc("Tawane Souza", "Tawane")).toBe(true);
    expect(isCrc("Camila", "Kari")).toBe(false);
  });
  it("restricts shares to Entrada, Agendado and Negociação/Compareceu", () => {
    const r = crcFunnel([deal(1, 1), deal(2, 1), deal(3, 2), deal(4, 3)], findFunnelStages(stages, 9));
    expect(r.total).toBe(4);
    expect(r.share.entry).toBe(0.5);
    expect(r.rates.scheduled).toBe(0.5);
    expect(r.rates.attended).toBe(0.5);
  });
  it("filters by last stage change instead of creation date", () => {
    const d = [
      deal(1, 1, "open", "2026-09-01", "2026-11-10 23:59:59"),
      deal(2, 1, "open", "2026-11-10"),
      deal(3, 1, "open", "2026-11-10", "invalid"),
      deal(4, 1, "open", "2026-11-10", "2026-11-11 00:00:00"),
    ];
    expect(dealsForBasis(d, "created", "2026-11-10", "2026-11-10").map(({ id }) => id)).toEqual([2, 3, 4]);
    expect(dealsForBasis(d, "stageChange", "2026-11-10", "2026-11-10").map(({ id }) => id)).toEqual([1]);
    expect(dealsForBasis(d, "stageChange").map(({ id }) => id)).toEqual([1, 4]);
  });
});
