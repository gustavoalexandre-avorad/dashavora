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
  const [channel, setChannel] = useState<string>();
  const ready = connected && Boolean(source && scheduledId && attendedId && scheduledId !== attendedId);
  const coverage = useStageCoverage(connectionId, open && ready);
  const first = coverage.data?.firstAt;
  const earliest = from ? new Date(`${from}T00:00:00Z`) : undefined;
  if (earliest) earliest.setUTCDate(earliest.getUTCDate() - 1);
  const historyFrom = earliest && Number.isFinite(earliest.getTime()) ? earliest.toISOString().slice(0, 10) : undefined;
  const history = useStageHistory(connectionId, open && ready && Boolean(first), historyFrom);
  const result = open && source && scheduledId && attendedId && first && history.data
    ? historicalFunnel(leads, history.data, scheduledId, attendedId, source.key, first) : undefined;
  const selectedChannel = result?.rows.find((row) => row.source === channel) ?? result?.rows[0];
  const transitions = selectedChannel ? [
    { name: "Lead → Agendado", base: selectedChannel.leads, next: selectedChannel.scheduled },
    { name: "Agendado → Compareceu", base: selectedChannel.scheduled, next: selectedChannel.attended },
    { name: "Compareceu → Ganho", base: selectedChannel.attended, next: selectedChannel.won },
  ] : [];
  return <Panel title="Funil histórico por captação">
    <p className="mb-3 text-sm text-muted-foreground">Acompanha a mesma safra de negócios criados no período. As passagens por Agendado e Compareceu precisam aparecer em ordem no histórico. O ganho é contado após o comparecimento.</p>
    {!ready ? <p className="text-sm">Configure a captação, duas etapas distintas e a coleta de eventos em <Link className="underline" to="/conexoes">Conexões</Link>.</p>
      : !open ? <Button variant="outline" onClick={() => setOpen(true)}>Carregar funil histórico</Button>
      : coverage.isError || history.isError ? <p role="alert" className="text-sm">Falha ao carregar o funil. <Button size="sm" variant="outline" onClick={() => void (coverage.isError ? coverage.refetch() : history.refetch())}>Tentar novamente</Button></p>
      : coverage.isLoading || history.isLoading ? <p role="status" className="text-sm">Carregando eventos…</p>
      : !first ? <p className="text-sm">A conexão ainda não recebeu eventos.</p>
      : result && <>
        <p className="mb-2 text-xs text-muted-foreground">Primeiro evento em {new Date(first).toLocaleString("pt-BR")}. {num(result.excluded)} negócios ficaram fora da cobertura conhecida. Os eventos são acompanhados até a última atualização disponível.</p>
        <p className="mb-2 text-xs text-muted-foreground">O gráfico acompanha os mesmos negócios desde a criação. As barras comparam cada etapa com o total inicial. As porcentagens comparam uma etapa com a anterior.</p>
        {source?.type === "set" && <p className="mb-2 text-xs text-muted-foreground">Um negócio pode aparecer em mais de uma captação.</p>}
        {selectedChannel && <section className="my-4 space-y-3 rounded-md border bg-muted/20 p-4" aria-label="Gráfico de conversão por etapa">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">Conversão por etapa</h3>
            <label className="flex items-center gap-2 text-xs">Captação
              <select className="max-w-48 rounded-md border bg-background px-2 py-1.5 text-sm" value={selectedChannel.source} onChange={(event) => setChannel(event.target.value)}>
                {result.rows.map((row) => <option key={row.source} value={row.source}>{row.source}</option>)}
              </select>
            </label>
          </div>
          <ol className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              { label: "Negócios criados", value: selectedChannel.leads, color: "var(--report-volume)" },
              { label: "Agendaram", value: selectedChannel.scheduled, color: "var(--report-scheduled)" },
              { label: "Compareceram", value: selectedChannel.attended, color: "var(--report-attended)" },
              { label: "Fecharam a venda", value: selectedChannel.won, color: "var(--report-sales)" },
            ].map(({ label, value, color }, index) => {
              const step = transitions[index - 1];
              return <li key={label} className="flex min-w-0 flex-col rounded-xl border bg-card p-3">
                <span className="text-sm font-medium">{label}</span>
                <strong className="my-2 text-2xl tabular-nums">{num(value)}</strong>
                <div aria-hidden className="mt-auto flex h-16 items-end rounded-md bg-muted">
                  <div className="w-full rounded-md" style={{ height: (selectedChannel.leads ? value / selectedChannel.leads * 100 : 0) + "%", backgroundColor: color }} />
                </div>
                <span className="mt-2 text-xs text-muted-foreground">{!step ? "Ponto de partida" : step.base ? pct(value / step.base) + " da etapa anterior" : "Sem base para comparar"}</span>
              </li>;
            })}
          </ol>
        </section>}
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
