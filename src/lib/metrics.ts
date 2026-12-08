import { matchesWonPeriod, semanticMetrics, uniqueDeals } from "./semantic-metrics";

export type DealStatus = "open" | "won" | "lost" | "deleted";
export type CustomValue = string | number | string[] | null;

export interface Deal {
  id: number;
  title: string;
  value: number;
  currency?: string;
  status: DealStatus;
  stageId: number;
  pipelineId: number;
  ownerId: number;
  ownerName: string;
  addTime: string;
  wonTime: string | null;
  stageChangeTime?: string | null;
  lostReason: string | null;
  activitiesCount: number;
  orgName: string | null;
  personName: string | null;
  custom: Record<string, CustomValue>;
}

export interface Stage {
  id: number;
  name: string;
  pipelineId: number;
  order: number;
}

export type CustomOp = "in" | "contains" | "gte" | "lte";
export interface CustomFilter {
  key: string;
  op: CustomOp;
  value: string | number | string[];
}

export interface Filters {
  pipedriveFilterId?: number | undefined;
  pipelineId?: number | null | undefined;
  stageId?: number | undefined;
  ownerId?: number | undefined;
  status?: DealStatus | undefined;
  from?: string | undefined; // YYYY-MM-DD
  to?: string | undefined;
  wonFrom?: string | undefined; // YYYY-MM-DD, independent of creation dates
  wonTo?: string | undefined;
  custom?: CustomFilter[] | undefined;
}

function matchCustom(v: CustomValue, f: CustomFilter): boolean {
  if (v === null || v === undefined) return false;
  if (f.op === "in") {
    const wanted = Array.isArray(f.value) ? f.value.map(String) : [String(f.value)];
    if (wanted.length === 0) return true;
    const have = Array.isArray(v) ? v : [String(v)];
    return have.some((h) => wanted.includes(h));
  }
  if (f.op === "contains") {
    return String(v).toLowerCase().includes(String(f.value).toLowerCase());
  }
  const n = typeof v === "number" ? v : Number(Array.isArray(v) ? v[0] : v);
  const target = Number(f.value);
  if (Number.isNaN(n) || Number.isNaN(target)) {
    // date strings compare lexicographically (YYYY-MM-DD)
    return f.op === "gte" ? String(v) >= String(f.value) : String(v) <= String(f.value);
  }
  return f.op === "gte" ? n >= target : n <= target;
}

export function applyFilters(deals: Deal[], f: Filters): Deal[] {
  return uniqueDeals(deals).filter((d) => {
    if (d.status === "deleted") return false;
    if (f.pipelineId && d.pipelineId !== f.pipelineId) return false;
    if (f.stageId && d.stageId !== f.stageId) return false;
    if (f.ownerId && d.ownerId !== f.ownerId) return false;
    if (f.status && d.status !== f.status) return false;
    const day = d.addTime.slice(0, 10);
    if (f.from && day < f.from) return false;
    if (f.to && day > f.to) return false;
    // Won-date bounds scope revenue metrics, never the acquisition denominator.
    for (const c of f.custom ?? []) if (!matchCustom(d.custom[c.key] ?? null, c)) return false;
    return true;
  });
}

export interface Kpis {
  total: number;
  won: number;
  lost: number;
  open: number;
  wonValue: number;
  avgTicket: number | null;
  conversion: number | null; // won / total
  closeRate: number | null; // won / (won + lost)
}

export function computeKpis(deals: Deal[], filters: Filters = {}): Kpis {
  const m = semanticMetrics(deals, filters, ["total", "won", "lost", "open", "wonValue", "avgTicket", "conversion", "closeRate"]);
  return {
    total: m.total ?? 0,
    won: m.won ?? 0,
    lost: m.lost ?? 0,
    open: m.open ?? 0,
    wonValue: m.wonValue ?? 0,
    avgTicket: m.avgTicket,
    conversion: m.conversion,
    closeRate: m.closeRate,
  };
}

