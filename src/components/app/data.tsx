import { createContext, useContext, useMemo, useState, useCallback, type ReactNode } from "react";
import { useLocation } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getPipedriveData, getWorkspace, type PipedriveData } from "@/lib/pipedrive.functions";
import { applyFilters, previousPeriod, type Filters } from "@/lib/metrics";
import { useAuth } from "@/hooks/useAuth";
import { defaultFilters, scopedFilters } from "@/lib/filter-state";
import { toast } from "sonner";

export const PERIODS = [
  { id: "30", label: "Últimos 30 dias", days: 30 },
  { id: "90", label: "Últimos 90 dias", days: 90 },
  { id: "180", label: "Últimos 6 meses", days: 180 },
  { id: "365", label: "Últimos 12 meses", days: 365 },
];

export function useWorkspace() {
  const { user } = useAuth();
  const fn = useServerFn(getWorkspace);
  return useQuery({ queryKey: ["workspace", user?.id], queryFn: () => fn(), enabled: !!user, staleTime: 60_000, refetchInterval: 60_000 });
}

export function usePipedrive(connectionId: string | undefined, enabled = true) {
  const { user } = useAuth();
  const fn = useServerFn(getPipedriveData);
  return useQuery({
    queryKey: ["pipedrive", connectionId, user?.id],
    queryFn: async ({ signal }) => {
      if (!connectionId) throw new Error("Conexão não selecionada");
      const response = await fn({ data: { connectionId } });
      signal.throwIfAborted();
      if (!response.ok) throw new Error(`Leitura falhou [${response.status}]`);
      return await response.json() as PipedriveData;
    },
    enabled: enabled && !!connectionId && !!user,
    staleTime: 2 * 60 * 1000,
    refetchOnWindowFocus: true,
    retry: 1,
    refetchInterval: 5 * 60 * 1000,
    refetchIntervalInBackground: false,
  });
}

interface FilterCtx { filters: Filters; setFilters: (f: Filters) => void }
const Ctx = createContext<FilterCtx | null>(null);
const DatasetCtx = createContext<ReturnType<typeof useSharedDataset> | null>(null);

export function FiltersProvider({ children }: { children: ReactNode }) {
  const ws = useWorkspace();
  const conn = ws.data?.activeConnection;
  const scope = `${ws.data?.activeOrgId ?? ""}:${conn?.id ?? ""}`;
  const [state, setState] = useState({ scope, filters: defaultFilters() });
  const filters = useMemo(() => scopedFilters(state, scope, conn?.primary_pipeline_id), [state, scope, conn?.primary_pipeline_id]);
  const setFilters = useCallback((next: Filters) => setState({ scope, filters: next }), [scope]);
  const value = useMemo(() => ({ filters, setFilters }), [filters, setFilters]);
  return <Ctx.Provider value={value}><DatasetProvider key={scope}>{children}</DatasetProvider></Ctx.Provider>;
}
function DatasetProvider({ children }: { children: ReactNode }) {
  const dataset = useSharedDataset();
  return <DatasetCtx.Provider value={dataset}>{children}</DatasetCtx.Provider>;
}
export function useFilters() {
  const c = useContext(Ctx);
  if (!c) throw new Error("FiltersProvider missing");
  return c;
}

function useSharedDataset() {
  const { user } = useAuth();
  const read = useServerFn(getPipedriveData);
  const [manualRefreshing, setManualRefreshing] = useState(false);
  const ws = useWorkspace();
  const conn = ws.data?.activeConnection ?? null;
  const { pathname } = useLocation();
  const pd = usePipedrive(conn?.id, !pathname.startsWith("/admin") && pathname !== "/configuracoes" && pathname !== "/conexoes");
  const { filters } = useFilters();
  const qc = useQueryClient();
  const effective = useMemo<Filters>(
    () => filters,
    [filters, conn?.primary_pipeline_id],
  );
  const deals = useMemo(() => (pd.data ? applyFilters(pd.data.deals, effective) : []), [pd.data, effective]);
  const prevDeals = useMemo(() => {
    if (!pd.data || !effective.from || !effective.to) return [];
    return applyFilters(pd.data.deals, { ...effective, ...previousPeriod(effective.from, effective.to) });
  }, [pd.data, effective]);
  const refresh = useCallback(async () => {
    if (!conn) return;
    setManualRefreshing(true);
    try {
      const response = await read({ data: { connectionId: conn.id, force: true } });
      if (!response.ok) throw new Error(`Leitura falhou [${response.status}]`);
      const data = await response.json() as PipedriveData;
      qc.setQueryData(["pipedrive", conn.id, user?.id], data);
    } catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível atualizar. Dados anteriores preservados."); }
    finally { setManualRefreshing(false); }
  }, [conn?.id, read, qc, user?.id]);
  return {
    ws,
    conn,
    pd,
    refreshing: pd.isFetching || manualRefreshing,
    data: pd.data,
    deals,
    prevDeals,
    filters: effective,
    refresh,
  };
}
export function useDataset() {
  const dataset = useContext(DatasetCtx);
  if (!dataset) throw new Error("DatasetProvider missing");
  return dataset;
}

export const dealUrl = (domain: string | null | undefined, id: number) =>
  domain ? `https://${domain}.pipedrive.com/deal/${id}` : undefined;
