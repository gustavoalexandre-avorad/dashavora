import { z } from "zod";
import type { Deal } from "./metrics";
import { dealCurrency } from "./clinic-management";

export const MONTHLY_GOAL_KIND = "monthly-sales-goal";
export const monthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
export const monthlyGoalSchema = z.object({
  kind: z.literal(MONTHLY_GOAL_KIND),
  month: monthSchema,
  currency: z.literal("BRL"),
  amount: z.number().positive().max(1_000_000_000).nullable(),
});
export type MonthlyGoal = z.infer<typeof monthlyGoalSchema>;

export function isMonthlyGoal(config: unknown) {
  return typeof config === "object" && config !== null && "kind" in config && config.kind === MONTHLY_GOAL_KIND;
}

const dayFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric",
});
export function salesDay(value: Date) {
  const parts = dayFormatter.formatToParts(value);
  return ["year", "month", "day"].map(part => parts.find(item => item.type === part)?.value).join("-");
}

export function monthlySales(deals: readonly Deal[], goal: MonthlyGoal, today = salesDay(new Date())) {
  const monthEnd = today.slice(0, 7) === goal.month ? today : goal.month + "-31";
  let sold = 0;
  let wins = 0;
  let missingDate = 0;
  let otherCurrency = 0;
  for (const deal of new Map(deals.map(item => [item.id, item])).values()) {
    if (deal.status !== "won") continue;
    const iso = deal.wonTime?.replace(" ", "T");
    const at = iso ? Date.parse(/T/.test(iso) && !/(?:Z|[+-]\d{2}:?\d{2})$/i.test(iso) ? iso + "Z" : iso) : NaN;
    if (!Number.isFinite(at)) { missingDate++; continue; }
    const day = /^\d{4}-\d{2}-\d{2}$/.test(iso ?? "") ? iso! : salesDay(new Date(at));
    if (!day.startsWith(goal.month) || day > monthEnd || day > today) continue;
    if (dealCurrency(deal.currency) !== goal.currency) { otherCurrency++; continue; }
    sold += Number.isFinite(deal.value) ? deal.value : 0;
    wins++;
  }
  const target = goal.amount;
  const remaining = target === null ? null : Math.max(0, target - sold);
  const ratio = target === null ? null : sold / target;
  return { sold, wins, missingDate, otherCurrency, remaining, ratio };
}
