import { describe, expect, it } from "vitest";
import type { Deal } from "./metrics";
import type { Activity } from "./activities.functions";
import type { StageEvent } from "./stage-history";
import { contactNumber, lastContactStats, touchpointReport } from "./touchpoint-report";

const deal = { id: 1, title: "Negócio de teste", stageId: 4, addTime: "2026-12-01T09:00:00Z" } as Deal;
const contact = (id: number, number: number, doneAt: string, outcomeId?: number): Activity => ({
  id, dealId: 1, subject: "Contato " + number, type: "call",
  ownerId: 1, created: doneAt, due: null, done: true, doneAt, outcomeId: outcomeId ?? null,
});
const contacts = [
  contact(1, 1, "2026-12-02T12:00:00Z"),
  contact(2, 2, "2026-12-03T13:00:00Z", 7),
  contact(3, 3, "2026-12-04T12:00:00Z"),
];
const booking: StageEvent = {
  id: "entry-1", deal_id: 1, stage_id: 3, previous_stage_id: 2, occurred_at: "2026-12-04T13:00:00Z",
};
const base = {
  deals: [deal], activities: contacts, events: [booking], stageId: 3,
  coverageStart: "2026-11-30T00:00:00Z", from: "2026-12-01", to: "2026-12-12",
  fetchedAt: "2026-12-21T12:00:00Z", responseOutcomes: new Set([7]),
};
describe("efficiency by touchpoint", () => {
  it("counts the last contact sequence number even when earlier contact records are absent", () => {
    const report = touchpointReport({ ...base, activities: [contacts[2]!] });
    expect(report.rows.map(row => [row.number, row.bookings.length])).toEqual([[3, 1]]);
    expect(report.rows[0]?.bookings[0]?.contactCount).toBe(1);
    expect(lastContactStats(report.rows)).toEqual({
      total: 1, positions: 3, average: 3, distribution: [{ number: 3, attributed: 1, atOrAfter: 1 }],
    });
  });
  it("attributes the first response to contact 2 and the first booking to contact 3 only", () => {
    const report = touchpointReport({ ...base, events: [booking, { ...booking, id: "entry-2", occurred_at: "2026-12-05T13:00:00Z" }] });
    expect(report.rows.map(row => [row.number, row.contacted.size, row.responses.length, row.bookings.length]))
      .toEqual([[1, 1, 0, 0], [2, 1, 1, 0], [3, 1, 0, 1]]);
    expect(report.unknownBookings).toHaveLength(0);
    expect(report.rows[2]?.bookings[0]?.contactCount).toBe(3);
  });
  it("identifies forward movement after contact and excludes backwards movement", () => {
    const report = touchpointReport({ ...base, stageId: undefined,
      advanceStages: [
        { id: 1, name: "Novo", order: 0, pipelineId: 1 },
        { id: 2, name: "Contato", order: 1, pipelineId: 1 },
        { id: 3, name: "Agendado", order: 2, pipelineId: 1 },
      ],
      events: [
        { ...booking, id: "back", previous_stage_id: 2, stage_id: 1, occurred_at: "2026-12-03T11:00:00Z" },
        booking,
      ],
    });
    expect(report.rows.map(row => row.bookings.length)).toEqual([0, 0, 1]);
  });
  it("does not assign a booking to contacts with tied times or missing history", () => {
    const tied = touchpointReport({ ...base, activities: [...contacts, contact(4, 4, booking.occurred_at)] });
    expect(tied.unknownBookings).toHaveLength(1);
    const missing = touchpointReport({ ...base, coverageStart: "2026-12-03T00:00:00Z" });
    expect(missing.unknownBookings).toHaveLength(1);
    expect(missing.rows.every(row => row.bookings.length === 0)).toBe(true);
  });
  it("does not infer a response from completing a contact", () => {
    const report = touchpointReport({ ...base, responseOutcomes: new Set() });
    expect(report.rows.every(row => row.responses.length === 0)).toBe(true);
    expect(report.unknownResponses).toHaveLength(1);
  });
  it("excludes internal tasks and uses the São Paulo date and a complete observation window", () => {
    expect(contactNumber({ type: "contato_2", subject: "Aniversário" })).toBeUndefined();
    expect(contactNumber({ type: "call", subject: "Contato 2 - WhatsApp" })).toBe(2);
    const report = touchpointReport({ ...base, from: "2026-12-02", to: "2026-12-02",
      activities: [contact(1, 1, "2026-12-03T02:59:00Z"), contact(2, 1, "2026-12-03T02:59:01Z")],
      fetchedAt: "2026-12-10T02:58:59Z" });
    expect(report.rows).toHaveLength(0);
    expect(report.pending).toBe(1);
  });
});
