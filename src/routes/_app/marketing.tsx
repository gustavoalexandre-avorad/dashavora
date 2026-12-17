import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { ModuleAnalysis } from "@/components/app/ModuleAnalysis";
import { DataGate } from "@/components/app/DataGate";
import { EmptyState, Ranking, PageHeader, Panel, SimpleTable } from "@/components/app/ui";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { brl, customValueToKeys, groupBy, groupBuckets, num, pct, reachedStage } from "@/lib/metrics";

export const Route = createFileRoute("/_app/marketing")({
  head: () => ({ meta: [{ title: "Marketing e Aquisição — Dash Ávora" }, { name: "description", content: "Leads, agendamentos e vendas por origem." }, { property: "og:title", content: "Marketing e Aquisição — Dash Ávora" }, { property: "og:description", content: "Leads, agendamentos e vendas por origem." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Page,
});

function Page() {
  const [override, setOverride] = useState<string | null>(null);
  return (
    <DataGate>
      {({ data, deals, conn, filters }) => {
        const key = override ?? conn?.source_field_key ?? data.fields.find((f) => ["origin", "channel"].includes(f.key))?.key ?? null;
        const field = data.fields.find((f) => f.key === key);
        const picker = (
          <Select value={key ?? ""} onValueChange={setOverride}>
            <SelectTrigger aria-label="Campo de captação" className="h-8 w-[220px] text-xs"><SelectValue placeholder="Campo de captação" /></SelectTrigger>
            <SelectContent>{data.fields.map((f) => <SelectItem key={f.key} value={f.key}>{f.name}</SelectItem>)}</SelectContent>
          </Select>
        );
        if (!field) {
          return (
            <>
              <PageHeader title="Marketing e Aquisição" actions={picker} />
              <EmptyState title="Qual campo indica a origem do lead?" text="Escolha o campo do Pipedrive que guarda a origem ou canal. Você pode salvar a escolha em Conexões." action={<Button asChild variant="outline"><Link to="/conexoes">Mapear campos</Link></Button>} />
            </>
          );
        }
        const buckets = groupBuckets(deals, (d) => customValueToKeys(d.custom[field.key] ?? null));
        const rows = groupBy(deals, (d) => customValueToKeys(d.custom[field.key] ?? null), filters).map((r) => {
          const sub = buckets.get(r.key) ?? [];
          return {
            ...r,
            scheduled: conn?.scheduled_stage_id ? reachedStage(sub, data.stages, conn.scheduled_stage_id) : null,
            attended: conn?.attended_stage_id ? reachedStage(sub, data.stages, conn.attended_stage_id) : null,
          };
        });
        return (
          <>
            <PageHeader title="Marketing e Aquisição" description={`Negócios criados no período, agrupados por ${field.name}.`} actions={picker} />
            {rows.length > 0 && <div className="grid gap-4 lg:grid-cols-2">
              <Panel title="De onde vieram os novos negócios?"><Ranking color="#3b82f6" items={rows.slice(0, 10).map(row => ({ name: row.key, value: row.total }))} /></Panel>
              <Panel title="Quanto esses negócios geraram em vendas?"><Ranking color="#0e9d8b" items={[...rows].sort((a, b) => b.wonValue - a.wonValue).slice(0, 10).map(row => ({ name: row.key, value: row.wonValue, display: brl(row.wonValue) }))} /></Panel>
            </div>}
            <Panel title="Desempenho por captação">
              {field.type === "set" && <p className="mb-3 text-xs text-muted-foreground">Um negócio pode aparecer em mais de uma captação.</p>}
              <SimpleTable rows={rows} cols={[
                { label: "Origem", cell: (r) => r.key },
                { label: "Leads", cell: (r) => num(r.total), align: "right" },
                { label: "Na etapa agendada", cell: (r) => (r.scheduled === null ? "—" : num(r.scheduled)), align: "right" },
                { label: "Na etapa comparecida", cell: (r) => (r.attended === null ? "—" : num(r.attended)), align: "right" },
                { label: "Vendas", cell: (r) => num(r.won), align: "right" },
                { label: "Conversão", cell: (r) => pct(r.total ? r.won / r.total : 0), align: "right" },
                { label: "Valor vendido", cell: (r) => brl(r.wonValue), align: "right" },
                { label: "Ticket médio", cell: (r) => brl(r.avgTicket), align: "right" },
              ]} />
            </Panel>
            <ModuleAnalysis key={field.key} presets={[{label:"Conversão por origem",config:{dimension:field.key,column:"none",metric:"conversion",view:"bar"}},{label:"Origem × responsável",config:{dimension:field.key,column:"owner",metric:"wonValue",view:"matrix"}},{label:"Perdas por origem",config:{dimension:field.key,column:"lossReason",metric:"lost",view:"matrix"}},{label:"Tempo até venda",config:{dimension:field.key,column:"none",metric:"meanSalesDays",view:"bar"}}]} />
          </>
        );
      }}
    </DataGate>
  );
}
