import { applyFilters, customValueToKeys, groupBuckets, groupBy, previousPeriod, type Deal, type Filters } from "./metrics";
import { matchesWonPeriod } from "./semantic-metrics";

const DAY_MS = 86_400_000;
const dayIndex = (stamp?: string | null) => stamp ? Date.parse(`${stamp.slice(0, 10)}T00:00:00Z`) / DAY_MS : NaN;
export const dealCurrency = (code?: string) => code && /^[A-Z]{3}$/.test(code) ? code : "BRL";

export function clinicManagement(deals: Deal[], filters: Filters, today: string, minDays: number, sourceKey?: string) {
  const scope = applyFilters(deals, { ...filters, from: undefined, to: undefined, status: undefined });
  const cohort = scope.filter((deal) => {
    const date = deal.addTime.slice(0, 10);
    return (!filters.from || date >= filters.from) && (!filters.to || date <= filters.to);
  });
  const wins = scope.filter((deal) => matchesWonPeriod(deal, filters));
  const { wonFrom, wonTo } = filters;
  const previous = wonFrom && wonTo && wonFrom <= wonTo && Number.isFinite(dayIndex(wonFrom)) && Number.isFinite(dayIndex(wonTo))
    ? previousPeriod(wonFrom, wonTo) : undefined;
  const priorWins = previous ? scope.filter((deal) => matchesWonPeriod(deal, { wonFrom: previous.from, wonTo: previous.to })) : [];
  const losses = groupBy(cohort.filter((deal) => deal.status === "lost"), (deal) => deal.lostReason?.trim() || "Sem motivo informado");
  const sources = sourceKey ? [...groupBuckets(wins, (deal) => customValueToKeys(deal.custom[sourceKey] ?? null) ?? "Sem captação informada")]
    .map(([source, records]) => ({
      source, count: records.length,
      amounts: groupBy(records, (deal) => dealCurrency(deal.currency)),
    })).sort((a, b) => b.count - a.count || a.source.localeCompare(b.source, "pt-BR")) : [];
  const open = scope.filter((deal) => deal.status === "open");
  const todayIndex = dayIndex(today);
  let unknownAge = 0;
  const attention = open.flatMap((deal) => {
    const days = todayIndex - dayIndex(deal.stageChangeTime);
    if (!Number.isFinite(days) || days < 0) { unknownAge++; return []; }
    return days >= minDays ? [{ deal, days }] : [];
  }).sort((a, b) => b.days - a.days || a.deal.id - b.deal.id);
  return { wins: wins.length, leads: cohort.length, open: open.length, unknownAge, attention, losses, sources,
    amounts: groupBy(wins, (deal) => dealCurrency(deal.currency)),
    previousWins: previous ? priorWins.length : undefined,
    previousAmounts: groupBy(priorWins, (deal) => dealCurrency(deal.currency)) };
}
