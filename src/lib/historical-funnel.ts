import { customValueToKeys, groupBuckets, type Deal } from "./metrics";
import type { StageEvent } from "./stage-history";

function providerTimestamp(value: string) {
  const normalized = value.replace(" ", "T");
  return Date.parse(/T\d{2}:\d{2}:\d{2}(\.\d+)?$/.test(normalized) ? `${normalized}Z` : normalized);
}

export function historicalFunnel(
  deals: Deal[], events: readonly StageEvent[], scheduledId: number, attendedId: number,
  sourceKey: string, firstAt: string,
) {
  const first = Date.parse(firstAt);
  const eligible = deals.filter((deal) => providerTimestamp(deal.addTime) >= first);
  const byDeal = new Map<number, { stageId: number; at: number }[]>();
  for (const event of events) {
    const destination = event.stage_id;
    if ((destination !== scheduledId && destination !== attendedId) ||
      event.previous_stage_id === null || event.previous_stage_id === destination) continue;
    const at = Date.parse(event.occurred_at);
    if (!Number.isFinite(at)) continue;
    const list = byDeal.get(event.deal_id) ?? [];
    list.push({ stageId: destination, at });
    byDeal.set(event.deal_id, list);
  }
  const reached = new Map(eligible.map((deal) => {
    const list = byDeal.get(deal.id) ?? [];
    const created = providerTimestamp(deal.addTime);
    const scheduled = Math.min(...list.filter((event) => event.stageId === scheduledId && event.at >= created).map((event) => event.at));
    const attended = Math.min(...list.filter((event) => event.stageId === attendedId && event.at > scheduled).map((event) => event.at));
    const won = deal.status === "won" && deal.wonTime ? providerTimestamp(deal.wonTime) : NaN;
    return [deal.id, {
      scheduled: Number.isFinite(scheduled),
      attended: Number.isFinite(attended),
      won: Number.isFinite(won) && won >= attended,
    }] as const;
  }));
  const groups = groupBuckets(eligible, (deal) => customValueToKeys(deal.custom[sourceKey] ?? null) ?? "Sem captação informada");
  return {
    excluded: deals.length - eligible.length,
    rows: [...groups].map(([source, members]) => {
      const steps = members.map((deal) => reached.get(deal.id));
      return {
        source, leads: members.length,
        scheduled: steps.filter((step) => step?.scheduled).length,
        attended: steps.filter((step) => step?.attended).length,
        won: steps.filter((step) => step?.won).length,
      };
    }).sort((a, b) => b.leads - a.leads || a.source.localeCompare(b.source, "pt-BR")),
  };
}
