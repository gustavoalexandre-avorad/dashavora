import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { DataGate } from "@/components/app/DataGate";
import { HistoricalFunnel } from "@/components/app/HistoricalFunnel";
import { PageHeader, Panel, Ranking } from "@/components/app/ui";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { applyFilters, customValueToKeys, groupBuckets, num, type Deal, type Filters } from "@/lib/metrics";
import { dealsForBasis, findFunnelStages, type FunnelStages } from "@/lib/crc-funnel";

const meta = { title: "Funil das CRCs — Dash Ávora", description: "Funil geral e desempenho individual das CRCs por etapa." };
export const Route = createFileRoute("/_app/funil-crc")({
  head: () => ({ meta: [{ title: meta.title }, { name: "description", content: meta.description }, { property: "og:title", content: meta.title }, { property: "og:description", content: meta.description }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Page,
});

function Page() {
  const [context, setContext] = useState("none");
  return (
    <>
      <PageHeader title="Funil das CRCs" description="Compare negócios criados no período com entradas registradas nas etapas atuais. Use o filtro Responsável para ver uma CRC." />
      <DataGate>
        {({ data, filters, conn }) => {
          const pipelineId = filters.pipelineId;
          if (!pipelineId) return <Panel><p className="text-sm text-muted-foreground">Selecione um pipeline nos filtros.</p></Panel>;
          const detected = findFunnelStages(data.stages, pipelineId);
          const st = {
            ...detected,
            scheduled: data.stages.find((stage) => stage.pipelineId === pipelineId && stage.id === conn?.scheduled_stage_id) ?? detected.scheduled,
            attended: data.stages.find((stage) => stage.pipelineId === pipelineId && stage.id === conn?.attended_stage_id) ?? detected.attended,
          };
          const missing = [!st.entry && "Entrada", !st.scheduled && "Agendado", !st.attended && "Negociação/Compareceu"].filter(Boolean);
          const base = applyFilters(data.deals, { ...filters, from: undefined, to: undefined });
          const field = data.fields.find((f) => f.key === context);
          const source = data.fields.find((f) => f.key === conn?.source_field_key)
            ?? data.fields.find((f) => f.key === "origin" || f.key === "channel");
          const groups = field ? groupBuckets(base, (deal) => customValueToKeys(deal.custom[field.key] ?? null)) : new Map<string, Deal[]>();
          return (
            <div className="space-y-6">
              {missing.length > 0 && <p className="rounded-md border bg-accent px-3 py-2 text-xs">Etapas não encontradas neste pipeline: {missing.join(", ")}.</p>}
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <span className="text-muted-foreground">Contexto dos leads</span>
                <Select value={context} onValueChange={setContext}>
                  <SelectTrigger aria-label="Contexto dos leads" className="w-64 max-w-full"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="none">Sem separação</SelectItem>{data.fields.map((f) => <SelectItem key={f.key} value={f.key}>{f.name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <FunnelBlock title="Funil geral" deals={base} st={st} filters={filters} />
              <HistoricalFunnel key={conn?.id} connectionId={conn?.id} connected={Boolean(conn?.webhook_id)}
                leads={applyFilters(data.deals, { ...filters, stageId: undefined, status: undefined })} from={filters.from}
                scheduledId={st.scheduled?.id} attendedId={st.attended?.id} source={source} />
              {groups.size > 8 && <p className="text-xs text-muted-foreground">Mostrando os oito grupos com mais negócios no recorte.</p>}
              {field && [...groups].sort((a, b) => b[1].length - a[1].length).slice(0, 8).map(([group, deals]) =>
                <FunnelBlock key={group} title={`${field.name}: ${group}`} deals={deals} st={st} filters={filters} />,
              )}
            </div>
          );
        }}
      </DataGate>
    </>
  );
}

function FunnelBlock({ title, deals, st, filters }: { title: string; deals: Deal[]; st: FunnelStages; filters: Filters }) {
  const created = dealsForBasis(deals, "created", filters.from, filters.to);
  const changed = dealsForBasis(deals, "stageChange", filters.from, filters.to);
  const stages = [...new Map([st.entry, st.scheduled, st.attended].flatMap((stage) => stage ? [[stage.id, stage] as const] : [])).values()];
  return (
    <Panel title={title}>
      <p className="mb-4 text-sm text-muted-foreground">Só aparecem negócios que ainda estão na etapa. Um negócio pode entrar nas duas colunas. Não some os números.</p>
      {stages.length ? <div className="grid gap-6 sm:grid-cols-2">
        {[created, changed].map((list, i) => <div key={i}>
          <h3 className="mb-3 text-sm font-semibold">{i ? "Entraram na etapa no período" : "Foram criados no período"}</h3>
          <Ranking color={i ? "var(--report-scheduled)" : "var(--report-volume)"} items={stages.map(stage => ({
            name: stage.name, value: list.filter(deal => deal.stageId === stage.id).length,
          }))} />
        </div>)}
      </div> : <p>Nenhuma etapa identificada para este pipeline.</p>}
    </Panel>
  );
}
