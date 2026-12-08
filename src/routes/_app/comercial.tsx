import { createFileRoute } from "@tanstack/react-router";
import { ModuleAnalysis } from "@/components/app/ModuleAnalysis";
import { DataGate } from "@/components/app/DataGate";
import { dealUrl } from "@/components/app/data";
import { ExtLink, HBar, PageHeader, Panel, SimpleTable } from "@/components/app/ui";
import { brl, funnel, groupBy, num, pct } from "@/lib/metrics";
import { StrategicReports } from "@/components/app/StrategicReports";

export const Route = createFileRoute("/_app/comercial")({
  head: () => ({ meta: [{ title: "Relatórios Comerciais — Dash Ávora" }, { name: "description", content: "Conversão por etapa, por responsável e motivos de perda." }, { property: "og:title", content: "Relatórios Comerciais — Dash Ávora" }, { property: "og:description", content: "Conversão por etapa, por responsável e motivos de perda." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Page,
});

function Page() {
  return (
    <>
      <PageHeader title="Relatórios Comerciais" description="Conversão, fechamento e motivos de perda." />
      <DataGate>
        {({ data, deals, filters }) => {
          const pipelineId = filters.pipelineId;
          const pipelines = data.pipelines.filter((pipeline) => !pipelineId || pipeline.id === pipelineId);
          const fn = pipelines.flatMap((pipeline) =>
            funnel(deals, data.stages, pipeline.id).map((stage) => ({ ...stage, pipeline: pipeline.name })),
          );
          const ownerNames = new Map(deals.map((deal) => [String(deal.ownerId), deal.ownerName]));
          const owners = groupBy(deals, (d) => String(d.ownerId), filters);
          const lost = groupBy(deals.filter((d) => d.status === "lost"), (d) => d.lostReason);
          const noAct = deals.filter((d) => d.status === "open" && d.activitiesCount === 0);
          return (
            <>
              <div className="grid gap-4 lg:grid-cols-2">
                <Panel title="Distribuição atual por etapa">
                  <p className="mb-3 text-xs text-muted-foreground">Etapa atual não comprova passagem por etapas anteriores. Conversões históricas exigem registros de transição.</p>
                  <SimpleTable rows={fn} cols={[
                    ...(!pipelineId ? [{ label: "Pipeline", cell: (r: (typeof fn)[number]) => r.pipeline }] : []),
                    { label: "Etapa", cell: (r) => r.name },
                    { label: "Nesta etapa", cell: (r) => num(r.reached), align: "right" },
                  ]} />
                </Panel>
                <Panel title="Motivos de perda">
                  {lost.length ? <HBar data={lost.slice(0, 8)} dataKey="total" nameKey="key" />
                    : <p className="py-6 text-center text-sm text-muted-foreground">Nenhum negócio perdido no recorte.</p>}
                </Panel>
              </div>
              <Panel title="Conversão por responsável">
                <SimpleTable rows={owners} cols={[
                  { label: "Responsável", cell: (r) => ownerNames.get(r.key) || "Sem responsável" },
                  { label: "Negócios", cell: (r) => num(r.total), align: "right" },
                  { label: "Ganhos", cell: (r) => num(r.won), align: "right" },
                  { label: "Perdidos", cell: (r) => num(r.lost), align: "right" },
                  { label: "Taxa de fechamento", cell: (r) => pct(r.closeRate), align: "right" },
                  { label: "Valor vendido", cell: (r) => brl(r.wonValue), align: "right" },
                ]} />
              </Panel>
              <Panel title={`Negócios abertos sem atividades concluídas (${noAct.length})`}>
                <SimpleTable rows={noAct.slice(0, 50)} cols={[
                  { label: "Negócio", cell: (d) => <ExtLink href={dealUrl(data.companyDomain, d.id)}>{d.title}</ExtLink> },
                  { label: "Responsável", cell: (d) => d.ownerName },
                  { label: "Etapa", cell: (d) => data.stages.find((s) => s.id === d.stageId)?.name ?? "—" },
                  { label: "Criado em", cell: (d) => new Date(d.addTime).toLocaleDateString("pt-BR"), align: "right" },
                ]} empty="Nenhum negócio aberto sem atividades concluídas neste recorte." />
              </Panel>
              <StrategicReports deals={deals} filters={filters} fetchedAt={data.fetchedAt} />
              <ModuleAnalysis presets={[{label:"Etapa × status",config:{dimension:"stage",column:"status",metric:"total",view:"matrix"}},{label:"Conversão por pipeline",config:{dimension:"pipeline",column:"none",metric:"conversion",view:"bar"}},{label:"Tempo até venda",config:{dimension:"owner",column:"none",metric:"meanSalesDays",view:"bar"}},{label:"Perdas por etapa",config:{dimension:"stage",column:"none",metric:"lost",view:"bar"}}]} />
            </>
          );
        }}
      </DataGate>
    </>
  );
}
