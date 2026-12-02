import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
export interface Activity {
  id: number;
  subject: string;
  type: string;
  ownerId: number;
  dealId: number | null;
  created: string;
  due: string | null;
  done: boolean;
  doneAt: string | null;
}
export const getActivities = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ connectionId: z.string().uuid() }))
  .handler(async ({ context, data }): Promise<Response> => {
    const r = await context.supabase
      .from("pipedrive_connections")
      .select("id,api_domain,organization_id")
      .eq("id", data.connectionId)
      .single();
    if (r.error || !r.data?.api_domain) throw new Error("Conexão não autorizada");
    const { getAccess, pdGet } = await import("./pipedrive.server");
    const { activityCache } = await import("./activities.server");
    const conn = r.data;
    const result = await activityCache.get(`${conn.organization_id}:${conn.id}`, async () => {
      const started = Date.now();
      const { READ_BUDGET_MS } = await import("./provider-policy");
      const deadline = started + READ_BUDGET_MS;
      const access = await getAccess(conn.id, conn.api_domain ?? "");
      const items: Activity[] = [];
      const seen = new Set<string>();
      let cursor: string | undefined;
      let pages = 0;
      do {
        const response = await pdGet<{
          data: {
            id: number;
            subject: string;
            type: string;
            owner_id: number;
            deal_id: number | null;
            add_time: string;
            due_date: string;
            done: boolean;
            marked_as_done_time: string | null;
            is_deleted: boolean;
          }[];
          additional_data?: { next_cursor?: string | null };
        }>(access, "/activities", { limit: 500, ...(cursor ? { cursor } : {}) }, "v2", deadline);
        pages++;
        for (const a of response.data ?? [])
          if (!a.is_deleted)
            items.push({
              id: a.id,
              subject: a.subject,
              type: a.type,
              ownerId: a.owner_id,
              dealId: a.deal_id,
              created: a.add_time,
              due: a.due_date || null,
              done: a.done,
              doneAt: a.marked_as_done_time,
            });
        const next = response.additional_data?.next_cursor;
        if (!next) break;
        if (seen.has(next)) throw new Error("Paginação de atividades repetida");
        seen.add(next);
        cursor = next;
      } while (cursor);
      console.info("pipedrive_activities", { records: items.length, pages, durationMs: Date.now() - started });
      return {
        activities: [...new Map(items.map((a) => [a.id, a])).values()],
        fetchedAt: new Date().toISOString(),
      };
    });
    return Response.json(result, { headers: { "cache-control": "private, no-store" } });
  });
