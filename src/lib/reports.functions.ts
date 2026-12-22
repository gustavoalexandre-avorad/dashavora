import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Tables } from "@/integrations/supabase/types";
import { canShareReport } from "./report-policy";
import { reportSchema } from "./report-engine";
import { isMonthlyGoal } from "./monthly-goal";
const scope = z.object({ organizationId: z.string().uuid(), connectionId: z.string().uuid() });
export const listReports = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(scope)
  .handler(async ({ context, data }) => {
    const PAGE = 1000;
    const rows: Tables<"analytics_reports">[] = [];
    // Read every page; a single request is capped at 1000 rows.
    for (let start = 0; ; start += PAGE) {
      const r = await context.supabase
        .from("analytics_reports")
        .select("id,organization_id,connection_id,user_id,name,config,shared,on_dashboard,created_at,updated_at")
        .eq("organization_id", data.organizationId)
        .eq("connection_id", data.connectionId)
        .order("updated_at", { ascending: false })
        .order("id")
        .range(start, start + PAGE - 1);
      if (r.error) throw new Error(r.error.message);
      rows.push(...r.data.filter(row => !isMonthlyGoal(row.config)));
      if (r.data.length < PAGE) return rows;
    }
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
      .maybeSingle();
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
          .maybeSingle()
      : await context.supabase.from("analytics_reports").insert(row).select("id").single();
    if (r.error) throw new Error(r.error.message);
    if (!r.data) throw new Error("Relatório não encontrado ou sem permissão.");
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
      .maybeSingle();
    if (r.error) throw new Error(r.error.message);
    if (!r.data) throw new Error("Relatório não encontrado ou sem permissão.");
    return { ok: true };
  });
