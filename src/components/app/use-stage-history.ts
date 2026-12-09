import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import type { StageEvent } from "@/lib/stage-history";

const PAGE_SIZE = 500;

export function useStageHistory(connectionId: string | undefined, enabled: boolean, from?: string, to?: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["stage-history", user?.id, connectionId, from, to],
    enabled: Boolean(enabled && connectionId && user),
    staleTime: 60_000,
    queryFn: async ({ signal }) => {
      if (!connectionId) throw new Error("Conexão indisponível.");
      const start = from ? new Date(`${from}T00:00:00`) : undefined;
      const end = to ? new Date(`${to}T00:00:00`) : undefined;
      if (end) end.setDate(end.getDate() + 1);
      const result: StageEvent[] = [];
      let cursor: string | undefined;
      for (;;) {
        let query = supabase.from("pipedrive_events")
          .select("id,deal_id,stage_id,previous_stage_id,occurred_at")
          .eq("connection_id", connectionId)
          .not("previous_stage_id", "is", null)
          .order("id").limit(PAGE_SIZE);
        if (cursor) query = query.gt("id", cursor);
        if (start) query = query.gte("occurred_at", start.toISOString());
        if (end) query = query.lt("occurred_at", end.toISOString());
        const { data, error } = await query.abortSignal(signal);
        if (error) throw error;
        result.push(...data);
        if (data.length < PAGE_SIZE) return result;
        cursor = data.at(-1)?.id;
      }
    },
  });
}
