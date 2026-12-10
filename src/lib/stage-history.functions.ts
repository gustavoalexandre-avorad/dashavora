import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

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
    const { data: connection, error: accessError } = await context.supabase
      .from("pipedrive_connections").select("id,webhook_id")
      .eq("id", data.connectionId).maybeSingle();
    if (accessError || !connection?.webhook_id) throw new Error("Histórico indisponível para esta conexão.");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const pageSize = 500;
    let query = supabaseAdmin.from("pipedrive_events")
      .select("id,deal_id,stage_id,previous_stage_id,occurred_at")
      .eq("connection_id", connection.id)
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
