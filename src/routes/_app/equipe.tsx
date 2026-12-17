import { createFileRoute } from "@tanstack/react-router";
import { ModuleAnalysis } from "@/components/app/ModuleAnalysis";
import { DataGate } from "@/components/app/DataGate";
import { Ranking, PageHeader, Panel, SimpleTable } from "@/components/app/ui";
import { brl, groupBy, groupBuckets, num, pct } from "@/lib/metrics";

export const Route = createFileRoute("/_app/equipe")({
  head: () => ({ meta: [{ title: "Equipe e Produtividade — Dash Ávora" }, { name: "description", content: "Atividades, distribuição de leads e produtividade por responsável." }, { property: "og:title", content: "Equipe e Produtividade — Dash Ávora" }, { property: "og:description", content: "Atividades, distribuição de leads e produtividade por responsável." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Page,
});

function Page() {
  return (
    <>
      <PageHeader title="Equipe e Produtividade" description="Quantos negócios cada pessoa recebeu? e atividades concluídas por responsável." />
      <DataGate>
        {({ deals, filters }) => {
          const buckets = groupBuckets(deals, (d) => d.ownerName);
          const rows = groupBy(deals, (d) => d.ownerName, filters).map((r) => {
            const sub = buckets.get(r.key) ?? [];
            const acts = sub.reduce((s, d) => s + d.activitiesCount, 0);
            return { ...r, acts, actsPerDeal: sub.length ? acts / sub.length : 0 };
          });
          return (
            <>
              <div className="grid gap-4 lg:grid-cols-2">
                <Panel title="Distribuição de leads"><Ranking color="#3b82f6" items={rows.map(row => ({ name: row.key, value: row.total }))} /></Panel>
                <Panel title="Quantas tarefas cada pessoa concluiu?"><Ranking color="#6366f1" items={[...rows].sort((a, b) => b.acts - a.acts).map(row => ({ name: row.key, value: row.acts }))} /></Panel>
              </div>
              <Panel title="Produtividade comercial">
                <SimpleTable rows={rows} cols={[
                  { label: "Responsável", cell: (r) => r.key },
                  { label: "Leads", cell: (r) => num(r.total), align: "right" },
                  { label: "Atividades", cell: (r) => num(r.acts), align: "right" },
                  { label: "Ativ./negócio", cell: (r) => r.actsPerDeal.toFixed(1), align: "right" },
                  { label: "Fechamento", cell: (r) => pct(r.closeRate), align: "right" },
                  { label: "Vendido", cell: (r) => brl(r.wonValue), align: "right" },
                ]} />
              </Panel>
              <ModuleAnalysis presets={[{label:"Conversão individual",config:{dimension:"owner",column:"none",metric:"conversion",view:"bar"}},{label:"Pipeline × responsável",config:{dimension:"pipeline",column:"owner",metric:"wonValue",view:"matrix"}},{label:"Tempo de fechamento",config:{dimension:"owner",column:"none",metric:"medianSalesDays",view:"bar"}},{label:"Atividades vinculadas",config:{dimension:"owner",column:"none",metric:"activitiesPerDeal",view:"bar"}}]} />
            </>
          );
        }}
      </DataGate>
    </>
  );
}
