import { useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { dealsForBasis } from "@/lib/crc-funnel";
import { applyFilters, customValueToKeys, groupBuckets, groupBy, num } from "@/lib/metrics";
import { dashboardTimeline } from "@/lib/dashboard-period";
import { recordedStageEntries } from "@/lib/stage-history";
import { currentMonth, localDay } from "@/lib/filter-state";
import { exportReport } from "@/lib/report-engine";
import { matchesWonPeriod } from "@/lib/semantic-metrics";
import { dealUrl, useDataset, useFilters } from "./data";
import { ExtLink, KpiCard, Panel, Ranking, SimpleTable } from "./ui";
import { useStageCoverage, useStageHistory } from "./use-stage-history";
import { WonReconciliation } from "./WonReconciliation";

const PAGE_SIZE = 25;
const formatDay = (value?: string | null) =>
  value && Number.isFinite(Date.parse(value.replace(" ", "T"))) ? value.slice(0, 10).split("-").reverse().join("/") : "—";
const currencyCode = (value?: string) => value && /^[A-Z]{3}$/.test(value) ? value : "BRL";
const money = (amount: number, currency: string) => amount.toLocaleString("pt-BR", { style: "currency", currency });

export function DashboardPeriodReport({ mode, financial = false, active = true }: { mode: "won" | "stage"; financial?: boolean; active?: boolean }) {
  const { data, conn } = useDataset();
  const { filters, setFilters } = useFilters();
  const [stagePeriod, setStagePeriod] = useState<{ from?: string | undefined; to?: string | undefined }>({});
  const [breakdown, setBreakdown] = useState(financial ? "owner" : "source");
  const [chart, setChart] = useState(!financial);
  const [stageBasis, setStageBasis] = useState("latest");
  const [pagination, setPagination] = useState({ filters, page: 0 });
  const [detail, setDetail] = useState<{ filters: typeof filters; date: string }>();
  const detailRef = useRef<HTMLDivElement>(null);
  const isWon = mode === "won";
  const from = isWon ? filters.wonFrom : stagePeriod.from;
  const to = isWon ? filters.wonTo : stagePeriod.to;
  const invalid = Boolean(from && to && from > to);
  const historical = !isWon && stageBasis === "history";
  const history = useStageHistory(conn?.id, active && historical && Boolean(conn?.webhook_id) && !invalid, from, to, filters.stageId);
  const coverage = useStageCoverage(conn?.id, active && historical && Boolean(conn?.webhook_id));
  const firstEvent = coverage.data?.firstAt;
  const lastReceivedAt = coverage.data?.lastReceivedAt;
  const quietHours = lastReceivedAt ? Math.floor((Date.now() - Date.parse(lastReceivedAt)) / 3_600_000) : null;
  const uncovered = Boolean(firstEvent && (!from || from <= localDay(new Date(firstEvent))));

  const setPage = (page: number) => setPagination({ filters, page });

  function setPeriod(nextFrom?: string, nextTo?: string) {
    setDetail(undefined);
    setPage(0);
    if (isWon) setFilters({ ...filters, wonFrom: nextFrom, wonTo: nextTo });
    else setStagePeriod({ from: nextFrom, to: nextTo });
  }

  const rows = useMemo(() => {
    if (!active || !data || invalid) return [];
    const base = applyFilters(data.deals, {
      ...filters,
      ...(historical ? { pipelineId: undefined, stageId: undefined } : {}),
      from: undefined,
      to: undefined,
      status: isWon ? "won" : filters.status,
    });
    const matching = isWon
      ? base.filter((deal) => matchesWonPeriod(deal, { wonFrom: from, wonTo: to }))
      : historical
        ? recordedStageEntries(history.data ?? [], base, data.stages, filters, from, to)
        : dealsForBasis(base, "stageChange", from, to);
    return matching.sort((a, b) => {
      const aDate = isWon ? a.wonTime : a.stageChangeTime;
      const bDate = isWon ? b.wonTime : b.stageChangeTime;
      return (bDate ?? "").localeCompare(aDate ?? "") || a.id - b.id;
    });
  }, [active, data, filters, from, to, invalid, isWon, historical, history.data]);
  const stages = useMemo(() => new Map(data?.stages.map((stage) => [stage.id, stage.name])), [data?.stages]);
  const stageOptions = useMemo(() => data?.stages
    .filter((stage) => !filters.pipelineId || stage.pipelineId === filters.pipelineId)
    .sort((a, b) => a.order - b.order) ?? [], [data?.stages, filters.pipelineId]);
  const currencies = useMemo(() => isWon ? groupBy(rows, (deal) => currencyCode(deal.currency)) : [], [isWon, rows]);
  const timeline = useMemo(() => dashboardTimeline(rows, mode, historical ? undefined : from, to), [rows, mode, historical, from, to]);
  const peak = Math.max(1, ...timeline.map(({ count }) => count));
  const source = data?.fields?.find((field) => field.key === conn?.source_field_key)
    ?? data?.fields?.find((field) => field.key === "origin" || field.key === "channel");
  const breakdownRows = useMemo(() => {
    if (!isWon || (breakdown === "source" && !source)) return [];
    const groups = groupBuckets(rows, (deal) => {
      if (breakdown === "owner") return String(deal.ownerId);
      if (breakdown === "pipeline") return String(deal.pipelineId);
      return source ? customValueToKeys(deal.custom[source.key] ?? null) ?? "Sem captação informada" : null;
    });
    const pipelines = new Map(data?.pipelines?.map((pipeline) => [String(pipeline.id), pipeline.name]));
    return [...groups].map(([key, deals]) => ({
      name: breakdown === "owner" ? deals[0]?.ownerName || "Sem responsável"
        : breakdown === "pipeline" ? pipelines.get(key) ?? key : key,
      count: deals.length,
      amounts: groupBy(deals, (deal) => currencyCode(deal.currency)),
    })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "pt-BR"));
  }, [rows, source, isWon, breakdown, data?.pipelines]);
  const monthlyAmounts = useMemo(() => {
    if (!financial) return new Map<string, string>();
    return new Map([...groupBuckets(rows.filter((deal) => deal.wonTime), (deal) => deal.wonTime?.slice(0, 7) ?? null)]
      .map(([month, deals]) => [month, groupBy(deals, (deal) => currencyCode(deal.currency))
        .map(({ key, wonValue }) => money(wonValue, key)).join(" · ")]));
  }, [financial, rows]);
  const detailDate = detail?.filters === filters ? detail.date : undefined;
  const detailedRows = detailDate ? rows.filter((deal) => (isWon ? deal.wonTime : deal.stageChangeTime)?.startsWith(detailDate)) : rows;
  const lastPage = Math.max(0, Math.ceil(detailedRows.length / PAGE_SIZE) - 1);
  const currentPage = pagination.filters === filters ? Math.min(pagination.page, lastPage) : 0;

  function showDetails(date?: string) {
    setPage(0);
    setDetail(date ? { filters, date } : undefined);
    detailRef.current?.focus({ preventScroll: true });
    detailRef.current?.scrollIntoView?.({ block: "start" });
  }

  function downloadDetails() {
    void exportReport([
      ["ID do negócio", "Negócio", isWon ? "Data de ganho" : "Data de entrada", "ID da etapa", "Etapa", "ID do pipeline", "Responsável", "Captação", "Valor", "Moeda"],
      ...detailedRows.map((deal) => [
        deal.id, deal.title, (isWon ? deal.wonTime : deal.stageChangeTime) ?? null, deal.stageId,
        stages.get(deal.stageId) ?? null, deal.pipelineId, deal.ownerName,
        source ? customValueToKeys(deal.custom[source.key] ?? null)?.join(", ") ?? null : null,
        deal.value, currencyCode(deal.currency),
      ]),
    ], isWon ? "Negócios ganhos" : "Entradas na etapa", "csv");
  }

  if (!active) return null;

  return (
    <div className="space-y-4">
      <section className="report-surface p-4">
        <h2 className="mb-1 text-sm font-semibold">{isWon ? "Período de ganho" : "Data de entrada na etapa"}</h2>
        <p className="mb-3 text-sm text-muted-foreground">
          {isWon ? "Escolha quando a venda foi fechada. Deixe as datas em branco para ver todas as vendas."
            : historical
              ? "O histórico usa os eventos recebidos após a ativação da coleta. Os filtros de responsável e status usam os dados atuais do negócio."
              : "Mostra quem entrou na etapa escolhida e ainda está nela. Para incluir quem já saiu, escolha Histórico registrado."}
        </p>
        <div className="flex flex-wrap items-end gap-2">
          {!isWon && <div className="grid min-w-0 basis-full gap-1 text-xs font-medium sm:basis-52">
            <label htmlFor="dashboard-stage-basis">Consultar</label>
            <Select value={stageBasis} onValueChange={(basis) => { setStageBasis(basis); setPage(0); setDetail(undefined); }}>
              <SelectTrigger id="dashboard-stage-basis"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="latest">Última mudança</SelectItem>
                <SelectItem value="history">Histórico registrado</SelectItem>
              </SelectContent>
            </Select>
          </div>}
          {!isWon && <div className="grid min-w-0 basis-full gap-1 text-xs font-medium sm:basis-52">
            <label htmlFor="dashboard-stage">Etapa</label>
            <Select value={String(filters.stageId ?? "all")} onValueChange={(stage) => setFilters({ ...filters, stageId: stage === "all" ? undefined : Number(stage) })}>
              <SelectTrigger id="dashboard-stage"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas as etapas</SelectItem>
                {stageOptions.map((stage) => <SelectItem key={stage.id} value={String(stage.id)}>{stage.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>}
          <label className="grid min-w-0 flex-[1_1_7.5rem] gap-1 text-xs font-medium sm:max-w-40">De
            <Input className="min-w-0 px-2" type="date" value={from ?? ""} onChange={(event) => setPeriod(event.target.value || undefined, to)} />
          </label>
          <label className="grid min-w-0 flex-[1_1_7.5rem] gap-1 text-xs font-medium sm:max-w-40">Até
            <Input className="min-w-0 px-2" type="date" value={to ?? ""} onChange={(event) => setPeriod(from, event.target.value || undefined)} />
          </label>
          {(from || to) && <Button variant="ghost" onClick={() => setPeriod()}>Limpar período</Button>}
          <Button variant="outline" onClick={() => {
            const month = currentMonth();
            setPeriod(month.from, month.to);
          }}>Este mês</Button>
        </div>
        {invalid && <p role="alert" className="mt-2 text-sm text-destructive">A data final deve ser igual ou posterior à inicial.</p>}
      </section>
      {historical && !conn?.webhook_id && <Panel><p className="text-sm text-muted-foreground">Ative a coleta de eventos em <Link className="underline" to="/conexoes">Conexões</Link> para começar a registrar o histórico.</p></Panel>}
      {historical && conn?.webhook_id && <Panel title="Cobertura dos eventos">
        {coverage.isError ? <p role="alert" className="text-sm">Não foi possível verificar a cobertura.</p>
          : coverage.isLoading ? <p role="status" className="text-sm">Verificando cobertura…</p>
          : firstEvent ? <div className="space-y-2 text-sm">
            <p>Primeiro evento em {new Date(firstEvent).toLocaleString("pt-BR")}. Último recebimento em {lastReceivedAt ? new Date(lastReceivedAt).toLocaleString("pt-BR") : "—"}.</p>
            {quietHours !== null && quietHours >= 48 && <p role="status" className="rounded-md border bg-muted px-3 py-2 font-medium">Nenhum evento recebido há {num(quietHours)} horas. O histórico pode estar desatualizado.</p>}
            {uncovered && <p role="status" className="text-muted-foreground">O período inclui datas sem cobertura conhecida antes do primeiro evento ou no dia dele.</p>}
          </div>
          : <p className="text-sm text-muted-foreground">A conexão ainda não recebeu eventos.</p>}
      </Panel>}
      {historical && history.isLoading && <p role="status" className="text-sm text-muted-foreground">Carregando as entradas registradas…</p>}
      {historical && history.isError && <p role="alert" className="text-sm text-destructive">Não foi possível carregar o histórico. <Button variant="outline" size="sm" onClick={() => void history.refetch()}>Tentar novamente</Button></p>}
      {historical && history.isSuccess && !rows.length && <Panel><p className="text-sm text-muted-foreground">Nenhuma mudança com etapa anterior e etapa de destino foi encontrada neste recorte.</p></Panel>}
      {!invalid && (!historical || (history.isSuccess && rows.length > 0)) && <>
        <h2 className="pt-2 text-lg font-semibold tracking-tight">{isWon ? "Resultado das vendas" : "Movimento nas etapas"}</h2>
        {isWon && <div className="grid gap-4 grid-cols-[repeat(auto-fit,minmax(min(100%,15rem),1fr))]">
          <button type="button" className="min-w-0 rounded-lg text-left" aria-label="Ver negócios ganhos" onClick={() => showDetails()}>
            <KpiCard label="Negócios ganhos" value={num(rows.length)} hint="Cada negócio ganho conta uma vez" />
          </button>
          <button type="button" className="min-w-0 rounded-lg text-left" aria-label="Ver negócios do valor vendido" onClick={() => showDetails()}>
            <KpiCard featured label="Valor vendido" value={currencies.length ? currencies.map(({ key, wonValue }) => money(wonValue, key)).join(" · ") : "—"} hint="Soma das vendas. O pagamento pode estar pendente." />
          </button>
          <KpiCard label="Ticket médio" value={currencies.filter(({ avgTicket }) => avgTicket !== null).map(({ key, avgTicket }) => money(avgTicket ?? 0, key)).join(" · ") || "—"} hint="Valor vendido dividido pelo número de vendas em cada moeda" />
        </div>}
        <div className={isWon ? "grid min-w-0 gap-4 xl:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]" : ""}>
          <Panel title={isWon ? "Quantas vendas fechamos por mês?" : "Quantas entradas houve por dia?"} action={
            <div className="flex rounded-lg border p-0.5">
              {["Gráfico", "Lista"].map((name, i) => <button key={name} type="button" aria-pressed={chart === (i === 0)} onClick={() => setChart(i === 0)}
                className="rounded-md px-3 py-1.5 text-xs font-medium aria-pressed:bg-foreground aria-pressed:text-background">{name}</button>)}
            </div>
          }>
            {timeline.length ? <>
              <p className="mb-3 text-xs text-muted-foreground">
                {isWon ? "Até os últimos 12 meses do recorte, pela data do ganho."
                  : historical ? "Até 14 dias no recorte. Reentradas na mesma etapa contam como novos eventos."
                  : "Até os últimos 14 dias do recorte, pela última mudança para a etapa atual."}
              </p>
              <p className="mb-2 text-xs font-medium">Selecione um {isWon ? "mês" : "dia"} para ver os negócios.</p>
              {chart ? <div className="flex flex-wrap items-stretch justify-evenly gap-x-0.5 gap-y-3 border-b">
                {timeline.map(({ date, count }) => (
                  <button key={date} type="button" aria-pressed={date === detailDate} onClick={() => showDetails(date)}
                    className="group flex h-64 min-w-8 max-w-16 flex-1 flex-col items-center justify-end rounded-md pb-2 text-xs tabular-nums hover:bg-muted aria-pressed:bg-muted aria-pressed:ring-1 aria-pressed:ring-inset aria-pressed:ring-border">
                    <strong>{num(count)}</strong>
                    <span aria-hidden className="my-1 w-3/5 max-w-10 rounded-t-md group-hover:brightness-90" style={{ height: 145 * count / peak, backgroundColor: isWon ? "var(--report-sales)" : "var(--report-volume)" }} />
                    <span className="rotate-180 text-[11px] text-muted-foreground [writing-mode:vertical-rl]">{date.split("-").reverse().join("/")}</span>
                  </button>
                ))}
              </div> : <ul className={isWon ? "grid gap-x-5 gap-y-2 sm:grid-cols-2 xl:grid-cols-1" : "grid gap-x-5 gap-y-2 sm:grid-cols-2"}>
                {timeline.map(({ date, count }) => (
                  <li key={date}><button type="button" onClick={() => showDetails(date)} aria-pressed={date === detailDate} className="grid w-full grid-cols-[5rem_minmax(0,1fr)_3rem] items-center gap-2 rounded p-1 text-left text-xs hover:bg-muted aria-pressed:bg-muted aria-pressed:ring-1 aria-pressed:ring-inset aria-pressed:ring-border">
                    <span className="tabular-nums text-muted-foreground">{date.split("-").reverse().join("/")}</span>
                    <div aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-muted">
                      <div className="h-full rounded-full" style={{ width: `${count / peak * 100}%`, backgroundColor: isWon ? "var(--report-sales)" : "var(--report-volume)" }} />
                    </div>
                    <span className="text-right font-medium tabular-nums">{num(count)}</span>
                    {financial && <span className="col-span-full pb-1 text-xs text-muted-foreground">{monthlyAmounts.get(date) ?? "Sem vendas registradas"}</span>}
                  </button></li>
                ))}
              </ul>}
            </> : <p className="text-sm text-muted-foreground">Sem datas registradas para exibir neste recorte.</p>}
          </Panel>
          {isWon && <Panel title={financial ? "Distribuição das vendas" : "De onde vieram as vendas?"}>
            {financial && <Select value={breakdown} onValueChange={setBreakdown}>
              <SelectTrigger className="mb-3 max-w-56" aria-label="Agrupar vendas por"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="source">Captação</SelectItem>
                <SelectItem value="owner">Responsável</SelectItem>
                <SelectItem value="pipeline">Pipeline</SelectItem>
              </SelectContent>
            </Select>}
            {breakdown !== "source" || source ? <>
              {breakdown === "source" && source && <p className="mb-2 text-xs text-muted-foreground">Campo do Pipedrive: {source.name}{source.type === "set" && ". Um negócio pode contar em mais de uma origem."}</p>}
              {breakdownRows.length > 0 && <div className="mb-4">
                <p className="mb-3 text-xs text-muted-foreground">Vendas fechadas{breakdownRows.length > 5 ? " · 5 maiores resultados" : ""}</p>
                <Ranking color="var(--report-sales)" items={breakdownRows.slice(0, 5).map(row => ({ name: row.name, value: row.count }))} />
              </div>}
              <details className="min-w-0 border-t pt-3">
                <summary className="cursor-pointer text-sm font-medium">Ver todos os valores e tíquetes médios</summary>
                <SimpleTable rows={breakdownRows} cols={[
                  { label: breakdown === "owner" ? "Responsável" : breakdown === "pipeline" ? "Pipeline" : "Captação", cell: (row) => row.name },
                  { label: "Ganhos", cell: (row) => num(row.count), align: "right" },
                  { label: "Valor vendido", cell: (row) => row.amounts.map(({ key, wonValue }) => money(wonValue, key)).join(" · "), align: "right" },
                  { label: "Ticket médio", cell: (row) => row.amounts.map(({ key, avgTicket }) => avgTicket === null ? "—" : money(avgTicket, key)).join(" · "), align: "right" },
                ]} />
              </details>
            </> : <p className="text-sm text-muted-foreground">Mapeie o campo de origem em <Link className="font-medium text-primary underline" to="/conexoes">Conexões</Link>.</p>}
          </Panel>}
        </div>
        <div ref={detailRef} tabIndex={-1} className="scroll-mt-4">
        <Panel title={isWon ? "Negócios ganhos" : "Negócios por data de entrada"}>
          <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
            <span>{num(detailedRows.length)} {historical ? "entradas" : "negócios"}</span>
            {detailDate && <Button size="sm" variant="ghost" onClick={() => showDetails()}>Limpar detalhe · {detailDate.split("-").reverse().join("/")}</Button>}
            <Button className="ml-auto" size="sm" variant="outline" disabled={!detailedRows.length} onClick={downloadDetails}>Exportar CSV</Button>
          </div>
          <SimpleTable
            rows={detailedRows.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE)}
            empty={isWon ? "Nenhum negócio ganho para os filtros selecionados." : "Nenhum negócio com entrada registrada para os filtros selecionados."}
            cols={[
              { label: "Negócio", cell: (deal) => <div className="min-w-36 max-w-80 whitespace-normal break-words"><ExtLink href={dealUrl(data?.companyDomain, deal.id)}>{deal.title}</ExtLink></div> },
              { label: historical ? "Etapa de destino" : "Etapa atual", cell: (deal) => stages.get(deal.stageId) ?? "—" },
              { label: "Responsável", cell: (deal) => deal.ownerName || "—" },
              ...(isWon && source ? [{ label: "Captação", cell: (deal: (typeof rows)[number]) => customValueToKeys(deal.custom[source.key] ?? null)?.join(", ") || "—" }] : []),
              { label: isWon ? "Data de ganho" : "Data de entrada", cell: (deal) => formatDay(isWon ? deal.wonTime : deal.stageChangeTime) },
              ...(isWon ? [{ label: "Valor", cell: (deal: (typeof rows)[number]) => money(deal.value, currencyCode(deal.currency)), align: "right" as const }] : []),
            ]}
          />
          {lastPage > 0 && <div className="mt-3 flex flex-wrap items-center justify-end gap-2 text-xs text-muted-foreground">
            <span>Página {currentPage + 1} de {lastPage + 1}</span>
            <Button size="sm" variant="outline" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Anterior</Button>
            <Button size="sm" variant="outline" disabled={currentPage === lastPage} onClick={() => setPage(currentPage + 1)}>Próxima</Button>
          </div>}
        </Panel>
        </div>
        {isWon && financial && <WonReconciliation deals={rows} />}
      </>}
    </div>
  );
}
