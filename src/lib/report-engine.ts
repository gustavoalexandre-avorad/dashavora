import { z } from "zod";
import { customValueToKeys, brl, pct, num, type Deal, type Filters } from "./metrics";
import {
  METRIC_DEFINITIONS,
  semanticMetrics,
  uniqueDeals,
  type MetricId,
} from "./semantic-metrics";
import type { PipedriveData } from "./pipedrive.functions";
export const reportSchema = z.object({
  dimension: z.string().max(100),
  column: z.string().max(100).default("none"),
  metric: z.enum(METRIC_DEFINITIONS.map((m) => m.id) as [MetricId, ...MetricId[]]),
  view: z.enum(["bar", "table", "line", "area", "kpi", "matrix"]).default("bar"),
  filters: z
    .object({
      pipedriveFilterId: z.number().int().positive().optional(),
      from: z.string().optional(),
      to: z.string().optional(),
      wonFrom: z.string().optional(),
      wonTo: z.string().optional(),
      pipelineId: z.number().nullable().optional(),
      stageId: z.number().optional(),
      ownerId: z.number().optional(),
      status: z.enum(["open", "won", "lost", "deleted"]).optional(),
      custom: z
        .array(
          z.object({
            key: z.string(),
            op: z.enum(["in", "contains", "gte", "lte"]),
            value: z.union([z.string(), z.number(), z.array(z.string())]),
          }),
        )
        .optional(),
    })
    .optional(),
});
export type ReportConfig = z.infer<typeof reportSchema>;
export interface Dimension {
  id: string;
  label: string;
  keys: (d: Deal) => string[];
  labelFor: (key: string) => string;
  multi?: boolean;
}
export function dimensions(data: PipedriveData): Dimension[] {
  const simple = (
    id: string,
    label: string,
    keys: (d: Deal) => string[],
    labelFor = (key: string) => key,
  ): Dimension => ({ id, label, keys, labelFor });
  return [
    simple(
      "owner",
      "Responsável",
      (d) => [String(d.ownerId)],
      (k) => data.users.find((u) => String(u.id) === k)?.name ?? k,
    ),
    simple(
      "stage",
      "Etapa",
      (d) => [String(d.stageId)],
      (k) => data.stages.find((s) => String(s.id) === k)?.name ?? k,
    ),
    simple(
      "pipeline",
      "Pipeline",
      (d) => [String(d.pipelineId)],
      (k) => data.pipelines.find((p) => String(p.id) === k)?.name ?? k,
    ),
    simple(
      "status",
      "Status",
      (d) => [d.status],
      (k) => ({ open: "Em aberto", won: "Ganho", lost: "Perdido", deleted: "Excluído" })[k] ?? k,
    ),
    simple("month", "Mês de criação", (d) => [d.addTime.slice(0, 7)]),
    simple("lossReason", "Motivo de perda", (d) => [d.lostReason ?? "(sem valor)"]),
    ...data.fields.map((f) => ({
      ...simple(
        f.key,
        f.name,
        (d) => customValueToKeys(d.custom[f.key] ?? null) ?? ["(sem valor)"],
      ),
      multi: f.type === "set",
    })),
  ];
}
export function aggregateReport(deals: Deal[], row: Dimension, column?: Dimension, filters: Filters = {}, requested?: readonly MetricId[]) {
  const groups = new Map<string, { row: string; column: string; deals: Deal[] }>();
  for (const d of uniqueDeals(deals))
    for (const r of new Set(row.keys(d)))
      for (const c of new Set(column?.keys(d) ?? [""])) {
        const key = JSON.stringify([r, c]);
        const g = groups.get(key) ?? { row: r, column: c, deals: [] };
        g.deals.push(d);
        groups.set(key, g);
      }
  return [...groups.values()].map((g) => ({
    ...g,
    key: JSON.stringify([g.row, g.column]),
    label: row.labelFor(g.row),
    columnLabel: column?.labelFor(g.column) ?? "",
    values: semanticMetrics(g.deals, filters, requested),
  }));
}
export function formatMetric(metric: MetricId, value: number | null) {
  if (value === null) return "—";
  const f = METRIC_DEFINITIONS.find((m) => m.id === metric)?.format;
  return f === "money"
    ? brl(value)
    : f === "percent"
      ? pct(value)
      : f === "days"
        ? `${value.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} dias`
        : f === "decimal"
          ? value.toLocaleString("pt-BR", { maximumFractionDigits: 1 })
          : num(value);
}
export function csvText(rows: (string | number | null)[][]) {
  const safe = (v: string | number | null) => {
    const s = v === null ? "" : String(v);
    return '"' + (/^[=+@\-\t\r]/.test(s) ? "'" + s : s).replaceAll('"', '""') + '"';
  };
  return "\uFEFF" + rows.map((r) => r.map(safe).join(";")).join("\r\n");
}
export async function exportReport(
  rows: (string | number | null)[][],
  name: string,
  kind: "csv" | "xlsx",
) {
  let blob: Blob;
  if (kind === "csv") blob = new Blob([csvText(rows)], { type: "text/csv;charset=utf-8" });
  else {
    const { default: ExcelJS } = await import("exceljs");
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Relatório");
    rows.forEach((row) => sheet.addRow(row));
    sheet.getRow(1).font = { bold: true };
    sheet.columns.forEach((c) => {
      c.width = 25;
    });
    const buffer = await workbook.xlsx.writeBuffer();
    blob = new Blob([buffer as ArrayBuffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${name.replace(/[^\p{L}\p{N} -]/gu, "") || "relatorio"}.${kind}`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
