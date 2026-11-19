import type { Filters } from "./metrics";

export function defaultFilters(now = new Date()): Filters {
  const to = now.toISOString().slice(0, 10);
  const from = new Date(now.getTime() - 89 * 86400000).toISOString().slice(0, 10);
  return { from, to };
}

export function scopedFilters(state: { scope: string; filters: Filters }, scope: string, primaryPipelineId?: number | null): Filters {
  const filters = state.scope === scope ? state.filters : defaultFilters();
  return { ...filters, pipelineId: filters.pipelineId === undefined ? primaryPipelineId ?? null : filters.pipelineId };
}

export function changePipeline(filters: Filters, pipelineId: number | null): Filters {
  return { ...filters, pipelineId, stageId: undefined };
}