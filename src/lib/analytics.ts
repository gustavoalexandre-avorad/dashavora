import type { Deal, Filters } from "./metrics";
import { matchesWonPeriod } from "./semantic-metrics";

const DAY = 86400000;
export function cohortKey(addTime: string, grouping: "week" | "month" | "quarter") {
  const date = new Date(addTime.replace(" ", "T"));
  if (!Number.isFinite(date.getTime())) return null;
  if (grouping === "quarter") return `${date.getUTCFullYear()}-T${Math.floor(date.getUTCMonth() / 3) + 1}`;
  if (grouping === "week") { date.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7); return date.toISOString().slice(0, 10); }
  return addTime.slice(0, 7);
}
export function cohortWindowDeals(deals: Deal[], key: string, grouping: "week" | "month" | "quarter", days: number, filters: Filters = {}) {
  return deals.filter(d => {
    if (cohortKey(d.addTime, grouping) !== key || !matchesWonPeriod(d, filters) || !d.wonTime) return false;
    const elapsed = new Date(d.wonTime.replace(" ", "T")).getTime() - new Date(d.addTime.replace(" ", "T")).getTime();
    return Number.isFinite(elapsed) && elapsed >= 0 && elapsed <= days * DAY;
  });
}
export function cohorts(deals: Deal[], now: Date, grouping: "week" | "month" | "quarter" = "month", filters: Filters = {}) {
  const buckets = new Map<string, Deal[]>();
  for (const deal of deals) {
    const date = new Date(deal.addTime.replace(" ", "T"));
    if (!Number.isFinite(date.getTime()) || deal.status === "deleted") continue;
    let key = deal.addTime.slice(0, 7);
    if (grouping === "quarter") key = `${date.getUTCFullYear()}-T${Math.floor(date.getUTCMonth() / 3) + 1}`;
    if (grouping === "week") { date.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7); key = date.toISOString().slice(0, 10); }
    const items = buckets.get(key) ?? []; items.push(deal); buckets.set(key, items);
  }
  return [...buckets].sort(([a], [b]) => a.localeCompare(b)).map(([key, items]) => ({
    key, total: items.length,
    wonValue: items.filter((d) => matchesWonPeriod(d, filters)).reduce((s, d) => s + d.value, 0),
    windows: [7, 15, 30, 60, 90].map((days) => {
      const eligible = items.filter((d) => now.getTime() - new Date(d.addTime.replace(" ", "T")).getTime() >= days * DAY);
      // Use only a fully observed cohort to avoid presenting a biased subset as the whole cohort.
      if (eligible.length !== items.length) return { days, eligible: eligible.length, won: null, rate: null };
      const won = eligible.filter((d) => {
        if (!matchesWonPeriod(d, filters) || !d.wonTime) return false;
        const elapsed = new Date(d.wonTime.replace(" ", "T")).getTime() - new Date(d.addTime.replace(" ", "T")).getTime();
        return Number.isFinite(elapsed) && elapsed >= 0 && elapsed <= days * DAY;
      }).length;
      return { days, eligible: eligible.length, won, rate: eligible.length ? won / eligible.length : null };
    }),
  }));
}

export function regression(points: { x: number; y: number }[], minimum = 4) {
  if (points.length < Math.max(2, minimum) || points.some((p) => !Number.isFinite(p.x) || !Number.isFinite(p.y))) return null;
  const mx = points.reduce((s, p) => s + p.x, 0) / points.length;
  const my = points.reduce((s, p) => s + p.y, 0) / points.length;
  const xx = points.reduce((s, p) => s + (p.x - mx) ** 2, 0);
  if (!xx) return null;
  const slope = points.reduce((s, p) => s + (p.x - mx) * (p.y - my), 0) / xx;
  const intercept = my - slope * mx;
  const ss = points.reduce((s, p) => s + (p.y - my) ** 2, 0);
  const residual = points.reduce((s, p) => s + (p.y - (intercept + slope * p.x)) ** 2, 0);
  return { slope, intercept, r2: ss ? Math.max(0, 1 - residual / ss) : null };
}

export function conversionAverages(groups: { won: number; total: number }[]) {
  const eligible = groups.filter((g) => g.total > 0);
  const total = eligible.reduce((s, g) => s + g.total, 0);
  return { aggregated: total ? eligible.reduce((s, g) => s + g.won, 0) / total : null, simple: eligible.length ? eligible.reduce((s, g) => s + g.won / g.total, 0) / eligible.length : null };
}

export function monthlySeries(deals: Deal[], from: string | undefined, to: string | undefined, filters: Filters = {}) {
  if (!from || !to || from > to) return [];
  const buckets = new Map<string, { leads: number; won: number; wonValue: number }>();
  for (const deal of deals) {
    const month = deal.addTime.slice(0, 7);
    const value = buckets.get(month) ?? { leads: 0, won: 0, wonValue: 0 };
    value.leads++;
    if (matchesWonPeriod(deal, filters)) { value.won++; value.wonValue += deal.value; }
    buckets.set(month, value);
  }
  const rows: { month: string; leads: number; won: number; wonValue: number; conversion: number | null }[] = [];
  const date = new Date(`${from.slice(0, 7)}-01T00:00:00Z`);
  for (let i = 0; i < 1200 && date.toISOString().slice(0, 10) <= to; i++, date.setUTCMonth(date.getUTCMonth() + 1)) {
    const month = date.toISOString().slice(0, 7);
    const value = buckets.get(month) ?? { leads: 0, won: 0, wonValue: 0 };
    rows.push({ month, ...value, conversion: value.leads ? value.won / value.leads : null });
  }
  return rows;
}