import { createFileRoute } from "@tanstack/react-router";
import { DataGate } from "@/components/app/DataGate";
import { dealUrl } from "@/components/app/data";
import { ExtLink, HBar, PageHeader, Panel, SimpleTable } from "@/components/app/ui";
import { brl, funnel, groupBy, num, pct } from "@/lib/metrics";

export const Route = createFileRoute("/_app/comercial")({
  head: () => ({ meta: [{ title: "Relatórios Comerciais — Clinilytics" }, { name: "description", content: "Conversão por etapa, por responsável e motivos de perda." }, { property: "og:title", content: "Relatórios Comerciais — Clinilytics" }, { property: "og:description", content: "Conversão por etapa, por responsável e motivos de perda." }] }),
  component: Page,
});

function Page() {
  return (
    <>
      <PageHeader title="Relatórios Comerciais" description="Conversão, fechamento e motivos de perda." />
      <DataGate>
        {({ data, deals, filters }) => {
          const pipelineId = filters.pipelineId ?? data.pipelines[0]?.id;
          const fn = pipelineId ? funnel(deals, data.stages, pipelineId) : [];
          const owners = groupBy(deals, (d) => d.ownerName);
          const lost = groupBy(deals.filter((d) => d.status === "lost"), (d) => d.lostReason);
          const noAct = deals.filter((d) => d.status === "open" && d.activitiesCount === 0);
          return (
            <>
              <div className="grid gap-4 lg:grid-cols-2">
                <Panel title="Conversão por etapa">
                  <SimpleTable rows={fn} cols={[
                    { label: "Etapa", cell: (r) => r.name },
                    { label: "Alcançaram", cell: (r) => num(r.reached), align: "right" },
                    { label: "Conv. da anterior", cell: (r) => (r.conversionFromPrev === null ? "—" : pct(r.conversionFromPrev)), align: "right" },
                  ]} />
                </Panel>
                <Panel title="Motivos de perda">
                  <HBar data={lost.slice(0, 8)} dataKey="total" nameKey="key" />
                </Panel>
              </div>
              <Panel title="Conversão por responsável">
                <SimpleTable rows={owners} cols={[
                  { label: "Responsável", cell: (r) => r.key },
                  { label: "Negócios", cell: (r) => num(r.total), align: "right" },
                  { label: "Ganhos", cell: (r) => num(r.won), align: "right" },
                  { label: "Perdidos", cell: (r) => num(r.lost), align: "right" },
                  { label: "Taxa de fechamento", cell: (r) => pct(r.closeRate), align: "right" },
                  { label: "Valor vendido", cell: (r) => brl(r.wonValue), align: "right" },
                ]} />
              </Panel>
              <Panel title={`Negócios abertos sem atividades (${noAct.length})`}>
                <SimpleTable rows={noAct.slice(0, 50)} cols={[
                  { label: "Negócio", cell: (d) => <ExtLink href={dealUrl(data.companyDomain, d.id)}>{d.title}</ExtLink> },
                  { label: "Responsável", cell: (d) => d.ownerName },
                  { label: "Etapa", cell: (d) => data.stages.find((s) => s.id === d.stageId)?.name ?? "—" },
                  { label: "Criado em", cell: (d) => new Date(d.addTime).toLocaleDateString("pt-BR"), align: "right" },
                ]} empty="Todos os negócios abertos têm atividades." />
              </Panel>
            </>
          );
        }}
      </DataGate>
    </>
  );
}
