import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useAuth } from "@/hooks/useAuth";
import { getStageHistoryCoverage, getStageHistoryPage } from "@/lib/stage-history.functions";
import type { StageEvent } from "@/lib/stage-history";

export function useStageCoverage(connectionId: string | undefined, enabled: boolean) {
  const { user } = useAuth();
  const read = useServerFn(getStageHistoryCoverage);
  return useQuery({
    queryKey: ["stage-coverage", user?.id, connectionId],
    enabled: Boolean(enabled && connectionId && user),
    staleTime: 60_000,
    refetchInterval: 5 * 60_000,
    queryFn: () => {
      if (!connectionId) throw new Error("Conexão indisponível.");
      return read({ data: { connectionId } });
    },
  });
}

export function useStageHistory(connectionId: string | undefined, enabled: boolean, from?: string, to?: string, stageId?: number) {
  const { user } = useAuth();
  const readPage = useServerFn(getStageHistoryPage);
  return useQuery({
    queryKey: ["stage-history", user?.id, connectionId, from, to, stageId],
    enabled: Boolean(enabled && connectionId && user),
    staleTime: 60_000,
    queryFn: async ({ signal }) => {
      if (!connectionId) throw new Error("Conexão indisponível.");
      const start = from ? new Date(`${from}T00:00:00`) : undefined;
      const end = to ? new Date(`${to}T00:00:00`) : undefined;
      if (end) end.setDate(end.getDate() + 1);
      const result: StageEvent[] = [];
      const bounds = {
        connectionId, stageId, from: start?.toISOString(), until: end?.toISOString(),
      };
      let cursor: string | undefined;
      do {
        signal.throwIfAborted();
        const page = await readPage({ data: { ...bounds, cursor } });
        signal.throwIfAborted();
        result.push(...page.entries);
        cursor = page.next;
      } while (cursor);
      return result;
    },
  });
}
