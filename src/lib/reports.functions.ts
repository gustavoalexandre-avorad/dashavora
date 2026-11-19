import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { canShareReport } from "./report-policy";
import { reportSchema } from "./report-engine";
const scope = z.object({ organizationId: z.string().uuid(), connectionId: z.string().uuid() });
export const listReports = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(scope)
  .handler(async ({ context, data }) => {
    const r = await context.supabase
      .from("analytics_reports")
      .select("*")
      .eq("organization_id", data.organizationId)
      .eq("connection_id", data.connectionId)
      .order("updated_at", { ascending: false });
    if (r.error) throw new Error(r.error.message);
    return r.data;
  });
export const saveReport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    scope.extend({
      id: z.string().uuid().optional(),
      name: z.string().trim().min(1).max(120),
      config: reportSchema,
      shared: z.boolean(),
      onDashboard: z.boolean(),
    }),
  )
  .handler(async ({ context, data }) => {
    const membership = await context.supabase
      .from("organization_members")
      .select("role")
      .eq("organization_id", data.organizationId)
      .eq("user_id", context.userId)
      .single();
    if (membership.error || !membership.data) throw new Error("Clínica não autorizada");
    if (data.shared && !canShareReport(membership.data.role))
      throw new Error("Somente gestores podem compartilhar relatórios");
    const row = {
      organization_id: data.organizationId,
      connection_id: data.connectionId,
      user_id: context.userId,
      name: data.name,
      config: JSON.parse(JSON.stringify(data.config)),
      shared: data.shared,
      on_dashboard: data.onDashboard,
      updated_at: new Date().toISOString(),
    };
    const r = data.id
      ? await context.supabase
          .from("analytics_reports")
          .update(row)
          .eq("id", data.id)
          .eq("user_id", context.userId)
          .select("id")
          .single()
      : await context.supabase.from("analytics_reports").insert(row).select("id").single();
    if (r.error) throw new Error(r.error.message);
    return r.data;
  });
export const deleteReport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const r = await context.supabase
      .from("analytics_reports")
      .delete()
      .eq("id", data.id)
      .eq("user_id", context.userId)
      .select("id")
      .single();
    if (r.error) throw new Error(r.error.message);
    return { ok: true };
  });
