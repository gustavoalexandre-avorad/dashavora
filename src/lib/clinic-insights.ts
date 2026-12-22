import { customValueToKeys, type Deal, type Filters } from "./metrics";
import { matchesWonPeriod } from "./semantic-metrics";
import type { StageEvent } from "./stage-history";
import { dealCurrency } from "./clinic-management";
import { salesDay } from "./monthly-goal";

const DAY = 86_400_000;
export function providerInstant(value?: string | null) {
  if (!value || !/\d{2}:\d{2}:\d{2}/.test(value)) return NaN;
  const iso = value.replace(" ", "T");
  return Date.parse(/(?:Z|[+-]\d{2}:?\d{2})$/i.test(iso) ? iso : iso + "Z");
}

export function fieldValues(deal: Deal, key: string) {
  return [...new Set((customValueToKeys(deal.custom[key] ?? null) ?? []).map(value => value.trim()).filter(Boolean))];
}

export function auditDeals(deals: readonly Deal[], sourceKey?: string) {
  const issues = [
    ...(sourceKey ? [{ id: "source", label: "Sem origem registrada", reason: (deal: Deal) => !fieldValues(deal, sourceKey).length }] : []),
    { id: "owner", label: "Responsável não identificado", reason: (deal: Deal) => !deal.ownerId || !deal.ownerName?.trim() },
    { id: "value", label: "Ganho ou aberto sem valor positivo", reason: (deal: Deal) => (deal.status === "won" || deal.status === "open") && !(deal.value > 0) },
    { id: "lost", label: "Perda sem motivo registrado", reason: (deal: Deal) => deal.status === "lost" && !deal.lostReason?.trim() },
    { id: "wonDate", label: "Ganho sem data válida", reason: (deal: Deal) => deal.status === "won" && !Number.isFinite(Date.parse(deal.wonTime ?? "")) },
    { id: "stageDate", label: "Aberto sem data de entrada na etapa", reason: (deal: Deal) => deal.status === "open" && !Number.isFinite(Date.parse(deal.stageChangeTime ?? "")) },
  ];
  const unique = [...new Map(deals.map(deal => [deal.id, deal])).values()];
  const rows = unique.flatMap(deal => {
    const flags = issues.filter(issue => issue.reason(deal)).map(issue => ({ id: issue.id, label: issue.label }));
    return flags.length ? [{ deal, flags }] : [];
  }).sort((a, b) => b.flags.length - a.flags.length || a.deal.id - b.deal.id);
  return { total: unique.length, rows, issues: issues.map(issue => ({ id: issue.id, label: issue.label, count: rows.filter(row => row.flags.some(flag => flag.id === issue.id)).length })) };
}

const localHour = new Intl.DateTimeFormat("en-GB", { timeZone: "America/Sao_Paulo", hour: "2-digit", hourCycle: "h23" });
export function leadArrival(deals: readonly Deal[]) {
  const hours = Array.from({ length: 24 }, (_, hour) => ({ hour, count: 0 }));
  const weekdays = Array.from({ length: 7 }, (_, day) => ({ day, count: 0 }));
  let missing = 0;
  for (const deal of new Map(deals.map(item => [item.id, item])).values()) {
    const at = providerInstant(deal.addTime);
    if (!Number.isFinite(at)) { missing++; continue; }
    const hour = Number(localHour.format(new Date(at)));
    const date = new Date(salesDay(new Date(at)) + "T12:00:00Z");
    hours[hour]!.count++;
    weekdays[(date.getUTCDay() + 6) % 7]!.count++;
  }
  const total = hours.reduce((sum, hour) => sum + hour.count, 0);
  const peak = hours.reduce((best, row) => row.count > best.count ? row : best, hours[0]!);
  return { hours, weekdays, total, peak, missing };
}

export function sourceDependency(deals: readonly Deal[], sourceKey: string, filters: Filters) {
  const wins = [...new Map(deals.filter(deal => matchesWonPeriod(deal, filters)).map(deal => [deal.id, deal])).values()];
  const counts = new Map<string, { label: string; count: number; group: "single" | "multiple" | "missing" }>();
  for (const deal of wins) {
    const sources = fieldValues(deal, sourceKey);
    const group = sources.length === 1 ? "single" : sources.length > 1 ? "multiple" : "missing";
    const label = group === "single" ? sources[0]! : group === "multiple" ? "Múltiplas origens" : "Sem origem";
    const key = group + ":" + label;
    const row = counts.get(key) ?? { label, count: 0, group };
    row.count++;
    counts.set(key, row);
  }
  const rows = [...counts.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "pt-BR"));
  return { total: wins.length, rows, top: rows.find(row => row.group === "single") };
}

