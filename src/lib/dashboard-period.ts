import type { Deal } from "./metrics";

export function dashboardTimeline(deals: Deal[], mode: "won" | "stage", from?: string, to?: string) {
  const counts = new Map<string, number>();
  for (const deal of deals) {
    const raw = mode === "won" ? deal.wonTime : deal.stageChangeTime;
    if (!raw || !Number.isFinite(Date.parse(raw.replace(" ", "T")))) continue;
    const bucket = raw.slice(0, mode === "won" ? 7 : 10);
    counts.set(bucket, (counts.get(bucket) ?? 0) + 1);
  }

  const dates = [...counts.keys()].sort();
  const first = from?.slice(0, mode === "won" ? 7 : 10) ?? dates[0];
  const last = to?.slice(0, mode === "won" ? 7 : 10) ?? dates.at(-1);
  if (!first || !last) return [];

  const cursor = new Date(mode === "won" ? `${last}-01T00:00:00Z` : `${last}T00:00:00Z`);
  const buckets: { date: string; count: number }[] = [];
  for (let i = 0; i < (mode === "won" ? 12 : 14) && Number.isFinite(cursor.getTime()); i++) {
    const date = cursor.toISOString().slice(0, mode === "won" ? 7 : 10);
    if (date < first) break;
    buckets.push({ date, count: counts.get(date) ?? 0 });
    if (mode === "won") cursor.setUTCMonth(cursor.getUTCMonth() - 1);
    else cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  return buckets.reverse();
}
