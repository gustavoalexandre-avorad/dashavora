import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

async function authorizedConnection(supabase: SupabaseClient<Database>, connectionId: string) {
  const { data, error } = await supabase.from("pipedrive_connections").select("id,webhook_id")
    .eq("id", connectionId).maybeSingle();
  if (error || !data?.webhook_id) throw new Error("Histórico indisponível para esta conexão.");
  return data.id;
}

export const getStageHistoryCoverage = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ connectionId: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const id = await authorizedConnection(context.supabase, data.connectionId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [first, latest] = await Promise.all([
      supabaseAdmin.from("pipedrive_events").select("occurred_at")
        .eq("connection_id", id).order("occurred_at").limit(1).maybeSingle(),
      supabaseAdmin.from("pipedrive_events").select("received_at")
        .eq("connection_id", id).order("received_at", { ascending: false }).limit(1).maybeSingle(),
    ]);
    if (first.error || latest.error) throw new Error("Não foi possível consultar a cobertura dos eventos.");
    return { firstAt: first.data?.occurred_at ?? null, lastReceivedAt: latest.data?.received_at ?? null };
  });

export const getStageHistoryPage = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({
    connectionId: z.string().uuid(),
    cursor: z.string().uuid().optional(),
    from: z.string().datetime().optional(),
    until: z.string().datetime().optional(),
    stageId: z.number().int().positive().optional(),
  }))
  .handler(async ({ context, data }) => {
    const id = await authorizedConnection(context.supabase, data.connectionId);

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const pageSize = 500;
    let query = supabaseAdmin.from("pipedrive_events")
      .select("id,deal_id,stage_id,previous_stage_id,occurred_at")
      .eq("connection_id", id)
      .not("previous_stage_id", "is", null)
      .not("stage_id", "is", null)
      .order("id").limit(pageSize);
    if (data.cursor) query = query.gt("id", data.cursor);
    if (data.from) query = query.gte("occurred_at", data.from);
    if (data.until) query = query.lt("occurred_at", data.until);
    if (data.stageId) query = query.eq("stage_id", data.stageId);
    const result = await query;
    if (result.error) throw new Error("Não foi possível consultar os eventos de etapa.");
    return {
      entries: result.data,
      next: result.data.length === pageSize ? result.data.at(-1)?.id : undefined,
    };
  });
