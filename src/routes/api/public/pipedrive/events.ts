import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const payload = z.object({ meta: z.object({ id: z.string().max(100), entity: z.literal("deal"), action: z.string().max(30), entity_id: z.coerce.number().int().positive(), timestamp: z.string().datetime(), webhook_id: z.coerce.number().int(), host: z.string().max(254) }), data: z.object({ stage_id: z.number().int().nullable().optional(), status: z.string().max(30).optional() }).nullable(), previous: z.object({ stage_id: z.number().int().nullable().optional() }).nullable().optional() });

const reply = (status: number, data: { stored: boolean } | null, error: string | null) =>
  Response.json({ data, error }, { status, headers: { "Cache-Control": "no-store" } });

export const Route = createFileRoute("/api/public/pipedrive/events")({ server: { handlers: { POST: async ({ request }) => {
  try {
    const connection = z.string().uuid().safeParse(new URL(request.url).searchParams.get("connection"));
    if (!connection.success) return reply(400, null, "Invalid connection");
    const { validWebhookAuth } = await import("@/lib/webhook.server");
    if (!await validWebhookAuth(request.headers.get("authorization") ?? "", connection.data)) {
      console.warn("Pipedrive event rejected: unauthorized", { connection: connection.data });
      return reply(401, null, "Unauthorized");
    }
    const text = await request.text();
    if (text.length > 1_000_000) return reply(413, null, "Payload too large");
    let body: unknown;
    try { body = JSON.parse(text); } catch { return reply(400, null, "Invalid JSON"); }
    const parsed = payload.safeParse(body);
    if (!parsed.success) return reply(400, null, "Invalid event");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: conn, error: connError } = await supabaseAdmin.from("pipedrive_connections").select("id,organization_id,company_domain,webhook_id").eq("id", connection.data).maybeSingle();
    if (connError) throw new Error(`connection lookup: ${connError.code}`);
    const event = parsed.data;
    if (!conn || event.meta.host !== `${conn.company_domain}.pipedrive.com` || conn.webhook_id !== event.meta.webhook_id) {
      console.warn("Pipedrive event rejected: connection mismatch", { connection: connection.data });
      return reply(403, null, "Forbidden");
    }
    const { error } = await supabaseAdmin.from("pipedrive_events").upsert({ connection_id: conn.id, event_key: event.meta.id, deal_id: event.meta.entity_id, occurred_at: event.meta.timestamp, stage_id: event.data?.stage_id ?? null, previous_stage_id: event.previous?.stage_id ?? null, status: event.data?.status ?? null, action: event.meta.action }, { onConflict: "connection_id,event_key", ignoreDuplicates: true });
    if (error) throw new Error(`event insert: ${error.code}`);
    const { datasetCache } = await import("@/lib/pipedrive.server");
    datasetCache.invalidate(`${conn.organization_id}:${conn.id}`);
    return reply(200, { stored: true }, null);
  } catch (e) {
    console.error("Pipedrive event failed", e instanceof Error ? e.message : "unknown");
    return reply(500, null, "Event could not be stored");
  }
} } } });
