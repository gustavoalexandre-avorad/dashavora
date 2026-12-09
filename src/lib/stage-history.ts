import type { Deal, Filters, Stage } from "./metrics";
import { localDay } from "./filter-state";

export interface StageEvent {
  id: string;
  deal_id: number;
  stage_id: number | null;
  previous_stage_id: number | null;
  occurred_at: string;
}

export function recordedStageEntries(
  events: readonly StageEvent[], deals: readonly Deal[], stages: readonly Stage[],
  filters: Pick<Filters, "stageId" | "pipelineId">, from?: string, to?: string,
): Deal[] {
  const byDeal = new Map(deals.map((deal) => [deal.id, deal]));
  const byStage = new Map(stages.map((stage) => [stage.id, stage]));
  const seen = new Set<string>();
  return events.flatMap((event) => {
    if (event.stage_id === null || event.previous_stage_id === null || event.stage_id === event.previous_stage_id) return [];
    const stage = byStage.get(event.stage_id);
    const deal = byDeal.get(event.deal_id);
    if (!stage || !deal || (filters.stageId && stage.id !== filters.stageId) ||
      (filters.pipelineId && stage.pipelineId !== filters.pipelineId)) return [];
    const timestamp = Date.parse(event.occurred_at);
    if (!Number.isFinite(timestamp)) return [];
    const date = new Date(timestamp);
    const day = localDay(date);
    if ((from && day < from) || (to && day > to)) return [];
    const key = `${deal.id}:${event.previous_stage_id}:${stage.id}:${timestamp}`;
    if (seen.has(key)) return [];
    seen.add(key);
    const time = [date.getHours(), date.getMinutes(), date.getSeconds()].map((part) => String(part).padStart(2, "0")).join(":");
    return [{ ...deal, stageId: stage.id, pipelineId: stage.pipelineId, stageChangeTime: `${day}T${time}` }];
  });
}
