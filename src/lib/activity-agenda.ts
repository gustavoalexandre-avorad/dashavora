import type { Activity } from "./activities.functions";
import type { Deal } from "./metrics";
import type { StageEvent } from "./stage-history";

const DAY = 86_400_000;
export const ACTIVITY_AGENDA_DAYS = 30;
export const BOOKING_WINDOW_DAYS = 7;

// Pipedrive timestamps without an explicit offset are UTC.
function timestamp(value: string | null) {
  if (!value) return NaN;
  const iso = value.replace(" ", "T");
  return Date.parse(/^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d+)?)?$/.test(iso) ? iso + "Z" : iso);
}

export function activityAgenda(
  deals: readonly Deal[],
  activities: readonly Activity[],
  events: readonly StageEvent[],
  stageId: number,
  coverageStart: string,
  fetchedAt: string,
) {
  const end = timestamp(fetchedAt);
  const start = Math.max(timestamp(coverageStart), end - ACTIVITY_AGENDA_DAYS * DAY);
  const windowMs = BOOKING_WINDOW_DAYS * DAY;
  const eligible = new Map(deals.filter((deal) => {
    const created = timestamp(deal.addTime);
    return created >= start && created <= end;
  }).map((deal) => [deal.id, deal]));

  const firstBooking = new Map<number, number>();
  for (const event of events) {
    if (event.stage_id !== stageId || event.previous_stage_id === null || event.previous_stage_id === stageId) continue;
    const deal = eligible.get(event.deal_id);
    const at = timestamp(event.occurred_at);
    if (!deal || !(at >= timestamp(deal.addTime) && at <= end)) continue;
    firstBooking.set(deal.id, Math.min(firstBooking.get(deal.id) ?? Infinity, at));
  }

  const byType = new Map<string, Map<number, number>>();
  for (const activity of activities) {
    if (!activity.done || activity.dealId === null) continue;
    const deal = eligible.get(activity.dealId);
    const at = timestamp(activity.doneAt);
    if (!deal || !(at >= timestamp(deal.addTime) && at + windowMs <= end)) continue;
    if (at >= (firstBooking.get(deal.id) ?? Infinity)) continue;
    const type = activity.type.trim() || "Sem tipo";
    const firstActivity = byType.get(type) ?? new Map<number, number>();
    firstActivity.set(deal.id, Math.min(firstActivity.get(deal.id) ?? Infinity, at));
    byType.set(type, firstActivity);
  }

  return [...byType].map(([type, entries]) => {
    const booked = [...entries].flatMap(([id, activityAt]) => {
      const bookedAt = firstBooking.get(id);
      const deal = eligible.get(id);
      return deal && bookedAt !== undefined && bookedAt <= activityAt + windowMs
        ? [{ deal, activityAt, bookedAt }] : [];
    }).sort((a, b) => b.bookedAt - a.bookedAt);
    return { type, total: entries.size, booked };
  }).sort((a, b) => b.booked.length - a.booked.length || b.total - a.total || a.type.localeCompare(b.type, "pt-BR"));
}
