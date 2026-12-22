import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { MONTHLY_GOAL_KIND, monthSchema, monthlyGoalSchema } from "./monthly-goal";

const scope = z.object({ organizationId: z.string().uuid(), connectionId: z.string().uuid(), month: monthSchema });

async function goalAccess(supabase: SupabaseClient<Database>, userId: string, data: z.infer<typeof scope>) {
  const [role, admin, connection, organization] = await Promise.all([
    supabase.rpc("org_role_of", { _org: data.organizationId, _user: userId }),
    supabase.rpc("has_role", { _user_id: userId, _role: "admin" }),
    supabase.from("pipedrive_connections").select("organization_id").eq("id", data.connectionId).maybeSingle(),
    supabase.from("organizations").select("status").eq("id", data.organizationId).maybeSingle(),
  ]);
  if (role.error || admin.error || connection.error || organization.error ||
    (!role.data && admin.data !== true) || organization.data?.status !== "active" ||
    connection.data?.organization_id !== data.organizationId) throw new Error("Clínica não autorizada.");
  // Platform administrators have no artificial client membership. Only the goal configuration
  // is accessed through the service client, after verifying their role and tenant connection.
  const db = admin.data === true ? (await import("@/integrations/supabase/client.server")).supabaseAdmin : supabase;
  return { db, canEdit: admin.data === true || role.data === "owner" || role.data === "manager" };
}

export const getMonthlyGoal = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(scope)
  .handler(async ({ context, data }) => {
    const { db } = await goalAccess(context.supabase, context.userId, data);
    const result = await db.from("analytics_reports").select("config,created_at")
      .eq("organization_id", data.organizationId).eq("connection_id", data.connectionId)
      .eq("shared", true).eq("config->>kind", MONTHLY_GOAL_KIND).eq("config->>month", data.month)
      .order("created_at", { ascending: false }).order("id", { ascending: false }).limit(1).maybeSingle();
    if (result.error) throw new Error("Não foi possível consultar a meta.");
    if (!result.data) return null;
    return monthlyGoalSchema.parse(result.data.config);
  });

export const saveMonthlyGoal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(scope.extend({ amount: monthlyGoalSchema.shape.amount }))
  .handler(async ({ context, data }) => {
    const { db, canEdit } = await goalAccess(context.supabase, context.userId, data);
    if (!canEdit) throw new Error("Somente administradores e gerentes autorizados podem configurar metas.");
    const config = monthlyGoalSchema.parse({
      kind: MONTHLY_GOAL_KIND, month: data.month, currency: "BRL",
      amount: data.amount === null ? null : Math.round(data.amount * 100) / 100,
    });
    // A new shared configuration is a revision of the monthly goal. Latest revision wins.
    const result = await db.from("analytics_reports").insert({
      organization_id: data.organizationId, connection_id: data.connectionId, user_id: context.userId,
      name: "Meta mensal de vendas · " + data.month, config, shared: true, on_dashboard: false,
    });
    if (result.error) throw new Error("Não foi possível salvar a meta.");
    return config;
  });
