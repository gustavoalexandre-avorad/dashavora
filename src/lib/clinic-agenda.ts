import { localDay } from "./filter-state";
import type { Deal } from "./metrics";

export function agendaDays(scheduled: Deal[], attended: Deal[], from: string, to: string, firstAt: string) {
  const first = new Date(firstAt);
  if (!Number.isFinite(first.getTime())) return [];
  const coverageDay = localDay(first);
  const start = from > coverageDay ? from : coverageDay;
  const rows = new Map<string, { day: string; scheduled: Deal[]; attended: Deal[]; partial: boolean }>();
  const cursor = new Date(`${start}T00:00:00`);
  for (let i = 0; i < 30 && Number.isFinite(cursor.getTime()) && localDay(cursor) <= to; i++) {
    const day = localDay(cursor);
    rows.set(day, { day, scheduled: [], attended: [], partial: day === coverageDay });
    cursor.setDate(cursor.getDate() + 1);
  }
  for (const deal of scheduled) rows.get(deal.stageChangeTime?.slice(0, 10) ?? "")?.scheduled.push(deal);
  for (const deal of attended) rows.get(deal.stageChangeTime?.slice(0, 10) ?? "")?.attended.push(deal);
  return [...rows.values()].reverse();
}
