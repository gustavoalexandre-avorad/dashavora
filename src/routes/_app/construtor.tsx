import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { DataGate } from "@/components/app/DataGate";
import { HBar, PageHeader, Panel, SimpleTable } from "@/components/app/ui";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { brl, customValueToKeys, groupBy, num, pct, type Deal, type GroupRow } from "@/lib/metrics";

export const Route = createFileRoute("/_app/construtor")({
  head: () => ({ meta: [{ title: "Construtor de Relatórios — Clinilytics" }, { name: "description", content: "Monte relatórios cruzando qualquer campo do Pipedrive com métricas comerciais." }, { property: "og:title", content: "Construtor de Relatórios — Clinilytics" }, { property: "og:description", content: "Monte relatórios cruzando qualquer campo do Pipedrive com métricas comerciais." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Page,
});

const METRICS: { id: keyof GroupRow; label: string; fmt: (n: number) => string }[] = [
  { id: "total", label: "Quantidade de negócios", fmt: num },
  { id: "won", label: "Negócios ganhos", fmt: num },
  { id: "wonValue", label: "Valor vendido", fmt: brl },
  { id: "avgTicket", label: "Ticket médio", fmt: brl },
  { id: "closeRate", label: "Taxa de fechamento", fmt: pct },
];

function Page() {
  const [dim, setDim] = useState("owner");
  const [metric, setMetric] = useState<keyof GroupRow>("total");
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
          const rows = groupBy(deals, D.fn).sort((a, b) => (b[metric] as number) - (a[metric] as number));
          return (
            <>
              <div className="flex flex-wrap gap-2">
                <Select value={D.id} onValueChange={setDim}>
                  <SelectTrigger className="w-[240px]"><SelectValue /></SelectTrigger>
                  <SelectContent>{dims.map((x) => <SelectItem key={x.id} value={x.id}>{x.label}</SelectItem>)}</SelectContent>
                </Select>
                <Select value={metric} onValueChange={(v) => setMetric(v as keyof GroupRow)}>
                  <SelectTrigger className="w-[220px]"><SelectValue /></SelectTrigger>
                  <SelectContent>{METRICS.map((m) => <SelectItem key={m.id} value={m.id}>{m.label}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <Panel title={`${M.label} por ${D.label.toLowerCase()}`}>
                <HBar data={rows.slice(0, 15)} dataKey={metric} nameKey="key" formatter={M.fmt} height={Math.max(220, Math.min(rows.length, 15) * 30)} />
              </Panel>
              <Panel>
                <SimpleTable rows={rows} cols={[{ label: D.label, cell: (r) => r.key }, ...METRICS.map((m) => ({ label: m.label, cell: (r: GroupRow) => m.fmt(r[m.id] as number), align: "right" as const }))]} />
              </Panel>
            </>
          );
        }}
      </DataGate>
    </>
  );
}
