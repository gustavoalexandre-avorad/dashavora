import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getPipedriveData, getWorkspace } from "@/lib/pipedrive.functions";
import { applyFilters, previousPeriod, type Filters } from "@/lib/metrics";
import { useAuth } from "@/hooks/useAuth";

const daysAgo = (n: number) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
export const PERIODS = [
  { id: "30", label: "Últimos 30 dias", days: 30 },
  { id: "90", label: "Últimos 90 dias", days: 90 },
  { id: "180", label: "Últimos 6 meses", days: 180 },
  { id: "365", label: "Últimos 12 meses", days: 365 },
];

export function useWorkspace() {
  const { user } = useAuth();
  const fn = useServerFn(getWorkspace);
  return useQuery({ queryKey: ["workspace", user?.id], queryFn: () => fn(), enabled: !!user });
}

export function usePipedrive(connectionId: string | undefined) {
  const fn = useServerFn(getPipedriveData);
  return useQuery({
    queryKey: ["pipedrive", connectionId],
    queryFn: () => fn({ data: { connectionId: connectionId! } }),
    enabled: !!connectionId,
    staleTime: 2 * 60 * 1000,
    refetchOnWindowFocus: true,
    retry: 1,
  });
}

interface FilterCtx { filters: Filters; setFilters: (f: Filters) => void }
const Ctx = createContext<FilterCtx | null>(null);

export function FiltersProvider({ children }: { children: ReactNode }) {
  const [filters, setFilters] = useState<Filters>({ from: daysAgo(89), to: daysAgo(0) });
  return <Ctx.Provider value={{ filters, setFilters }}>{children}</Ctx.Provider>;
}
export function useFilters() {
  const c = useContext(Ctx);
  if (!c) throw new Error("FiltersProvider missing");
  return c;
}

export function useDataset() {
  const ws = useWorkspace();
  const conn = ws.data?.activeConnection ?? null;
  const pd = usePipedrive(conn?.id);
  const { filters } = useFilters();
  const qc = useQueryClient();
  const effective = useMemo<Filters>(
    () => ({ ...filters, pipelineId: filters.pipelineId ?? conn?.primary_pipeline_id ?? undefined }),
    [filters, conn?.primary_pipeline_id],
  );
  const deals = useMemo(() => (pd.data ? applyFilters(pd.data.deals, effective) : []), [pd.data, effective]);
  const prevDeals = useMemo(() => {
    if (!pd.data || !effective.from || !effective.to) return [];
    return applyFilters(pd.data.deals, { ...effective, ...previousPeriod(effective.from, effective.to) });
  }, [pd.data, effective]);
  return {
    ws,
    conn,
    pd,
    data: pd.data,
    deals,
    prevDeals,
    filters: effective,
    refresh: () => qc.invalidateQueries({ queryKey: ["pipedrive", conn?.id] }),
  };
}

export const dealUrl = (domain: string | null | undefined, id: number) =>
  domain ? `https://${domain}.pipedrive.com/deal/${id}` : undefined;
