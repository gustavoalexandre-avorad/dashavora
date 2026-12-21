import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useAuth } from "@/hooks/useAuth";
import { Link } from "@tanstack/react-router";
import { getActivityOutcomes, type Activity } from "@/lib/activities.functions";
import { FOLLOW_UP_DAYS, TOUCHPOINT_ZONE, lastContactStats, touchpointDay, touchpointReport } from "@/lib/touchpoint-report";
import { applyFilters, num, pct } from "@/lib/metrics";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { dealUrl, useDataset } from "./data";
import { ExtLink, MetricValue, Panel, SimpleTable } from "./ui";
import { useStageCoverage, useStageHistory } from "./use-stage-history";
import { useActivitiesData } from "./use-activities-data";

const DAY = 86_400_000;
function dateTime(at?: number) {
  return at === undefined ? "—" : new Date(at).toLocaleString("pt-BR", { timeZone: TOUCHPOINT_ZONE, dateStyle: "short", timeStyle: "medium" });
}

export function TouchpointReport({ activities, fetchedAt, cached, summary = false }: { activities: Activity[]; fetchedAt: string; cached: boolean; summary?: boolean }) {
  const { user } = useAuth();
  const { conn, data, filters } = useDataset();
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState(() => touchpointDay(Date.parse(fetchedAt) - 37 * DAY));
  const [to, setTo] = useState(() => touchpointDay(Date.parse(fetchedAt) - 8 * DAY));
  const [stageChoice, setStageChoice] = useState<number | "advance">();
  const [outcomeChoice, setOutcomeChoice] = useState<number[]>();
  const [detail, setDetail] = useState("all");
  const [dealSearch, setDealSearch] = useState("");
  const [page, setPage] = useState(0);
  const stages = useMemo(() => data?.stages.filter(stage => !filters.pipelineId || stage.pipelineId === filters.pipelineId) ?? [], [data?.stages, filters.pipelineId]);
  const stage = stages.find(item => item.id === stageChoice)
    ?? stages.find(item => item.id === conn?.scheduled_stage_id)
    ?? stages.find(item => /^3\s*[-–.]\s*agendados$/i.test(item.name.trim()));
  const valid = Boolean(from && to && from <= to);
  const anyAdvance = stageChoice === "advance";
  const isBooking = !anyAdvance && Boolean(stage && (stage.id === conn?.scheduled_stage_id || /agendad/i.test(stage.name)));
  const resultName = anyAdvance ? "avanço de etapa" : isBooking ? "agendamento" : "entrada na etapa";
  const ready = (open || summary) && valid && !cached && !data?.partialSince && Boolean(stage || anyAdvance);
  const coverage = useStageCoverage(conn?.id, ready && Boolean(conn?.webhook_id));
  const history = useStageHistory(conn?.id, ready && Boolean(conn?.webhook_id && coverage.data?.firstAt), undefined, undefined, anyAdvance ? undefined : stage?.id);
  const readOutcomes = useServerFn(getActivityOutcomes);
  const outcomes = useQuery({
    queryKey: ["activity-outcomes", conn?.id, user?.id],
    enabled: open && !cached && Boolean(conn?.id && user?.id),
    staleTime: 5 * 60_000,
    retry: false,
    queryFn: () => {
      if (!conn) throw new Error("Conexão não selecionada");
      return readOutcomes({ data: { connectionId: conn.id } });
    },
  });
  const selectedOutcomes = useMemo(() => outcomeChoice ?? (outcomes.data ?? [])
    .filter(option => /^(cliente respondeu|respondeu|resposta recebida|resposta do cliente)$/i.test(option.label.trim()))
    .map(option => option.id), [outcomeChoice, outcomes.data]);
  // The period applies to completed contacts, independently of the deal creation date.
  const deals = useMemo(() => applyFilters(data?.deals ?? [], { ...filters, from: undefined, to: undefined }),
    [data?.deals, filters]);
  const report = useMemo(() => {
    if (!ready || coverage.isLoading || (coverage.data?.firstAt && history.isLoading)) return undefined;
    return touchpointReport({ deals, activities, events: history.data ?? [],
      ...(anyAdvance ? { stageId: undefined, advanceStages: stages } : { stageId: stage?.id }),
      coverageStart: history.isSuccess ? coverage.data?.firstAt : undefined, from, to, fetchedAt,
      responseOutcomes: new Set(selectedOutcomes) });
  }, [ready, stage, deals, activities, history.data, history.isSuccess, history.isLoading, coverage.data?.firstAt,
    coverage.isLoading, from, to, fetchedAt, selectedOutcomes, anyAdvance, stages]);
  const audit = useMemo(() => {
    if (!report) return [];
    const attributed = report.rows.flatMap(row => [
      ...row.responses.map(entry => ({ ...entry, kind: "Primeira resposta", label: "Contato " + row.number })),
      ...row.bookings.map(entry => ({ ...entry, kind: "Primeiro " + resultName, label: "Contato " + row.number })),
    ]);
    const exceptions = [
      ...report.unknownResponses.map(entry => ({ ...entry, kind: "Resposta", label: "Sem atribuição" })),
      ...report.unknownBookings.map(entry => ({ ...entry, kind: resultName, label: "Sem atribuição" })),
      ...report.outsideWindow.map(entry => ({ ...entry, kind: "Fora da janela", label: "Fora da base" })),
    ];
    const search = dealSearch.trim().toLowerCase().replace(/^#/, "");
    return [...attributed, ...exceptions].filter(entry =>
      (detail === "all" || entry.label === detail) &&
      (!search || String(entry.deal.id) === search || entry.deal.title.toLowerCase().includes(search)))
      .sort((a, b) => a.deal.id - b.deal.id || (a.at ?? 0) - (b.at ?? 0));
  }, [report, detail, dealSearch, resultName]);
  const lastPage = Math.max(0, Math.ceil(audit.length / 15) - 1);
  const index = Math.min(page, lastPage);
  const responseReady = selectedOutcomes.length > 0 && activities.some(activity => activity.outcomeId !== undefined);

  const { total, positions, average, distribution } = lastContactStats(report?.rows ?? []);
  return <Panel title={summary ? "Contatos até " + (isBooking ? "o agendamento" : anyAdvance ? "o avanço" : "a etapa escolhida") : "Eficiência por touchpoint"} action={<Button variant="outline" size="sm" aria-expanded={open}
    onClick={() => setOpen(!open)}>{open ? "Recolher" : "Ver eficiência por contato"}</Button>}>
    {summary && <div className="mb-4 flex flex-wrap items-end gap-x-6 gap-y-2">
      <div className="min-w-0 max-w-full">
        <MetricValue value={average === null ? "—" : average.toLocaleString("pt-BR", { maximumFractionDigits: 1, minimumFractionDigits: 1 })} />
        <p className="text-sm text-muted-foreground">posição média do último contato antes do resultado</p>
      </div>
      <p className="max-w-xl text-xs text-muted-foreground">{cached || (stage && !report) ? "Consultando atividades e histórico…" :
        average !== null ? `${num(total)} negócios com atribuição comprovada. Se o último contato foi o Contato 3, ele contribui com 3 para a média. Período dos contatos: ${from.split("-").reverse().join("/")} a ${to.split("-").reverse().join("/")}, com janela de ${FOLLOW_UP_DAYS} dias.` :
        "Ainda não há resultados com histórico suficiente no recorte. Abra a análise para conferir a etapa e a cobertura."}</p>
    </div>}
    <p className="text-sm text-muted-foreground">Qual contato da sequência comercial recebe uma resposta e qual antecede o avanço do negócio?</p>
    {open && <div className="mt-4 space-y-5">
      <div className="flex flex-wrap items-end gap-3 rounded-lg border bg-muted/25 p-3">
        <label className="grid gap-1 text-xs font-medium">Contatos concluídos de
          <Input type="date" value={from} onChange={event => { setFrom(event.target.value); setPage(0); }} />
        </label>
        <label className="grid gap-1 text-xs font-medium">Até
          <Input type="date" value={to} onChange={event => { setTo(event.target.value); setPage(0); }} />
        </label>
        <label className="grid min-w-0 flex-1 gap-1 text-xs font-medium">Resultado a analisar
          <Select value={anyAdvance ? "advance" : stage ? String(stage.id) : ""} onValueChange={value => { setStageChoice(value === "advance" ? "advance" : Number(value)); setPage(0); }}>
            <SelectTrigger aria-label="Resultado a analisar" className="max-w-full"><SelectValue placeholder="Escolha uma etapa ou avanço" /></SelectTrigger>
            <SelectContent><SelectItem value="advance">Qualquer avanço no funil</SelectItem>{stages.map(item => <SelectItem key={item.id} value={String(item.id)}>{item.name}</SelectItem>)}</SelectContent>
          </Select>
        </label>
        <span className="text-xs font-medium">Janela: {FOLLOW_UP_DAYS} dias após o primeiro contato de cada posição</span>
      </div>
      <details className="rounded-lg border p-3">
        <summary className="cursor-pointer text-sm font-medium">Resultados que confirmam a resposta do cliente ({selectedOutcomes.length} selecionados)</summary>
        <p className="my-2 text-xs text-muted-foreground">Selecione somente resultados que confirmem que o cliente respondeu. A resposta é vinculada à atividade que contém esse resultado. Mensagens externas não estão disponíveis nesta fonte.</p>
        {outcomes.isLoading && <p className="text-sm">Consultando resultados cadastrados no Pipedrive…</p>}
        {outcomes.isError && <p className="text-sm text-muted-foreground">O Pipedrive não disponibilizou o catálogo de resultados. As respostas ficam sem atribuição. <Button size="sm" variant="outline" onClick={() => void outcomes.refetch()}>Tentar novamente</Button></p>}
        <div className="grid gap-2 sm:grid-cols-2">
          {outcomes.data?.map(option => <label key={option.id} className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={selectedOutcomes.includes(option.id)} onChange={event => setOutcomeChoice(
              event.target.checked ? [...selectedOutcomes, option.id] : selectedOutcomes.filter(id => id !== option.id))} />
            {option.label}
          </label>)}
        </div>
      </details>
      {!valid ? <p role="alert" className="text-sm text-destructive">Escolha um período válido.</p>
        : !stage && !anyAdvance ? <p className="text-sm">Escolha a etapa desejada ou qualquer avanço no funil.</p>
        : !report ? <p role="status" className="text-sm">Aguardando a leitura completa das atividades e do histórico…</p>
        : <>
          {(!conn?.webhook_id || !coverage.data?.firstAt || history.isError) && <p className="rounded-lg border p-3 text-sm">
            Histórico de etapas indisponível. As entradas sem comprovação ficam sem atribuição. Confira a coleta em <Link to="/conexoes" className="underline">Conexões</Link>.
          </p>}
          {!responseReady && <p className="text-sm text-muted-foreground">Taxa de resposta indisponível até identificar resultados que comprovem uma resposta.</p>}
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-lg border p-4"><p className="text-xs text-muted-foreground">Negócios com {resultName} atribuído</p><strong className="text-2xl tabular-nums">{num(total)}</strong></div>
            <div className="rounded-lg border p-4"><p className="text-xs text-muted-foreground">Primeiras respostas atribuídas</p><strong className="text-2xl tabular-nums">{responseReady ? num(report.rows.reduce((sum, row) => sum + row.responses.length, 0)) : "—"}</strong></div>
            <div className="rounded-lg border p-4"><p className="text-xs text-muted-foreground">Ainda na janela de observação</p><strong className="text-2xl tabular-nums">{num(report.pending)}</strong></div>
          </div>
          {average !== null && <section className="rounded-lg border bg-muted/25 p-4 space-y-3">
            <h3 className="font-semibold text-sm">Em qual contato ocorreu o resultado?</h3>
            <p className="text-sm"><strong>{num(positions)} (soma das posições) ÷ {num(total)} negócios = {average.toLocaleString("pt-BR", { maximumFractionDigits: 1, minimumFractionDigits: 1 })}.</strong>{" "}Cada negócio conta uma vez pelo número da última atividade concluída antes da mudança de etapa.</p>
            <SimpleTable rows={distribution} cols={[
              { label: "Último contato", cell: row => "Contato " + row.number },
              { label: "Resultados neste contato", cell: row => num(row.attributed), align: "right" },
              { label: "Neste contato ou posterior", cell: row => num(row.atOrAfter), align: "right" },
            ]} />
            <p className="text-xs text-muted-foreground">A última coluna é acumulada: mostra quantos resultados ocorreram nessa posição ou em uma posição posterior. Isso não pressupõe que os contatos anteriores foram concluídos.</p>
          </section>}
          <SimpleTable rows={report.rows} empty="Nenhum contato numerado com sete dias completos de observação neste período." cols={[
            { label: "Touchpoint", cell: row => "Contato " + row.number },
            { label: "Negócios contatados", cell: row => num(row.contacted.size), align: "right" },
            { label: "Primeiras respostas", cell: row => responseReady ? num(row.responses.length) : "—", align: "right" },
            { label: anyAdvance ? "Primeiros avanços" : isBooking ? "Primeiros agendamentos" : "Primeiras entradas", cell: row => num(row.bookings.length), align: "right" },
            { label: "Taxa de resposta registrada", cell: row => responseReady ? pct(row.responses.length / row.contacted.size) : "—", align: "right" },
            { label: "Taxa de " + resultName + " atribuído", cell: row => history.isSuccess ? pct(row.bookings.length / row.contacted.size) : "—", align: "right" },
            { label: "", cell: row => <Button size="sm" variant="outline" onClick={() => { setDetail("Contato " + row.number); setPage(0); }}>Conferir</Button> },
          ]} />
          <div className="rounded-lg border p-4 text-sm space-y-2">
            <h3 className="font-semibold">Sem atribuição e cobertura</h3>
            <p>{num(report.unknownBookings.length)} negócios com {resultName} ou etapa atual correspondente sem atribuição comprovada.</p>
            <p>{num(report.unknownResponses.length)} negócios sem primeira resposta atribuível, incluindo ausência de evidência de resposta.</p>
            <p>{num(report.missingTime)} negócios com contato numerado sem horário de conclusão. {num(report.outsideWindow.length)} resultados fora da base ou janela.</p>
            <p>{num(report.missingHistory)} negócios contatados sem cobertura histórica desde a criação. Podem existir entradas anteriores que não aparecem na coleta.</p>
            {anyAdvance && <p className="text-xs text-muted-foreground">Conta o primeiro avanço após um contato concluído, da etapa anterior para uma etapa posterior no mesmo funil. Retrocessos e trocas de funil não contam.</p>}
            <p className="text-xs text-muted-foreground">Histórico disponível desde {coverage.data?.firstAt ? dateTime(Date.parse(coverage.data.firstAt)) : "data desconhecida"}. Fuso: Brasília (America/Sao_Paulo). Os filtros atuais da conta se aplicam, com período próprio pela conclusão do contato. Cada linha conta negócios únicos. Somente contatos numerados identificados no tipo ou assunto. Os resultados são associados ao contato registrado e não demonstram causalidade.</p>
          </div>
          <section className="space-y-3 border-t pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">Conferir evidências no Pipedrive</h3>
              <Input className="max-w-52" placeholder="ID ou nome do negócio" aria-label="Buscar negócio nas evidências"
                value={dealSearch} onChange={event => { setDealSearch(event.target.value); setPage(0); }} />
              <Select value={detail} onValueChange={value => { setDetail(value); setPage(0); }}>
                <SelectTrigger aria-label="Filtrar evidências" className="w-48"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos os resultados</SelectItem><SelectItem value="Sem atribuição">Sem atribuição</SelectItem><SelectItem value="Fora da base">Fora da base</SelectItem>
                  {report.rows.map(row => <SelectItem key={row.number} value={"Contato " + row.number}>Contato {row.number}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <SimpleTable rows={audit.slice(index * 15, (index + 1) * 15)} empty="Não há registros para este filtro." cols={[
              { label: "Negócio", cell: entry => <ExtLink href={dealUrl(data?.companyDomain, entry.deal.id)}>#{entry.deal.id} · {entry.deal.title}</ExtLink> },
              { label: "Resultado", cell: entry => entry.kind },
              { label: "Atribuição", cell: entry => entry.label },
              { label: "Atividade", cell: entry => entry.contact ? "#" + entry.contact.activity.id + " · " + entry.contact.activity.subject : "—" },
              { label: "Conclusão", cell: entry => dateTime(entry.contact?.at) },
              { label: "Posição do contato", cell: entry => entry.contact ? num(entry.contact.number) : "—", align: "right" },
              { label: "Atividades registradas antes", cell: entry => entry.contactCount === undefined ? "—" : num(entry.contactCount), align: "right" },
              { label: "Hora do resultado", cell: entry => dateTime(entry.at) },
              { label: "Evidência / motivo", cell: entry => entry.reason ?? (entry.kind === "Primeira resposta" ? "Resultado confirmado na atividade" : "Mudança de etapa após a última atividade") },
            ]} />
            {lastPage > 0 && <div className="flex flex-wrap items-center gap-2 text-xs">
              <Button size="sm" variant="outline" disabled={index === 0} onClick={() => setPage(index - 1)}>Anterior</Button>
              <span>Página {index + 1} de {lastPage + 1}</span>
              <Button size="sm" variant="outline" disabled={index === lastPage} onClick={() => setPage(index + 1)}>Próxima</Button>
            </div>}
          </section>
        </>}
    </div>}
  </Panel>;
}

export function TouchpointOverview() {
  const { conn, data } = useDataset();
  const query = useActivitiesData(conn?.id, Boolean(conn?.webhook_id && !data?.partialSince));
  if (!conn?.webhook_id) return <Panel title="Contatos até o agendamento">
    <MetricValue value="—" />
    <p className="text-sm text-muted-foreground">Ative o histórico de etapas em <Link to="/conexoes" className="underline">Conexões</Link> para calcular a média de contatos por agendamento.</p>
  </Panel>;
  if (query.error) return <Panel title="Contatos até o agendamento">
    <p className="text-sm text-muted-foreground">Não foi possível obter as atividades.</p>
    <Button size="sm" variant="outline" onClick={() => void query.refetch()}>Tentar novamente</Button>
  </Panel>;
  if (!query.data) return <Panel title="Contatos até o agendamento">
    <p role="status" className="text-sm text-muted-foreground">Carregando atividades para calcular a média…</p>
  </Panel>;
  return <TouchpointReport activities={query.data.activities} fetchedAt={query.data.fetchedAt} cached={query.isPlaceholderData} summary />;
}
