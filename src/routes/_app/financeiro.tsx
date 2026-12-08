import { createFileRoute } from "@tanstack/react-router";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ModuleAnalysis } from "@/components/app/ModuleAnalysis";
import { DataGate } from "@/components/app/DataGate";
import { HBar, KpiCard, PageHeader, Panel } from "@/components/app/ui";
import { brl, byMonth, computeKpis, groupBy, num } from "@/lib/metrics";
import { matchesWonPeriod } from "@/lib/semantic-metrics";

export const Route = createFileRoute("/_app/financeiro")({
  head: () => ({ meta: [{ title: "Análises Financeiras — Dash Ávora" }, { name: "description", content: "Valor vendido, ticket médio e evolução temporal." }, { property: "og:title", content: "Análises Financeiras — Dash Ávora" }, { property: "og:description", content: "Valor vendido, ticket médio e evolução temporal." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Page,
});

function Page() {
  return (
    <>
      <PageHeader title="Análises Financeiras" description="Valor ganho atual dos negócios criados no período; não representa faturamento pela data da venda." />
      <DataGate>
        {({ data, deals, prevDeals, prevFilters, filters }) => {
          const k = computeKpis(deals, filters); const p = computeKpis(prevDeals, prevFilters);
          const won = deals.filter((d) => matchesWonPeriod(d, filters));
          const pipeName = (id: number) => data.pipelines.find((x) => x.id === id)?.name ?? String(id);
          return (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <KpiCard label="Valor vendido" value={brl(k.wonValue)} current={k.wonValue} previous={p.wonValue} />
                <KpiCard label="Ticket médio" value={brl(k.avgTicket)} current={k.avgTicket} previous={p.avgTicket} />
                <KpiCard label="Negócios ganhos" value={num(k.won)} current={k.won} previous={p.won} />
              </div>
              <Panel title="Evolução do valor vendido">
                <ResponsiveContainer width="100%" height={260}>
                  <BarChart data={byMonth(deals, filters)}>
                    <CartesianGrid vertical={false} stroke="var(--border)" />
                    <XAxis dataKey="month" tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} axisLine={false} tickLine={false} />
                    <YAxis tickFormatter={brl} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} axisLine={false} tickLine={false} width={80} />
                    <Tooltip formatter={(v: number) => brl(v)} contentStyle={{ borderRadius: 8, border: "1px solid var(--border)", fontSize: 12 }} />
                    <Bar dataKey="wonValue" name="Valor" fill="var(--chart-1)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </Panel>
              <div className="grid gap-4 lg:grid-cols-2">
                <Panel title="Valor vendido por vendedor"><HBar data={groupBy(won, (d) => d.ownerName).sort((a, b) => b.wonValue - a.wonValue)} dataKey="wonValue" nameKey="key" formatter={brl} /></Panel>
                <Panel title="Valor vendido por pipeline"><HBar data={groupBy(won, (d) => pipeName(d.pipelineId))} dataKey="wonValue" nameKey="key" formatter={brl} /></Panel>
              </div>
              <ModuleAnalysis presets={[{label:"Valor potencial",config:{dimension:"pipeline",column:"none",metric:"openValue",view:"bar"}},{label:"Valor perdido",config:{dimension:"pipeline",column:"none",metric:"lostValue",view:"bar"}},{label:"Ticket por responsável",config:{dimension:"owner",column:"none",metric:"avgTicket",view:"bar"}},{label:"Valor ganho por mês",config:{dimension:"month",column:"none",metric:"wonValue",view:"line"}}]} />
            </>
          );
        }}
      </DataGate>
    </>
  );
}
