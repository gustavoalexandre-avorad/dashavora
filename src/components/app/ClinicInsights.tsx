import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { applyFilters, num, pct, type Deal, type Filters } from "@/lib/metrics";
import { matchesWonPeriod } from "@/lib/semantic-metrics";
import { amountByCurrency, auditDeals, evaluationToSale, leadArrival, salesByTreatment, sourceDependency, weeklyComparison } from "@/lib/clinic-insights";
import { salesDay } from "@/lib/monthly-goal";
import { dealUrl, useDataset } from "./data";
import { ExtLink, KpiCard, Panel, Ranking, SimpleTable } from "./ui";
import { useStageCoverage, useStageHistory } from "./use-stage-history";

const amountLabel = (rows: ReturnType<typeof amountByCurrency>) => rows.map(row =>
  row.value.toLocaleString("pt-BR", { style: "currency", currency: row.currency })).join(" · ") || "—";
const dayLabel = (day: string) => day.split("-").reverse().join("/");
const formatTime = (at: number) => new Date(at).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });
const daysLabel = (days: number | null) => days === null ? "—" : days.toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + " dias";

function Pages({ index, last, setPage }: { index: number; last: number; setPage: (page: number) => void }) {
  if (!last) return null;
  return <div className="mt-3 flex flex-wrap items-center justify-end gap-2 text-xs">
    <span>Página {index + 1} de {last + 1}</span>
    <Button size="sm" variant="outline" disabled={index === 0} onClick={() => setPage(index - 1)}>Anterior</Button>
    <Button size="sm" variant="outline" disabled={index === last} onClick={() => setPage(index + 1)}>Próxima</Button>
  </div>;
}

