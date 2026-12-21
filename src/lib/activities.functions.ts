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
  outcomeId?: number | null;
}
export const getActivities = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ connectionId: z.string().uuid() }))
  .handler(async ({ context, data }): Promise<Response> => {
    const r = await context.supabase
      .from("pipedrive_connections")
      .select("id,api_domain,organization_id")
      .eq("id", data.connectionId)
      .maybeSingle();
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
      type RawActivity = {
            id: number;
            subject: string;
            type: string;
            owner_id: number;
            deal_id: number | null;
            add_time: string;
            due_date: string;
            done: boolean;
            marked_as_done_time: string | null;
            outcome?: number | null;
            is_deleted: boolean;
            update_time?: string | null;
      };
      const { readAllRecords } = await import("./deal-reader");
      const pages = await readAllRecords<RawActivity>(
        (path, params) => pdGet(access, path, params, "v2", deadline),
        (rows) => { for (const a of rows)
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
              outcomeId: typeof a.outcome === "number" ? a.outcome : null,
            }); },
        { paths: ["/activities"] },
      );
      console.info("pipedrive_activities", { records: items.length, pages, durationMs: Date.now() - started });
      return {
        activities: [...new Map(items.map((a) => [a.id, a])).values()],
        fetchedAt: new Date().toISOString(),
      };
    });
    return Response.json(result, { headers: { "cache-control": "private, no-store" } });
  });

export const getActivityOutcomes = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ connectionId: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { data: conn, error } = await context.supabase.from("pipedrive_connections")
      .select("id,api_domain").eq("id", data.connectionId).maybeSingle();
    if (error || !conn?.api_domain) throw new Error("Conexão não autorizada");
    const { getAccess, pdGet } = await import("./pipedrive.server");
    const access = await getAccess(conn.id, conn.api_domain);
    const response = await pdGet<{ data: unknown }>(access, "/activityFields/outcome", {}, "v2");
    const field = z.object({
      options: z.array(z.object({ id: z.number(), label: z.string() })),
    }).safeParse(response.data);
    if (!field.success) throw new Error("Resultados de atividade não disponíveis nesta conexão.");
    return field.data.options;
  });
