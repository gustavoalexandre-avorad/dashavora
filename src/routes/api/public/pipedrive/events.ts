import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
const payload = z.object({ meta: z.object({ id: z.string().max(100), entity: z.literal("deal"), action: z.string().max(30), entity_id: z.coerce.number().int().positive(), timestamp: z.string().datetime(), webhook_id: z.coerce.number().int(), host: z.string().max(254) }), data: z.object({ stage_id: z.number().int().nullable().optional(), status: z.string().max(30).optional() }).nullable(), previous: z.object({ stage_id: z.number().int().nullable().optional() }).nullable().optional() });
export const Route = createFileRoute("/api/public/pipedrive/events")({ server: { handlers: { POST: async ({ request }) => {
  const connection = z.string().uuid().safeParse(new URL(request.url).searchParams.get("connection"));
  if (!connection.success) return new Response("Invalid connection", { status: 400 });
  const { validWebhookAuth } = await import("@/lib/webhook.server");
  if (!await validWebhookAuth(request.headers.get("authorization") ?? "", connection.data)) return new Response("Unauthorized", { status: 401 });
  const text = await request.text();
  if (text.length > 1_000_000) return new Response("Payload too large", { status: 413 });
  let body: unknown;
  try { body = JSON.parse(text); } catch { return new Response("Invalid JSON", { status: 400 }); }
  const parsed = payload.safeParse(body);
  if (!parsed.success) return new Response("Invalid event", { status: 400 });
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: conn } = await supabaseAdmin.from("pipedrive_connections").select("id,organization_id,company_domain,webhook_id").eq("id", connection.data).maybeSingle();
  const event = parsed.data;
  if (!conn || event.meta.host !== `${conn.company_domain}.pipedrive.com` || conn.webhook_id !== event.meta.webhook_id) return new Response("Forbidden", { status: 403 });
  const { error } = await supabaseAdmin.from("pipedrive_events").upsert({ connection_id: conn.id, event_key: event.meta.id, deal_id: event.meta.entity_id, occurred_at: event.meta.timestamp, stage_id: event.data?.stage_id ?? null, previous_stage_id: event.previous?.stage_id ?? null, status: event.data?.status ?? null, action: event.meta.action }, { onConflict: "connection_id,event_key", ignoreDuplicates: true });
  if (error) return new Response("Event could not be stored", { status: 500 });
  const { datasetCache } = await import("@/lib/pipedrive.server");
  datasetCache.invalidate(`${conn.organization_id}:${conn.id}`);
  return new Response(null, { status: 204 });
} } } });