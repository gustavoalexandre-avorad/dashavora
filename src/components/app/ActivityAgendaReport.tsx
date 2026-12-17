import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { activityAgenda, ACTIVITY_AGENDA_DAYS, BOOKING_WINDOW_DAYS } from "@/lib/activity-agenda";
import type { Activity } from "@/lib/activities.functions";
import { localDay } from "@/lib/filter-state";
import { num, pct } from "@/lib/metrics";
import { Button } from "@/components/ui/button";
import { dealUrl, useDataset } from "./data";
import { ExtLink, Panel, SimpleTable } from "./ui";
import { useStageCoverage, useStageHistory } from "./use-stage-history";

const formatDate = (value: number) => new Date(value).toLocaleString("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
});

export function ActivityAgendaReport({ activities, fetchedAt }: { activities: Activity[]; fetchedAt: string }) {
  const { deals, conn, data } = useDataset();
  const [open, setOpen] = useState(false);
  const [selection, setSelection] = useState<string>();
  const [page, setPage] = useState(0);
  const stage = data?.stages.find((item) => item.id === conn?.scheduled_stage_id);
  const ready = Boolean(conn?.webhook_id && stage);
  const enabled = open && ready && !data?.partialSince;
  const coverage = useStageCoverage(conn?.id, enabled);
  const first = coverage.data?.firstAt;
  const start = new Date(Date.parse(fetchedAt) - ACTIVITY_AGENDA_DAYS * 86_400_000);
  const history = useStageHistory(conn?.id, enabled && Boolean(first), localDay(start), localDay(new Date(fetchedAt)), stage?.id);
  const rows = useMemo(() => {
    if (!enabled || !first || !stage || !history.data) return [];
    return activityAgenda(deals, activities, history.data, stage.id, first, fetchedAt);
  }, [enabled, first, stage, history.data, deals, activities, fetchedAt]);
  const selected = rows.find((row) => row.type === selection);
  const failed = coverage.isError ? coverage : history.isError ? history : undefined;
  const lastPage = Math.max(0, Math.ceil((selected?.booked.length ?? 0) / 10) - 1);
  const currentPage = Math.min(page, lastPage);

  return <Panel title="Quais atividades costumam vir antes de um agendamento?" action={
    <Button size="sm" variant="outline" aria-expanded={open} onClick={() => setOpen(!open)}>
      {open ? "Recolher" : "Ver análise"}
    </Button>
  }>
    <p className="text-sm text-muted-foreground">
      Compare os tipos de atividade pelo número de negócios que entraram na etapa de agendamento até {BOOKING_WINDOW_DAYS} dias depois.
    </p>
    {open && <div className="mt-4 space-y-4">
      {!ready ? <p className="text-sm">Configure a etapa de agendamento e ative o histórico de etapas em <Link className="underline" to="/conexoes">Conexões</Link>.</p>
        : data?.partialSince ? <p role="status" className="text-sm">Aguardando a leitura completa dos negócios.</p>
        : failed ? <div role="alert" className="flex flex-wrap items-center gap-2 text-sm">
          Não foi possível carregar o histórico. <Button size="sm" variant="outline" onClick={() => void failed.refetch()}>Tentar novamente</Button>
        </div>
        : coverage.isLoading || history.isLoading ? <p role="status" className="text-sm">Carregando histórico de agendamentos…</p>
        : !first ? <p className="text-sm">A conexão ainda não tem histórico de mudanças de etapa.</p>
        : <>
          <p className="text-xs text-muted-foreground">
            Negócios do recorte atual criados nos últimos {ACTIVITY_AGENDA_DAYS} dias, a partir do primeiro evento registrado.
            Conta a primeira atividade concluída de cada tipo por negócio antes da primeira entrada registrada em {stage?.name}, com {BOOKING_WINDOW_DAYS} dias completos de observação.
            Um negócio pode aparecer em mais de um tipo. A sequência de registros indica associação.
          </p>
          <SimpleTable rows={rows} empty="Ainda não há atividades com data válida e tempo suficiente para observar o agendamento." cols={[
            { label: "Tipo de atividade", cell: (row) => row.type },
            { label: "Negócios observados", cell: (row) => num(row.total), align: "right" },
            { label: "Agendaram em até 7 dias", cell: (row) => `${num(row.booked.length)} de ${num(row.total)} (${pct(row.booked.length / row.total)})`, align: "right" },
            { label: "Negócios", cell: (row) => <Button size="sm" variant="outline" disabled={!row.booked.length}
              aria-label={`Ver agendamentos após ${row.type}`} aria-pressed={row.type === selection}
              onClick={() => { setSelection(row.type === selection ? undefined : row.type); setPage(0); }}>Ver lista</Button> },
          ]} />
          {selected && <section aria-label={`Agendamentos após ${selected.type}`} className="space-y-3 border-t pt-3">
            <h3 className="text-sm font-semibold">Agendamentos após {selected.type}</h3>
            <SimpleTable rows={selected.booked.slice(currentPage * 10, (currentPage + 1) * 10)} cols={[
              { label: "Negócio", cell: ({ deal }) => <ExtLink href={dealUrl(data?.companyDomain, deal.id)}>{deal.title}</ExtLink> },
              { label: "Atividade concluída", cell: (row) => formatDate(row.activityAt) },
              { label: "Entrada na etapa", cell: (row) => formatDate(row.bookedAt) },
            ]} />
            {lastPage > 0 && <div className="flex flex-wrap items-center gap-2 text-xs">
              <Button size="sm" variant="outline" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Anterior</Button>
              <span>Página {currentPage + 1} de {lastPage + 1}</span>
              <Button size="sm" variant="outline" disabled={currentPage === lastPage} onClick={() => setPage(currentPage + 1)}>Próxima</Button>
            </div>}
          </section>}
        </>}
    </div>}
  </Panel>;
}
