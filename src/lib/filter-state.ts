import { previousPeriod, type Filters } from "./metrics";

export const localDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Current month: from the 1st to today, in the user's local calendar. */
export function currentMonth(now = new Date()): { from: string; to: string } {
  return { from: localDay(new Date(now.getFullYear(), now.getMonth(), 1)), to: localDay(now) };
}

export function defaultFilters(now = new Date()): Filters {
  return currentMonth(now);
}

export function previousReportFilters(filters: Filters): Filters | undefined {
  const { from, to, wonFrom, wonTo } = filters;
  if (!from || !to || from > to || !Number.isFinite(Date.parse(from)) || !Number.isFinite(Date.parse(to))) return;
  if (wonFrom || wonTo) {
    if (!wonFrom || !wonTo || wonFrom > wonTo || !Number.isFinite(Date.parse(wonFrom)) || !Number.isFinite(Date.parse(wonTo))) return;
    const previousWon = previousPeriod(wonFrom, wonTo);
    return { ...filters, ...previousPeriod(from, to), wonFrom: previousWon.from, wonTo: previousWon.to };
  }
  return { ...filters, ...previousPeriod(from, to) };
}

export function scopedFilters(state: { scope: string; filters: Filters }, scope: string, primaryPipelineId?: number | null): Filters {
  const filters = state.scope === scope ? state.filters : defaultFilters();
  return { ...filters, pipelineId: filters.pipelineId === undefined ? primaryPipelineId ?? null : filters.pipelineId };
}

export function changePipeline(filters: Filters, pipelineId: number | null): Filters {
  return { ...filters, pipelineId, stageId: undefined };
}

/** Selecting a provider filter starts with its exact base, without implicit month/pipeline bounds. */
export function changePipedriveFilter(filterId: number | null): Filters {
  return { pipelineId: null, ...(filterId === null ? {} : { pipedriveFilterId: filterId }) };
}

export function changeCreationPeriod(filters: Filters, days: number | null, now = new Date()): Filters {
  const { from: _from, to: _to, ...remaining } = filters;
  if (days === null) return remaining;
  return {
    ...remaining,
    from: localDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - (days - 1))),
    to: localDay(now),
  };
}