/** Percent change from previous to current; null when there is no previous base. */
export function pctChange(current: number, previous: number): number | null {
  if (!previous) return null;
  return (current - previous) / previous;
}

/** Same-length window right before [from, to]. */
export function previousPeriod(from: string, to: string): { from: string; to: string } {
  const a = new Date(from + "T00:00:00Z").getTime();
  const b = new Date(to + "T00:00:00Z").getTime();
  const len = b - a + 86400000;
  const pf = new Date(a - len).toISOString().slice(0, 10);
  const pt = new Date(a - 86400000).toISOString().slice(0, 10);
  return { from: pf, to: pt };
}

/** Current stage only. Stage order is not evidence of past transitions. */
export function reachedStage(deals: Deal[], stages: Stage[], stageId: number): number {
  const st = stages.find((s) => s.id === stageId);
  if (!st) return 0;
  return deals.filter((d) => d.pipelineId === st.pipelineId && d.stageId === stageId && d.status !== "deleted").length;
}

export interface FunnelRow {
  stageId: number;
  name: string;
  reached: number;
  conversionFromPrev: number | null;
}

export function funnel(deals: Deal[], stages: Stage[], pipelineId: number): FunnelRow[] {
  const ps = stages.filter((s) => s.pipelineId === pipelineId).sort((a, b) => a.order - b.order);
  const counts = new Map<number, number>();
  for (const deal of deals) if (deal.pipelineId === pipelineId && deal.status !== "deleted") counts.set(deal.stageId, (counts.get(deal.stageId) ?? 0) + 1);
  return ps.map((s) => {
    const reached = counts.get(s.id) ?? 0;
    const row = {
      stageId: s.id,
      name: s.name,
      reached,
      conversionFromPrev: null,
    };
    return row;
  });
}

export interface GroupRow {
  key: string;
  total: number;
  won: number;
  lost: number;
  wonValue: number;
  avgTicket: number | null;
  closeRate: number | null;
}

export function groupBuckets(deals: Deal[], keyFn: (d: Deal) => string | string[] | null) {
  const map = new Map<string, Deal[]>();
  for (const d of uniqueDeals(deals)) {
    const k = keyFn(d);
    const keys = k === null || (Array.isArray(k) && k.length === 0) ? ["(sem valor)"] : Array.isArray(k) ? k : [k];
    for (const key of new Set(keys)) {
      const list = map.get(key) ?? [];
      list.push(d);
      map.set(key, list);
    }
  }
  return map;
}
export function groupBy(deals: Deal[], keyFn: (d: Deal) => string | string[] | null, filters: Filters = {}): GroupRow[] {
  return [...groupBuckets(deals, keyFn).entries()]
    .map(([key, list]) => {
      const k = computeKpis(list, filters);
      return { key, total: k.total, won: k.won, lost: k.lost, wonValue: k.wonValue, avgTicket: k.avgTicket, closeRate: k.closeRate };
    })
    .sort((a, b) => b.total - a.total);
}

export function byMonth(deals: Deal[], filters: Filters = {}): { month: string; leads: number; won: number; wonValue: number }[] {
  const map = new Map<string, { leads: number; won: number; wonValue: number }>();
  for (const d of deals) {
    const m = d.addTime.slice(0, 7);
    const r = map.get(m) ?? { leads: 0, won: 0, wonValue: 0 };
    r.leads++;
    if (matchesWonPeriod(d, filters)) {
      r.won++;
      r.wonValue += d.value;
    }
    map.set(m, r);
  }
  return [...map.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([month, r]) => ({ month, ...r }));
}

export function customValueToKeys(v: CustomValue): string[] | null {
  if (v === null || v === undefined || v === "") return null;
  return Array.isArray(v) ? v : [String(v)];
}

export const brl = (n: number | null) =>
  n === null ? "—" : n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
export const pct = (n: number | null) => n === null ? "—" : `${(n * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
export const num = (n: number) => n.toLocaleString("pt-BR");