export function salesByTreatment(deals: readonly Deal[], key: string) {
  const groups = new Map<string, Deal[]>();
  for (const deal of new Map(deals.map(item => [item.id, item])).values()) {
    const values = fieldValues(deal, key);
    for (const label of values.length ? values : ["Sem informação"]) {
      const list = groups.get(label) ?? [];
      list.push(deal);
      groups.set(label, list);
    }
  }
  return [...groups].map(([label, members]) => ({
    label, count: members.length, members, amounts: amountByCurrency(members),
  })).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "pt-BR"));
}

export function amountByCurrency(deals: readonly Deal[]) {
  const amounts = new Map<string, number>();
  for (const deal of deals) {
    const code = dealCurrency(deal.currency);
    amounts.set(code, (amounts.get(code) ?? 0) + (Number.isFinite(deal.value) ? deal.value : 0));
  }
  return [...amounts].map(([currency, value]) => ({ currency, value })).sort((a, b) => a.currency.localeCompare(b.currency));
}

export function evaluationToSale(deals: readonly Deal[], events: readonly StageEvent[], attendedId: number, coverage: string) {
  const start = providerInstant(coverage);
  const first = new Map<number, number>();
  for (const event of events) {
    if (event.stage_id !== attendedId || event.previous_stage_id === null || event.previous_stage_id === attendedId) continue;
    const at = providerInstant(event.occurred_at);
    if (Number.isFinite(at)) first.set(event.deal_id, Math.min(at, first.get(event.deal_id) ?? Infinity));
  }
  const missing: { deal: Deal; reason: string }[] = [];
  const rows = [...new Map(deals.map(deal => [deal.id, deal])).values()].flatMap(deal => {
    const created = providerInstant(deal.addTime), won = providerInstant(deal.wonTime), evaluated = first.get(deal.id);
    if (!(created >= start) || evaluated === undefined || !(evaluated >= created) || !(won >= evaluated)) {
      missing.push({ deal, reason: !(created >= start) ? "Sem cobertura desde a criação" : evaluated === undefined ? "Sem entrada comprovada na etapa de comparecimento" : "Datas de avaliação e ganho insuficientes ou fora de ordem" });
      return [];
    }
    return [{ deal, evaluated, won, days: (won - evaluated) / DAY }];
  }).sort((a, b) => a.days - b.days);
  const average = rows.length ? rows.reduce((sum, row) => sum + row.days, 0) / rows.length : null;
  const middle = Math.floor(rows.length / 2);
  const median = rows.length ? (rows.length % 2 ? rows[middle]!.days : (rows[middle - 1]!.days + rows[middle]!.days) / 2) : null;
  return { rows, missing, average, median };
}

export function weeklyComparison(deals: readonly Deal[], today: string) {
  const now = new Date(today + "T12:00:00Z");
  const monday = new Date(now);
  const weekday = (now.getUTCDay() + 6) % 7;
  monday.setUTCDate(now.getUTCDate() - weekday);
  const shift = (date: Date, days: number) => new Date(date.getTime() + days * DAY).toISOString().slice(0, 10);
  const current = { from: shift(monday, 0), to: today };
  const previous = { from: shift(monday, -7), to: shift(now, -7) };
  const records = [...new Map(deals.map(deal => [deal.id, deal])).values()].map(deal => {
    const created = providerInstant(deal.addTime), won = providerInstant(deal.wonTime);
    return {
      deal,
      createdDay: Number.isFinite(created) ? salesDay(new Date(created)) : "",
      wonDay: Number.isFinite(won) ? salesDay(new Date(won)) : "",
    };
  });
  function summarize(bounds: typeof current) {
    const inRange = (day: string) => day >= bounds.from && day <= bounds.to;
    const wins = records.filter(row => row.deal.status === "won" && inRange(row.wonDay)).map(row => row.deal);
    return { leads: records.filter(row => inRange(row.createdDay)).length, wins: wins.length, amounts: amountByCurrency(wins) };
  }
  return { current, previous, now: summarize(current), before: summarize(previous) };
}