export function DataQualityReport() {
  const { data, deals, conn } = useDataset();
  const source = data?.fields.find(field => field.key === conn?.source_field_key)
    ?? data?.fields.find(field => ["origin", "channel"].includes(field.key));
  const report = useMemo(() => auditDeals(deals, source?.key), [deals, source?.key]);
  const [issue, setIssue] = useState("all");
  const [page, setPage] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const selected = report.rows.filter(row => issue === "all" || row.flags.some(flag => flag.id === issue));
  const last = Math.max(0, Math.ceil(selected.length / 15) - 1), index = Math.min(last, page);
  return <Panel title="Quais dados precisam de atenção?" action={<Button size="sm" variant="outline" onClick={() => setExpanded(!expanded)} aria-expanded={expanded}>{expanded ? "Recolher" : "Ver negócios"}</Button>}>
    {data?.partialSince || data?.truncated ? <p role="status" className="text-sm text-muted-foreground">Aguardando leitura completa dos negócios.</p> : <>
      <p className="mb-3 text-sm text-muted-foreground"><strong className="text-foreground">{num(report.rows.length)} de {num(report.total)} negócios</strong> do recorte têm pelo menos um campo que merece revisão. Os motivos podem se sobrepor.</p>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {report.issues.map(row => <button key={row.id} type="button" aria-pressed={issue === row.id && expanded}
          className="min-w-0 rounded-lg text-left" onClick={() => { setIssue(row.id); setPage(0); setExpanded(true); }}>
          <KpiCard label={row.label} value={num(row.count)} hint="Ver negócios" />
        </button>)}
      </div>
      {!source && <p className="mt-3 text-xs text-muted-foreground">Para conferir origens ausentes, configure o campo de captação em <Link to="/conexoes" className="underline">Conexões</Link>.</p>}
      {expanded && <div className="mt-4 border-t pt-3">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <Button size="sm" variant={issue === "all" ? "default" : "outline"} onClick={() => { setIssue("all"); setPage(0); }}>Todos ({num(report.rows.length)})</Button>
          <Select value={issue} onValueChange={value => { setIssue(value); setPage(0); }}>
            <SelectTrigger aria-label="Tipo de problema nos dados" className="w-full max-w-xs"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="all">Todos os tipos</SelectItem>{report.issues.map(row => <SelectItem key={row.id} value={row.id}>{row.label}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <SimpleTable rows={selected.slice(index * 15, (index + 1) * 15)} empty="Nenhum negócio encontrado com este alerta." cols={[
          { label: "Negócio", cell: row => <ExtLink href={dealUrl(data?.companyDomain, row.deal.id)}>{row.deal.title}</ExtLink> },
          { label: "Responsável", cell: row => row.deal.ownerName || "—" },
          { label: "Campos a revisar", cell: row => row.flags.map(flag => flag.label).join(" · ") },
        ]} />
        <Pages index={index} last={last} setPage={setPage} />
      </div>}
      <p className="mt-3 text-xs text-muted-foreground">Os alertas são sugestões de revisão. Valores zerados podem ser legítimos.</p>
    </>}
  </Panel>;
}

export function ArrivalReport({ deals }: { deals: Deal[] }) {
  const { data } = useDataset();
  const result = useMemo(() => leadArrival(deals), [deals]);
  const labels = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
  const max = Math.max(1, result.peak.count);
  if (data?.partialSince || data?.truncated) return <Panel title="Quando chegam mais novos negócios?"><p role="status" className="text-sm text-muted-foreground">Aguardando dados completos.</p></Panel>;
  return <Panel title="Quando chegam mais novos negócios?">
    {result.total ? <div className="grid gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <div className="min-w-0">
        <p className="mb-3 text-sm text-muted-foreground">Horário com mais registros: <strong className="text-foreground">{String(result.peak.hour).padStart(2, "0")}h</strong> · {num(result.peak.count)} negócios.</p>
        <div className="grid grid-cols-6 gap-x-2 gap-y-4 sm:grid-cols-12 2xl:grid-cols-24" aria-label="Negócios por hora">
          {result.hours.map(row => <div key={row.hour} className="flex min-w-0 flex-col items-center justify-end gap-1 text-[10px] tabular-nums" title={row.hour + "h: " + row.count + " negócios"}>
            <span className="text-xs">{num(row.count)}</span>
            <div className="flex h-20 w-full max-w-7 items-end rounded-t bg-muted">
              <span className="w-full rounded-t bg-[var(--report-volume)]" style={{ height: row.count / max * 100 + "%" }} />
            </div>
            <span className="text-muted-foreground">{String(row.hour).padStart(2, "0")}</span>
          </div>)}
        </div>
        <p className="mt-2 text-xs text-muted-foreground">Hora da criação do negócio no CRM, em America/Sao_Paulo.</p>
      </div>
      <div><h3 className="mb-3 text-sm font-semibold">Dias da semana</h3><Ranking items={result.weekdays.map(row => ({ name: labels[row.day]!, value: row.count }))} /></div>
    </div> : <p className="text-sm text-muted-foreground">Nenhum negócio com hora de criação válida neste recorte.</p>}
    <p className="mt-3 text-xs text-muted-foreground">{num(result.total)} negócios com horário válido. {num(result.missing)} sem horário utilizável. O horário de criação pode diferir do horário do primeiro contato do paciente.</p>
  </Panel>;
}

export function SourceDependencyReport({ deals, sourceKey, filters }: { deals: Deal[]; sourceKey: string; filters: Filters }) {
  const { data } = useDataset();
  const report = useMemo(() => sourceDependency(deals, sourceKey, filters), [deals, sourceKey, filters]);
  if (data?.partialSince || data?.truncated) return <Panel title="Quanto dependemos de cada canal?"><p role="status" className="text-sm text-muted-foreground">Aguardando dados completos.</p></Panel>;
  return <Panel title="Quanto dependemos de cada canal?">
    {report.total ? <>
      {report.top && <div className="mb-4 rounded-lg border bg-muted/25 p-4">
        <p className="text-sm font-medium">{report.top.label}</p>
        <p className="mt-1 text-2xl font-semibold tabular-nums">{pct(report.top.count / report.total)}</p>
        <p className="text-xs text-muted-foreground">{num(report.top.count)} de {num(report.total)} vendas vieram exclusivamente desta origem.</p>
      </div>}
      <Ranking color="var(--report-sales)" items={report.rows.map(row => ({ name: row.label, value: row.count, display: num(row.count) + " · " + pct(row.count / report.total) }))} />
      <p className="mt-3 text-xs text-muted-foreground">Cada negócio ganho conta uma vez. Cadastros com múltiplas origens ou sem origem ficam em grupos próprios. Usa o recorte de criação e as datas de ganho selecionadas.</p>
    </> : <p className="text-sm text-muted-foreground">Nenhuma venda no recorte.</p>}
  </Panel>;
}

function useWins() {
  const { data, filters } = useDataset();
  return useMemo(() => applyFilters(data?.deals ?? [], { ...filters, from: undefined, to: undefined, status: "won" })
    .filter(deal => matchesWonPeriod(deal, filters)), [data?.deals, filters]);
}

export function TreatmentSalesReport() {
  const { data } = useDataset();
  const wins = useWins();
  const fields = data?.fields.filter(field => ["enum", "set", "varchar", "varchar_auto", "text"].includes(field.type)) ?? [];
  const [selected, setSelected] = useState<string>();
  const suggested = fields.filter(field => /tratamento|especialidade|procedimento|serviço/i.test(field.name));
  const key = selected ?? (suggested.length === 1 ? suggested[0]?.key : undefined);
  const rows = useMemo(() => key ? salesByTreatment(wins, key) : [], [wins, key]);
  const [group, setGroup] = useState<string>();
  const [page, setPage] = useState(0);
  const members = rows.find(row => row.label === group)?.members ?? [];
  const last = Math.max(0, Math.ceil(members.length / 15) - 1), index = Math.min(last, page);
  if (data?.partialSince || data?.truncated) return <Panel title="Quais tratamentos geram vendas?"><p role="status" className="text-sm text-muted-foreground">Aguardando dados completos.</p></Panel>;
  return <Panel title="Quais tratamentos geram vendas?" action={<Select value={key ?? ""} onValueChange={value => { setSelected(value); setGroup(undefined); setPage(0); }}>
    <SelectTrigger aria-label="Campo de tratamento" className="max-w-56"><SelectValue placeholder="Escolher campo do Pipedrive" /></SelectTrigger>
    <SelectContent>{fields.map(field => <SelectItem key={field.key} value={field.key}>{field.name}</SelectItem>)}</SelectContent>
  </Select>}>
    {!key ? <p className="text-sm text-muted-foreground">Selecione o campo onde a clínica registra o tratamento, procedimento ou especialidade.</p> : <>
      <Ranking color="var(--report-sales)" items={rows.slice(0, 10).map(row => ({ name: row.label, value: row.count, display: num(row.count) + " vendas" }))} />
      <details className="mt-4 border-t pt-3"><summary className="cursor-pointer text-sm font-medium">Ver todos os tratamentos e valores</summary>
        <SimpleTable rows={rows} cols={[
          { label: "Tratamento", cell: row => row.label },
          { label: "Ganhos", cell: row => num(row.count), align: "right" },
          { label: "Valor vendido", cell: row => amountLabel(row.amounts), align: "right" },
          { label: "Negócios", cell: row => <Button size="sm" variant="outline" onClick={() => { setGroup(row.label); setPage(0); }}>Ver lista</Button> },
        ]} />
        {group && <div className="mt-4 space-y-2"><h3 className="font-medium text-sm">{group}</h3>
          <SimpleTable rows={members.slice(index * 15, (index + 1) * 15)} cols={[
            { label: "Negócio", cell: deal => <ExtLink href={dealUrl(data?.companyDomain, deal.id)}>{deal.title}</ExtLink> },
            { label: "Valor", cell: deal => amountLabel(amountByCurrency([deal])), align: "right" },
          ]} /><Pages index={index} last={last} setPage={setPage} />
        </div>}
      </details>
      <p className="mt-3 text-xs text-muted-foreground">Vendas pela data de ganho. Se um negócio tiver mais de um tratamento, ele aparece em cada grupo com seu valor total. Use cada linha separadamente; os valores não representam receita por procedimento.</p>
    </>}
  </Panel>;
}

export function EvaluationToSaleReport() {
  const { data, conn } = useDataset();
  const wins = useWins();
  const [open, setOpen] = useState(false);
  const [exceptions, setExceptions] = useState(false);
  const [page, setPage] = useState(0);
  const stage = data?.stages.find(item => item.id === conn?.attended_stage_id);
  const ready = Boolean(conn?.webhook_id && stage && !data?.partialSince && !data?.truncated);
  const coverage = useStageCoverage(conn?.id, ready && open);
  const history = useStageHistory(conn?.id, ready && open && Boolean(coverage.data?.firstAt), undefined, undefined, stage?.id);
  const result = useMemo(() => stage && coverage.data?.firstAt && history.data && history.isSuccess
    ? evaluationToSale(wins, history.data, stage.id, coverage.data.firstAt) : undefined,
    [stage, wins, coverage.data?.firstAt, history.data, history.isSuccess]);
  const count = exceptions ? result?.missing.length ?? 0 : result?.rows.length ?? 0;
  const last = Math.max(0, Math.ceil(count / 15) - 1), index = Math.min(last, page);
  return <Panel title="Quanto tempo leva da avaliação à venda?" action={<Button size="sm" variant="outline" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Recolher" : "Ver análise"}</Button>}>
    <p className="text-sm text-muted-foreground">Tempo da primeira entrada comprovada na etapa de comparecimento até o ganho.</p>
    {open && <div className="mt-4 space-y-4">
      {!ready ? <p className="text-sm">Mapeie o comparecimento e ative a coleta de etapas em <Link to="/conexoes" className="underline">Conexões</Link>.</p>
        : coverage.isError || history.isError ? <p role="alert" className="text-sm">Não foi possível obter o histórico. <Button size="sm" variant="outline" onClick={() => void (coverage.isError ? coverage.refetch() : history.refetch())}>Tentar novamente</Button></p>
        : coverage.isLoading || history.isLoading ? <p role="status" className="text-sm">Carregando histórico…</p>
        : !result ? <p className="text-sm text-muted-foreground">Ainda não há histórico suficiente.</p>
        : <>
          <div className="grid gap-3 sm:grid-cols-3">
            <KpiCard label="Tempo típico (mediana)" value={daysLabel(result.median)} hint="Metade fechou nesse prazo ou antes" />
            <KpiCard label="Tempo médio" value={daysLabel(result.average)} />
            <KpiCard label="Vendas com datas comprovadas" value={num(result.rows.length)} hint={"De " + num(wins.length) + " negócios ganhos"} />
          </div>
          <div className="flex flex-wrap gap-2"><Button variant={!exceptions ? "default" : "outline"} size="sm" onClick={() => { setExceptions(false); setPage(0); }}>Com datas ({num(result.rows.length)})</Button>
            <Button variant={exceptions ? "default" : "outline"} size="sm" onClick={() => { setExceptions(true); setPage(0); }}>Sem comprovação ({num(result.missing.length)})</Button></div>
          {exceptions ? <SimpleTable rows={result.missing.slice(index * 15, (index + 1) * 15)} cols={[
            { label: "Negócio", cell: row => <ExtLink href={dealUrl(data?.companyDomain, row.deal.id)}>{row.deal.title}</ExtLink> },
            { label: "Motivo", cell: row => row.reason },
          ]} /> : <SimpleTable rows={result.rows.slice(index * 15, (index + 1) * 15)} cols={[
            { label: "Negócio", cell: row => <ExtLink href={dealUrl(data?.companyDomain, row.deal.id)}>{row.deal.title}</ExtLink> },
            { label: "Entrada na etapa", cell: row => formatTime(row.evaluated) },
            { label: "Ganho", cell: row => formatTime(row.won) },
            { label: "Tempo", cell: row => daysLabel(row.days), align: "right" },
          ]} />}
          <Pages index={index} last={last} setPage={setPage} />
          <p className="text-xs text-muted-foreground">Cobertura desde {coverage.data?.firstAt ? formatTime(Date.parse(coverage.data.firstAt)) : "—"}. A entrada na etapa precisa ser registrada no CRM; não é a hora real da consulta.</p>
        </>}
    </div>}
  </Panel>;
}

export function WeeklyExecutiveSummary() {
  const { data, filters } = useDataset();
  const today = salesDay(new Date());
  const report = useMemo(() => weeklyComparison(applyFilters(data?.deals ?? [], { ...filters, from: undefined, to: undefined, status: undefined }), today),
    [data?.deals, filters, today]);
  const now = report.now.amounts.length === 1 ? report.now.amounts[0] : undefined;
  const before = report.before.amounts.length === 1 && report.before.amounts[0]?.currency === now?.currency ? report.before.amounts[0] : undefined;
  return <Panel title="Como está esta semana?">
    {data?.partialSince || data?.truncated ? <p role="status" className="text-sm text-muted-foreground">Aguardando leitura completa do histórico.</p>
      : <>
        <p className="mb-3 text-xs text-muted-foreground">{dayLabel(report.current.from)} a {dayLabel(report.current.to)} · Comparado a {dayLabel(report.previous.from)} a {dayLabel(report.previous.to)}, mesmos dias da semana.</p>
        <div className="grid gap-3 sm:grid-cols-3">
          <KpiCard label="Novos negócios" value={num(report.now.leads)} current={report.now.leads} previous={report.before.leads} />
          <KpiCard label="Vendas fechadas" value={num(report.now.wins)} current={report.now.wins} previous={report.before.wins} />
          <KpiCard label="Valor vendido" value={amountLabel(report.now.amounts)} current={now?.value} previous={before?.value} />
        </div>
        <p className="mt-3 text-xs text-muted-foreground">Datas de criação e ganho, fuso de São Paulo. Mantém os filtros de pipeline, etapa, responsável e campos, com período semanal próprio.</p>
      </>}
  </Panel>;
}
