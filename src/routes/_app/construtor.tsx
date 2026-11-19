import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { DataGate } from "@/components/app/DataGate";
import { HBar, PageHeader, Panel, SimpleTable } from "@/components/app/ui";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { brl, customValueToKeys, num, pct, type Deal } from "@/lib/metrics";
import { METRIC_DEFINITIONS, semanticMetrics, type MetricId } from "@/lib/semantic-metrics";

export const Route = createFileRoute("/_app/construtor")({
  head: () => ({ meta: [{ title: "Construtor de Relatórios — Clinilytics" }, { name: "description", content: "Monte relatórios cruzando qualquer campo do Pipedrive com métricas comerciais." }, { property: "og:title", content: "Construtor de Relatórios — Clinilytics" }, { property: "og:description", content: "Monte relatórios cruzando qualquer campo do Pipedrive com métricas comerciais." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Page,
});

const METRICS = METRIC_DEFINITIONS.map((definition) => ({ ...definition,
  fmt: (value: number | null) => value === null ? "—" : definition.format === "money" ? brl(value) : definition.format === "percent" ? pct(value) : definition.format === "days" ? `${value.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} dias` : definition.format === "decimal" ? value.toLocaleString("pt-BR", { maximumFractionDigits: 1 }) : num(value),
}));

function Page() {
  const [dim, setDim] = useState("owner");
  const [metric, setMetric] = useState<MetricId>("total");
  return (
    <>
      <PageHeader title="Construtor de Relatórios" description="Escolha uma dimensão e uma métrica." />
      <DataGate>
        {({ data, deals }) => {
          const dims: { id: string; label: string; fn: (d: Deal) => string | string[] | null }[] = [
            { id: "owner", label: "Responsável", fn: (d) => d.ownerName },
            { id: "stage", label: "Etapa", fn: (d) => data.stages.find((s) => s.id === d.stageId)?.name ?? null },
            { id: "pipeline", label: "Pipeline", fn: (d) => data.pipelines.find((p) => p.id === d.pipelineId)?.name ?? null },
            { id: "status", label: "Status", fn: (d) => ({ open: "Em aberto", won: "Ganho", lost: "Perdido", deleted: "Excluído" })[d.status] },
            { id: "month", label: "Mês de criação", fn: (d) => d.addTime.slice(0, 7) },
            ...data.fields.map((f) => ({ id: f.key, label: f.name, fn: (d: Deal) => customValueToKeys(d.custom[f.key] ?? null) })),
          ];
          const D = dims.find((x) => x.id === dim) ?? dims[0];
          const M = METRICS.find((m) => m.id === metric);
          if (!D || !M) return null;
           const groups = new Map<string, Deal[]>();
           for (const deal of deals) {
             const raw = D.fn(deal);
             const keys = raw === null || (Array.isArray(raw) && raw.length === 0) ? ["(sem valor)"] : Array.isArray(raw) ? raw : [raw];
             for (const key of new Set(keys)) { const items = groups.get(key) ?? []; items.push(deal); groups.set(key, items); }
           }
           const rows = [...groups].map(([key, items]) => ({ key, ...semanticMetrics(items) })).sort((a, b) => (b[metric] ?? -Infinity) - (a[metric] ?? -Infinity));
          return (
            <>
              <div className="flex flex-wrap gap-2">
                <Select value={D.id} onValueChange={setDim}>
                  <SelectTrigger className="w-[240px]"><SelectValue /></SelectTrigger>
                  <SelectContent>{dims.map((x) => <SelectItem key={x.id} value={x.id}>{x.label}</SelectItem>)}</SelectContent>
                </Select>
                <Select value={metric} onValueChange={(v) => setMetric(v as MetricId)}>
                  <SelectTrigger className="w-[220px]"><SelectValue /></SelectTrigger>
                  <SelectContent>{METRICS.map((m) => <SelectItem key={m.id} value={m.id}>{m.label}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="border-l-2 border-primary pl-3 text-xs text-muted-foreground">
                <p>{M.rule}</p><p className="mt-1">Denominador: {M.denominator} · Período: criação do negócio.</p>
                {data.fields.find((f) => f.key === D.id)?.type === "set" && <p className="mt-1">Grupos podem se sobrepor: um negócio pode ter mais de uma opção. Não some os grupos.</p>}
              </div>
              <Panel title={`${M.label} por ${D.label.toLowerCase()}`}>
                <HBar data={rows.filter((r) => r[metric] !== null).slice(0, 15)} dataKey={metric} nameKey="key" formatter={M.fmt} height={Math.max(220, Math.min(rows.length, 15) * 30)} />
              </Panel>
              <Panel>
                <SimpleTable rows={rows} cols={[{ label: D.label, cell: (r) => r.key }, { label: M.label, cell: (r) => M.fmt(r[metric]), align: "right" }, { label: "Negócios na amostra", cell: (r) => num(r.total ?? 0), align: "right" }]} />
              </Panel>
              <details className="border-t pt-4">
                <summary className="cursor-pointer text-sm font-medium">Definições e disponibilidade dos indicadores</summary>
                <div className="mt-4 overflow-x-auto"><SimpleTable rows={METRICS} cols={[{ label: "Indicador", cell: (m) => m.label }, { label: "Regra", cell: (m) => m.rule }, { label: "Denominador", cell: (m) => m.denominator }]} /></div>
                <p className="mt-3 text-xs text-muted-foreground">Contatos efetivos, datas de consulta, atividades atrasadas e permanência histórica não estão disponíveis no conjunto atual. Etapa atual não comprova passagem anterior.</p>
              </details>
            </>
          );
        }}
      </DataGate>
    </>
  );
}
