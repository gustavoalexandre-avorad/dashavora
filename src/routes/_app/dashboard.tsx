import { Trophy, Hospital, CalendarDays, LayoutDashboard } from "lucide-react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Area, AreaChart, Legend, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { SavedDashboard } from "@/components/app/SavedDashboard";
import { DataGate } from "@/components/app/DataGate";
import { KpiCard, PageHeader, Panel } from "@/components/app/ui";
import { brl, byMonth, computeKpis, funnel, num, pct, reachedStage } from "@/lib/metrics";
import { useMemo, useState } from "react";
import { useDataset } from "@/components/app/data";
import { DeferredSection } from "@/components/app/DeferredSection";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DashboardPeriodReport } from "@/components/app/DashboardPeriodReport";
import { FiltersBar } from "@/components/app/FiltersBar";
import { ClinicManagement } from "@/components/app/ClinicManagement";
import { TouchpointOverview } from "@/components/app/TouchpointReport";
import { MonthlyGoalOverview } from "@/components/app/MonthlyGoal";
import { ClinicPriorities, OpenNegotiations } from "@/components/app/ClinicActionReports";
import { DataQualityReport, EvaluationToSaleReport, TreatmentSalesReport, WeeklyExecutiveSummary } from "@/components/app/ClinicInsights";

