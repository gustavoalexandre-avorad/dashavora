import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { historicalFunnel } from "@/lib/historical-funnel";
import { num, pct, type Deal } from "@/lib/metrics";
import { Panel, SimpleTable } from "./ui";
import { useStageCoverage, useStageHistory } from "./use-stage-history";

export function HistoricalFunnel({ connectionId, connected, leads, from, scheduledId, attendedId, source }: {
  connectionId?: string | undefined;
  connected: boolean;
  leads: Deal[];
  from?: string | undefined;
  scheduledId?: number | undefined;
  attendedId?: number | undefined;
  source?: { key: string; name: string; type: string } | undefined;
}) {
  const [open, setOpen] = useState(false);
  const ready = connected && Boolean(source && scheduledId && attendedId && scheduledId !== attendedId);
  const coverage = useStageCoverage(connectionId, open && ready);
  const first = coverage.data?.firstAt;
  const earliest = from ? new Date(`${from}T00:00:00Z`) : undefined;
  if (earliest) earliest.setUTCDate(earliest.getUTCDate() - 1);
  const historyFrom = earliest && Number.isFinite(earliest.getTime()) ? earliest.toISOString().slice(0, 10) : undefined;
  const history = useStageHistory(connectionId, open && ready && Boolean(first), historyFrom);
  const result = open && source && scheduledId && attendedId && first && history.data
    ? historicalFunnel(leads, history.data, scheduledId, attendedId, source.key, first) : undefined;
  return <Panel title="Funil histórico por captação">
    <p className="mb-3 text-sm text-muted-foreground">Acompanha a mesma safra de negócios criados no período. As passagens por Agendado e Compareceu precisam aparecer em ordem no histórico. O ganho é contado após o comparecimento.</p>
    {!ready ? <p className="text-sm">Configure a captação, duas etapas distintas e a coleta de eventos em <Link className="underline" to="/conexoes">Conexões</Link>.</p>
      : !open ? <Button variant="outline" onClick={() => setOpen(true)}>Carregar funil histórico</Button>
      : coverage.isError || history.isError ? <p role="alert" className="text-sm">Falha ao carregar o funil. <Button size="sm" variant="outline" onClick={() => void (coverage.isError ? coverage.refetch() : history.refetch())}>Tentar novamente</Button></p>
      : coverage.isLoading || history.isLoading ? <p role="status" className="text-sm">Carregando eventos…</p>
      : !first ? <p className="text-sm">A conexão ainda não recebeu eventos.</p>
      : result && <>
        <p className="mb-2 text-xs text-muted-foreground">Primeiro evento em {new Date(first).toLocaleString("pt-BR")}. {num(result.excluded)} negócios ficaram fora da cobertura conhecida. Os eventos são acompanhados até a última atualização disponível.</p>
        <p className="mb-2 text-xs text-muted-foreground">A safra usa o pipeline e a captação atuais dos negócios. O denominador inclui todos os status e etapas atuais.</p>
        {source?.type === "set" && <p className="mb-2 text-xs text-muted-foreground">Um negócio pode aparecer em mais de uma captação.</p>}
        <SimpleTable rows={result.rows} empty="Nenhum negócio da safra está no intervalo de cobertura conhecida." cols={[
          { label: "Captação", cell: (row) => row.source },
          { label: "Leads", cell: (row) => num(row.leads), align: "right" },
          { label: "Agendados", cell: (row) => num(row.scheduled), align: "right" },
          { label: "Compareceram", cell: (row) => num(row.attended), align: "right" },
          { label: "Ganhos após comparecimento", cell: (row) => num(row.won), align: "right" },
          { label: "Conversão da safra", cell: (row) => pct(row.won / row.leads), align: "right" },
        ]} />
      </>}
  </Panel>;
}
