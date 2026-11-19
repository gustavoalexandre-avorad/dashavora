export type DealStatus = "open" | "won" | "lost" | "deleted";
export type CustomValue = string | number | string[] | null;

export interface Deal {
  id: number;
  title: string;
  value: number;
  status: DealStatus;
  stageId: number;
  pipelineId: number;
  ownerId: number;
  ownerName: string;
  addTime: string;
  wonTime: string | null;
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
  pipelineId?: number | undefined;
  ownerId?: number | undefined;
  status?: DealStatus | undefined;
  from?: string | undefined; // YYYY-MM-DD
  to?: string | undefined;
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
  return deals.filter((d) => {
    if (d.status === "deleted") return false;
    if (f.pipelineId && d.pipelineId !== f.pipelineId) return false;
    if (f.ownerId && d.ownerId !== f.ownerId) return false;
    if (f.status && d.status !== f.status) return false;
    const day = d.addTime.slice(0, 10);
    if (f.from && day < f.from) return false;
    if (f.to && day > f.to) return false;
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
  avgTicket: number;
  conversion: number; // won / total
  closeRate: number; // won / (won + lost)
}

export function computeKpis(deals: Deal[]): Kpis {
  const won = deals.filter((d) => d.status === "won");
  const lost = deals.filter((d) => d.status === "lost").length;
  const wonValue = won.reduce((s, d) => s + d.value, 0);
  const total = deals.length;
  return {
    total,
    won: won.length,
    lost,
    open: deals.filter((d) => d.status === "open").length,
    wonValue,
    avgTicket: won.length ? wonValue / won.length : 0,
    conversion: total ? won.length / total : 0,
    closeRate: won.length + lost ? won.length / (won.length + lost) : 0,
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

/** Deals that reached a stage: current stage at/after it, or won (passed the whole pipeline). */
export function reachedStage(deals: Deal[], stages: Stage[], stageId: number): number {
  const st = stages.find((s) => s.id === stageId);
  if (!st) return 0;
  const orderOf = new Map(stages.map((s) => [s.id, s.order]));
  return deals.filter((d) => {
    if (d.pipelineId !== st.pipelineId) return false;
    if (d.status === "won") return true;
    return (orderOf.get(d.stageId) ?? -1) >= st.order;
  }).length;
}

export interface FunnelRow {
  stageId: number;
  name: string;
  reached: number;
  conversionFromPrev: number | null;
}

export function funnel(deals: Deal[], stages: Stage[], pipelineId: number): FunnelRow[] {
  const ps = stages.filter((s) => s.pipelineId === pipelineId).sort((a, b) => a.order - b.order);
  let prev: number | null = null;
  return ps.map((s) => {
    const reached = reachedStage(deals, stages, s.id);
    const row = {
      stageId: s.id,
      name: s.name,
      reached,
      conversionFromPrev: prev ? reached / prev : null,
    };
    prev = reached;
    return row;
  });
}

export interface GroupRow {
  key: string;
  total: number;
  won: number;
  lost: number;
  wonValue: number;
  avgTicket: number;
  closeRate: number;
}

export function groupBy(deals: Deal[], keyFn: (d: Deal) => string | string[] | null): GroupRow[] {
  const map = new Map<string, Deal[]>();
  for (const d of deals) {
    const k = keyFn(d);
    const keys = k === null || (Array.isArray(k) && k.length === 0) ? ["(sem valor)"] : Array.isArray(k) ? k : [k];
    for (const key of keys) {
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(d);
    }
  }
  return [...map.entries()]
    .map(([key, list]) => {
      const k = computeKpis(list);
      return { key, total: k.total, won: k.won, lost: k.lost, wonValue: k.wonValue, avgTicket: k.avgTicket, closeRate: k.closeRate };
    })
    .sort((a, b) => b.total - a.total);
}

export function byMonth(deals: Deal[]): { month: string; leads: number; won: number; wonValue: number }[] {
  const map = new Map<string, { leads: number; won: number; wonValue: number }>();
  for (const d of deals) {
    const m = d.addTime.slice(0, 7);
    const r = map.get(m) ?? { leads: 0, won: 0, wonValue: 0 };
    r.leads++;
    if (d.status === "won") {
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

export const brl = (n: number) =>
  n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
export const pct = (n: number) => `${(n * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
export const num = (n: number) => n.toLocaleString("pt-BR");