export const Route = createFileRoute("/_app/dashboard")({
  head: () => ({ meta: [{ title: "Visão Geral — Dash Ávora" }, { name: "description", content: "Indicadores executivos da clínica." }, { property: "og:title", content: "Visão Geral — Dash Ávora" }, { property: "og:description", content: "Indicadores executivos da clínica." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Dashboard,
});

function Dashboard() {
  const [view, setView] = useState<"overview" | "management" | "won" | "stage">("overview");
  return (
    <>
      <PageHeader title="Painel comercial" />
      <DataGate>{(ds) => (
        <Tabs value={view} onValueChange={(value) => {
          if (value === "management" || value === "won" || value === "stage" || value === "overview") setView(value);
        }} className="gap-4">
          <TabsList aria-label="Relatórios do painel comercial" className="grid h-auto w-full grid-cols-2 gap-1 sm:flex sm:w-fit sm:flex-wrap [&>button]:min-h-10 [&>button]:whitespace-normal">
            <TabsTrigger value="overview"><LayoutDashboard aria-hidden className="size-3.5" /> Visão geral</TabsTrigger>
            <TabsTrigger value="management"><Hospital aria-hidden className="size-3.5" /> Gestão da clínica</TabsTrigger>
            <TabsTrigger value="won"><Trophy aria-hidden className="size-3.5" /> Ganhos</TabsTrigger>
            <TabsTrigger value="stage"><CalendarDays aria-hidden className="size-3.5" /> Entrada na etapa</TabsTrigger>
          </TabsList>
          <FiltersBar
            data={ds.data}
            fetchedAt={ds.data.fetchedAt}
            onRefresh={ds.refresh}
            refreshing={ds.refreshing}
            dashboard={view}
            savedFilters={ds.savedFilters.data ?? []}
            filtersLoading={ds.savedFilters.isLoading}
            filtersError={ds.savedFilters.error?.message}
          />
          <TabsContent value="overview" className="space-y-4"><DashboardContent /></TabsContent>
          <TabsContent value="management" className="space-y-4"><ClinicManagement key={ds.conn?.id} onWins={() => setView("won")} onStages={() => setView("stage")} /><DeferredSection><OpenNegotiations /></DeferredSection><DeferredSection><DataQualityReport /></DeferredSection></TabsContent>
          <TabsContent value="won" className="space-y-4"><DashboardPeriodReport key={ds.conn?.id} mode="won" /><DeferredSection><TreatmentSalesReport /></DeferredSection><DeferredSection><EvaluationToSaleReport /></DeferredSection></TabsContent>
          <TabsContent value="stage" forceMount className="data-[state=inactive]:hidden"><DashboardPeriodReport key={ds.conn?.id} mode="stage" active={view === "stage"} /></TabsContent>
        </Tabs>
      )}</DataGate>
    </>
  );
}
function DashboardContent() {
  const { data, deals, prevDeals, prevFilters, conn, filters } = useDataset();
  const k = useMemo(() => computeKpis(deals, filters), [deals, filters]);
  const p = useMemo(() => computeKpis(prevDeals, prevFilters), [prevDeals, prevFilters]);
  const fn = useMemo(() => data && filters.pipelineId ? funnel(deals, data.stages, filters.pipelineId) : [], [deals, data?.stages, filters.pipelineId]);
  const months = useMemo(() => byMonth(deals, filters), [deals, filters]);
  const max = Math.max(1, ...fn.map((stage) => stage.reached));
  if (!data) return null;
          const sch = conn?.scheduled_stage_id;
          const att = conn?.attended_stage_id;
          const schC = sch ? reachedStage(deals, data.stages, sch) : null;
          const schP = sch ? reachedStage(prevDeals, data.stages, sch) : 0;
          const attC = att ? reachedStage(deals, data.stages, att) : null;
          const attP = att ? reachedStage(prevDeals, data.stages, att) : 0;
          return (
            <>
              <h2 className="text-lg font-semibold">Negócios e etapas atuais</h2>
              <div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-4">
                <KpiCard label="Total de leads" value={num(k.total)} current={k.total} previous={p.total} to="/marketing" />
                <KpiCard label="Na etapa de agendamento" value={schC === null ? "—" : num(schC)} current={schC ?? undefined} previous={schP} hint={schC === null ? "mapear etapa em Conexões" : undefined} to={schC === null ? "/conexoes" : "/comercial"} />
                <KpiCard label="Na etapa de comparecimento" value={attC === null ? "—" : num(attC)} current={attC ?? undefined} previous={attP} hint={attC === null ? "mapear etapa em Conexões" : undefined} to={attC === null ? "/conexoes" : "/comercial"} />
                <KpiCard label="Negócios ganhos" value={num(k.won)} current={k.won} previous={p.won} to="/comercial" />
              </div>
              <h2 className="pt-2 text-lg font-semibold">Resultado das vendas</h2>
              <div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-4">
                <KpiCard label="Valor vendido" value={brl(k.wonValue)} current={k.wonValue} previous={p.wonValue} to="/financeiro" />
                <KpiCard label="Ticket médio" value={brl(k.avgTicket)} current={k.avgTicket} previous={p.avgTicket} to="/financeiro" />
                <KpiCard label="Conversão geral" value={pct(k.conversion)} current={k.conversion} previous={p.conversion} to="/comercial" />
                <KpiCard label="Taxa de fechamento" value={pct(k.closeRate)} current={k.closeRate} previous={p.closeRate} to="/equipe" />
              </div>
              <MonthlyGoalOverview />
              <WeeklyExecutiveSummary />
              <DeferredSection><ClinicPriorities /></DeferredSection>
              <DeferredSection><TouchpointOverview /></DeferredSection>
              <DeferredSection><div className="grid gap-4 lg:grid-cols-5">
                <Panel title="Dos negócios criados em cada mês, quantos foram ganhos?" className="lg:col-span-3">
                  <ResponsiveContainer className="report-chart" width="100%" height={260} minWidth={0} debounce={80}>
                    <AreaChart data={months}>
                      <Legend />
                      <CartesianGrid vertical={false} stroke="var(--border)" />
                      <XAxis dataKey="month" tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} axisLine={false} tickLine={false} width={32} />
                      <Tooltip contentStyle={{ borderRadius: 8, border: "1px solid var(--border)", fontSize: 12 }} />
                      <Area type="monotone" dataKey="leads" name="Leads" stroke="var(--report-volume)" fill="var(--report-volume)" fillOpacity={0.15} />
                      <Area type="monotone" dataKey="won" name="Ganhos" stroke="var(--report-sales)" fill="var(--report-sales)" fillOpacity={0.25} />
                    </AreaChart>
                  </ResponsiveContainer>
                </Panel>
                <Panel title="Onde estão os negócios hoje?" className="lg:col-span-2" action={<Link to="/comercial" className="text-xs text-muted-foreground hover:text-foreground">Detalhes →</Link>}>
                  <div className="space-y-2.5">
                    {fn.length === 0 && <p className="text-sm text-muted-foreground">Selecione um pipeline.</p>}
                    {fn.map((r) => {
                      return (
                        <div key={r.stageId}>
                          <div className="flex justify-between text-xs"><span>{r.name}</span><span className="tabular text-muted-foreground">{num(r.reached)}{r.conversionFromPrev !== null && ` · ${pct(r.conversionFromPrev)}`}</span></div>
                          <div className="mt-1 h-1.5 rounded-full bg-muted"><div className="h-full rounded-full bg-[var(--report-volume)]" style={{ width: `${(r.reached / max) * 100}%` }} /></div>
                        </div>
                      );
                    })}
                  </div>
                </Panel>
              </div></DeferredSection>
              <DeferredSection><SavedDashboard /></DeferredSection>
            </>
          );
}
