import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { agendaDays } from "@/lib/clinic-agenda";
import { localDay } from "@/lib/filter-state";
import { applyFilters, num } from "@/lib/metrics";
import { recordedStageEntries } from "@/lib/stage-history";
import { dealUrl, useDataset } from "./data";
import { ExtLink, Panel, SimpleTable } from "./ui";
import { useStageCoverage, useStageHistory } from "./use-stage-history";

const dayLabel = (day: string) => day.split("-").reverse().join("/");
const DETAIL_PAGE_SIZE = 10;

export function ClinicAgenda() {
  const { data, conn, filters } = useDataset();
  const [open, setOpen] = useState(false);
  const [days, setDays] = useState(7);
  const [selection, setSelection] = useState<{ day: string; stage: "scheduled" | "attended"; page: number }>();
  const now = new Date();
  const to = localDay(now);
  now.setDate(now.getDate() - days + 1);
  const from = localDay(now);
  const stages = data?.stages;
  const scheduled = stages?.find((stage) => stage.id === conn?.scheduled_stage_id);
  const attended = stages?.find((stage) => stage.id === conn?.attended_stage_id);
  const ready = Boolean(conn?.webhook_id && scheduled && attended && scheduled.id !== attended.id);
  const inPipeline = (stage: typeof scheduled) => !filters.pipelineId || stage?.pipelineId === filters.pipelineId;
  const useScheduled = Boolean(scheduled && inPipeline(scheduled));
  const useAttended = Boolean(attended && inPipeline(attended));
  const enabled = open && ready && !data?.partialSince && (useScheduled || useAttended);
  const coverage = useStageCoverage(conn?.id, enabled);
  const first = coverage.data?.firstAt;
  const scheduleHistory = useStageHistory(conn?.id, enabled && Boolean(first) && useScheduled, from, to, scheduled?.id);
  const attendanceHistory = useStageHistory(conn?.id, enabled && Boolean(first) && useAttended, from, to, attended?.id);
  const loading = coverage.isLoading || scheduleHistory.isLoading || attendanceHistory.isLoading;
  const failed = coverage.isError ? coverage : useScheduled && scheduleHistory.isError ? scheduleHistory
    : useAttended && attendanceHistory.isError ? attendanceHistory : undefined;
  const rows = useMemo(() => {
    if (!open || !data || !first) return [];
    const deals = applyFilters(data.deals, { ...filters, stageId: undefined, pipelineId: undefined, status: undefined, from: undefined, to: undefined });
    return agendaDays(
      recordedStageEntries(scheduleHistory.data ?? [], deals, data.stages, { pipelineId: filters.pipelineId }, from, to),
      recordedStageEntries(attendanceHistory.data ?? [], deals, data.stages, { pipelineId: filters.pipelineId }, from, to),
      from, to, first,
    );
  }, [open, data, first, filters, scheduleHistory.data, attendanceHistory.data, from, to]);
  const totals = rows.reduce((acc, row) => ({ scheduled: acc.scheduled + row.scheduled.length, attended: acc.attended + row.attended.length }), { scheduled: 0, attended: 0 });
  const peak = Math.max(1, ...rows.flatMap((row) => [row.scheduled.length, row.attended.length]));
  const selected = selection ? rows.find((row) => row.day === selection.day)?.[selection.stage] : undefined;
  const detailLastPage = Math.max(0, Math.ceil((selected?.length ?? 0) / DETAIL_PAGE_SIZE) - 1);
  const detailPage = Math.min(selection?.page ?? 0, detailLastPage);
  const last = coverage.data?.lastReceivedAt;
  const stale = last && Date.now() - Date.parse(last) >= 48 * 3_600_000;

  return <Panel title="Agendamentos e comparecimentos" action={open && ready ? (
    <Select value={String(days)} onValueChange={(value) => { setDays(Number(value)); setSelection(undefined); }}>
      <SelectTrigger className="w-36" aria-label="Período da agenda"><SelectValue /></SelectTrigger>
      <SelectContent>{[7, 14, 30].map((n) => <SelectItem key={n} value={String(n)}>Últimos {n} dias</SelectItem>)}</SelectContent>
    </Select>
  ) : undefined}>
    <p className="mb-3 text-sm text-muted-foreground">Entradas registradas nas etapas mapeadas, pelo dia da mudança. Reentradas contam separadamente. O responsável é o atual no Pipedrive.</p>
    {!ready ? <p className="text-sm">Mapeie duas etapas distintas e ative a coleta de eventos em <Link className="underline" to="/conexoes">Conexões</Link>.</p>
      : !open ? <Button variant="outline" size="sm" onClick={() => setOpen(true)}>Carregar agenda comercial</Button>
      : !useScheduled && !useAttended ? <p className="text-sm">As etapas configuradas pertencem a outro pipeline.</p>
      : data?.partialSince ? <p role="status" className="text-sm">Aguardando a leitura completa dos negócios para cruzar com os eventos.</p>
      : failed ? <p role="alert" className="text-sm">Falha ao carregar os eventos. <Button size="sm" variant="outline" onClick={() => void failed.refetch()}>Tentar novamente</Button></p>
      : loading ? <p role="status" className="text-sm">Carregando a agenda comercial…</p>
      : !first ? <p className="text-sm">Não há eventos recebidos para comprovar a cobertura.</p>
      : !rows.length ? <p className="text-sm">O período escolhido está fora da cobertura conhecida.</p>
      : <>
        {(useScheduled !== useAttended) && <p className="mb-2 text-xs text-muted-foreground">O pipeline selecionado contém apenas uma das etapas mapeadas.</p>}
        {rows.at(-1)?.day !== from && <p className="mb-2 text-xs text-muted-foreground">Mostrando a partir de {dayLabel(rows.at(-1)!.day)}. Os dias anteriores ficam fora da cobertura conhecida.</p>}
        {stale && <p role="status" className="mb-2 text-xs text-muted-foreground">Há pelo menos 48 horas sem novos eventos. Os números podem estar desatualizados.</p>}
        {coverage.data?.firstAt && <p className="mb-3 text-xs text-muted-foreground">Primeiro evento em {new Date(coverage.data.firstAt).toLocaleString("pt-BR")}. Um dia parcial começa nesse horário.</p>}
        <div className="mb-3 flex flex-wrap gap-2 text-sm">
          {useScheduled && <span className="rounded-md bg-muted px-3 py-2"><strong>{num(totals.scheduled)}</strong> entradas em {scheduled?.name}</span>}
          {useAttended && <span className="rounded-md bg-muted px-3 py-2"><strong>{num(totals.attended)}</strong> entradas em {attended?.name}</span>}
        </div>
        <SimpleTable rows={rows} cols={[
          { label: "Dia", cell: (row) => `${dayLabel(row.day)}${row.partial ? " · parcial" : ""}` },
          ...(["scheduled", "attended"] as const).filter((stage) => stage === "scheduled" ? useScheduled : useAttended).map((stage) => ({
            label: stage === "scheduled" ? scheduled?.name ?? "Agendado" : attended?.name ?? "Compareceu",
            cell: (row: (typeof rows)[number]) => <button type="button" onClick={() => setSelection({ day: row.day, stage, page: 0 })}
              aria-label={`Ver ${row[stage].length} entradas em ${stage === "scheduled" ? scheduled?.name : attended?.name} em ${dayLabel(row.day)}`}
              aria-pressed={selection?.day === row.day && selection.stage === stage}
              className="flex w-full min-w-20 items-center gap-2 rounded p-1 hover:bg-accent aria-pressed:bg-accent">
              <span className="w-6 text-right tabular-nums">{num(row[stage].length)}</span>
              <span aria-hidden="true" className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                <span className={`block h-full rounded-full ${stage === "scheduled" ? "bg-[var(--report-scheduled)]" : "bg-[var(--report-attended)]"}`} style={{ width: `${row[stage].length / peak * 100}%` }} />
              </span>
            </button>,
          })),
        ]} />
        {selection && selected && <div className="mt-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">{dayLabel(selection.day)} · {selection.stage === "scheduled" ? scheduled?.name : attended?.name}</h3>
            <Button variant="ghost" size="sm" onClick={() => setSelection(undefined)}>Fechar detalhe</Button>
          </div>
            <SimpleTable rows={selected.slice(detailPage * DETAIL_PAGE_SIZE, (detailPage + 1) * DETAIL_PAGE_SIZE)} empty="Nenhuma entrada registrada para este dia e etapa." cols={[
              { label: "Negócio", cell: (deal) => <ExtLink href={dealUrl(data?.companyDomain, deal.id)}>{deal.title}</ExtLink> },
              { label: "Responsável", cell: (deal) => deal.ownerName || "—" },
              { label: "Hora", cell: (deal) => deal.stageChangeTime?.slice(11, 16) || "—" },
            ]} />
          {detailLastPage > 0 && <div className="flex flex-wrap items-center justify-end gap-2 text-xs text-muted-foreground">
            <span>Página {detailPage + 1} de {detailLastPage + 1}</span>
            <Button variant="outline" size="sm" disabled={detailPage === 0} onClick={() => setSelection({ ...selection, page: detailPage - 1 })}>Anterior</Button>
            <Button variant="outline" size="sm" disabled={detailPage === detailLastPage} onClick={() => setSelection({ ...selection, page: detailPage + 1 })}>Próxima</Button>
          </div>}
        </div>}
      </>}
  </Panel>;
}
