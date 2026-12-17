import { useMemo, useState } from "react";
import { Line, LineChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, Legend } from "recharts";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { cohorts, monthlySeries, regression, conversionAverages, cohortWindowDeals } from "@/lib/analytics";
import { Button } from "@/components/ui/button";
import { DealDetails } from "./ReportExplorer";
import { brl, groupBy, num, pct, type Deal, type Filters } from "@/lib/metrics";
import { KpiCard, Panel, SimpleTable } from "./ui";
import { localDay } from "@/lib/filter-state";

export function StrategicReports({ deals, filters, fetchedAt }: { deals: Deal[]; filters: Filters; fetchedAt: string }) {
  const [grouping, setGrouping] = useState<"week" | "month" | "quarter">("month");
  const [selected, setSelected] = useState<{ title: string; deals: Deal[] } | null>(null);
  const [minimum, setMinimum] = useState(4);
  const [metric, setMetric] = useState<"leads" | "won" | "wonValue" | "conversion">("leads");
  const now = useMemo(() => new Date(fetchedAt), [fetchedAt]);
  const rows = useMemo(() => cohorts(deals, now, grouping, filters), [deals, now, grouping, filters]);
  const months = useMemo(() => monthlySeries(deals, filters.from, filters.to, filters), [deals, filters]);
  const complete = useMemo(() => months.filter((r) => {
    const start = `${r.month}-01`;
    const end = new Date(`${start}T00:00:00Z`); end.setUTCMonth(end.getUTCMonth() + 1); end.setUTCDate(0);
    const last = end.toISOString().slice(0, 10);
    return start >= (filters.from ?? "") && last <= (filters.to ?? "") && last < localDay(now);
  }), [months, filters.from, filters.to, now]);
  const points = complete.flatMap((r, x) => { const y = r[metric]; return y === null ? [] : [{ x, y }]; });
  const fit = regression(points, minimum);
  const chart = complete.map((r, x) => ({ ...r, observed: r[metric], estimated: fit ? fit.intercept + fit.slope * x : null }));
  const averages = useMemo(() => conversionAverages(groupBy(deals, (d) => d.ownerName, filters)), [deals, filters]);
  const format = metric === "wonValue" ? brl : metric === "conversion" ? pct : num;
  return <div className="space-y-6">
    <div className="grid gap-3 sm:grid-cols-2">
      <KpiCard label="Qual parte dos negócios virou venda?" value={averages.aggregated === null ? "—" : pct(averages.aggregated)} />
      <KpiCard label="Qual é a média das taxas de venda da equipe?" value={averages.simple === null ? "—" : pct(averages.simple)} />
    </div>
    <Panel title="Quanto tempo leva para fechar uma venda?" action={<Select value={grouping} onValueChange={(v) => setGrouping(v as typeof grouping)}><SelectTrigger aria-label="Agrupar safras" className="h-8 w-32"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="week">Semana</SelectItem><SelectItem value="month">Mês</SelectItem><SelectItem value="quarter">Trimestre</SelectItem></SelectContent></Select>}>
      <p className="mb-4 text-xs text-muted-foreground">Cada linha reúne negócios criados no mesmo período. As colunas mostram a parcela vendida até cada prazo. Clique na porcentagem para ver as vendas. “Em observação” significa que o prazo ainda não terminou.</p>
      <SimpleTable rows={rows} cols={[
        { label: "Criados em", cell: (r) => r.key }, { label: "Negócios", cell: (r) => num(r.total), align: "right" },
        ...[7, 15, 30, 60, 90].map((days) => ({ label: `Até ${days} dias`, cell: (r: typeof rows[number]) => { const w = r.windows.find((x) => x.days === days); return w?.rate === null || w?.rate === undefined ? <span className="text-muted-foreground">Em observação</span> : <Button variant="ghost" size="sm" className={w.rate >= 0.25 ? "bg-primary/20 tabular" : w.rate > 0 ? "bg-accent tabular" : "bg-muted tabular"} title={`${w.won} ganhos / ${w.eligible} negócios elegíveis`} onClick={() => setSelected({ title: `${r.key} · ganhos até ${days} dias`, deals: cohortWindowDeals(deals, r.key, grouping, days, filters) })}>{pct(w.rate)}</Button>; }, align: "right" as const })),
        { label: "Valor ganho atual", cell: (r) => brl(r.wonValue), align: "right" },
      ]} />
    </Panel>
    <Panel title="Os resultados estão subindo ou caindo?">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Select value={metric} onValueChange={(v) => setMetric(v as typeof metric)}><SelectTrigger aria-label="Métrica da tendência" className="w-52"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="leads">Negócios criados</SelectItem><SelectItem value="won">Ganhos por safra</SelectItem><SelectItem value="wonValue">Valor ganho por safra</SelectItem><SelectItem value="conversion">Conversão por safra</SelectItem></SelectContent></Select>
        <label className="flex items-center gap-2 text-xs">Mínimo de meses<Input aria-label="Mínimo de observações" className="w-20" type="number" min={2} max={60} value={minimum} onChange={(e) => setMinimum(Math.max(2, Math.min(60, Number(e.target.value) || 4)))} /></label>
      </div>
      {!fit ? <p className="py-6 text-sm text-muted-foreground">Histórico insuficiente: {complete.length} meses completos; mínimo de {minimum}.</p> : <>
        <ResponsiveContainer width="100%" height={280}><LineChart data={chart}><CartesianGrid stroke="var(--border)" vertical={false} /><XAxis dataKey="month" /><YAxis tickFormatter={format} width={85} /><Tooltip formatter={(v: number) => format(v)} /><Legend /><Line dataKey="observed" name="Observado" stroke="var(--chart-1)" /><Line dataKey="estimated" name="Estimado (OLS)" stroke="var(--chart-2)" strokeDasharray="5 5" dot={false} /></LineChart></ResponsiveContainer>
        <p className="mt-3 text-sm font-semibold">{fit.slope > 0 ? "Os resultados tendem a subir." : fit.slope < 0 ? "Os resultados tendem a cair." : "Os resultados estão estáveis."}</p><details className="mt-2 text-xs text-muted-foreground"><summary className="cursor-pointer">Como calculamos a tendência?</summary><p>y = {fit.intercept.toFixed(3)} + {fit.slope.toFixed(3)} × mês · R² = {fit.r2?.toFixed(3) ?? "indefinido (série constante)"} · {complete[0]?.month} a {complete.at(-1)?.month}. Tendência {fit.slope > 0 ? "ascendente" : fit.slope < 0 ? "descendente" : "estável"}. Sem projeção; safras têm tempos de observação diferentes. Associação não implica causalidade.</p></details>
      </>}
    </Panel>
    {selected && <DealDetails key={selected.title} {...selected} onClose={() => setSelected(null)} />}
  </div>;
}
