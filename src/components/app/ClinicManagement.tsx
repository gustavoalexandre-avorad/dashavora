import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { clinicManagement } from "@/lib/clinic-management";
import { localDay } from "@/lib/filter-state";
import { num } from "@/lib/metrics";
import { dealUrl, useDataset } from "./data";
import { ExtLink, KpiCard, Panel, SimpleTable } from "./ui";
import { ClinicAgenda } from "./ClinicAgenda";

const PAGE_SIZE = 10;
const money = (value: number, currency: string) => value.toLocaleString("pt-BR", { style: "currency", currency });

export function ClinicManagement({ onWins, onStages }: { onWins: () => void; onStages: () => void }) {
  const { data, conn, filters } = useDataset();
  const [days, setDays] = useState(7);
  const [page, setPage] = useState({ index: 0, filters });
  const today = localDay(new Date());
  const source = data?.fields.find((field) => field.key === conn?.source_field_key)
    ?? data?.fields.find((field) => field.key === "origin" || field.key === "channel");
  const report = useMemo(() => clinicManagement(data?.deals ?? [], filters, today, days, source?.key),
    [data?.deals, filters, today, days, source?.key]);
  const stages = useMemo(() => new Map(data?.stages.map((stage) => [stage.id, stage.name])), [data?.stages]);
  const lastPage = Math.max(0, Math.ceil(report.attention.length / PAGE_SIZE) - 1);
  const index = page.filters === filters ? Math.min(page.index, lastPage) : 0;
  const invalid = (filters.from && filters.to && filters.from > filters.to)
    || (filters.wonFrom && filters.wonTo && filters.wonFrom > filters.wonTo);
  const singleCurrency = report.amounts.length === 1 ? report.amounts[0] : undefined;
  const previousCurrency = !data?.partialSince && singleCurrency && report.previousAmounts.length === 1 && report.previousAmounts[0]?.key === singleCurrency.key
    ? report.previousAmounts[0] : undefined;
  if (invalid) return <p role="alert" className="text-sm text-destructive">Ajuste as datas dos filtros para consultar a gestão da clínica.</p>;

  return <div className="space-y-5">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 className="text-xl font-semibold tracking-tight">Gestão da clínica</h2>
        <p className="mt-1 text-sm text-muted-foreground">Vendas, captação e negócios que precisam de acompanhamento.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" onClick={onWins}>Conferir ganhos</Button>
        <Button size="sm" variant="outline" onClick={onStages}>Ver entradas por dia</Button>
      </div>
    </div>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <KpiCard featured label="Valor vendido" value={report.amounts.map((row) => money(row.wonValue, row.key)).join(" · ") || "—"} current={singleCurrency?.wonValue} previous={previousCurrency?.wonValue} hint="Valor dos negócios ganhos no recorte" />
      <KpiCard label="Negócios ganhos" value={num(report.wins)} current={report.wins} previous={data?.partialSince ? undefined : report.previousWins} hint={filters.wonFrom || filters.wonTo ? "Pela data do ganho" : "Todo o histórico disponível"} />
      <KpiCard label="Ticket médio" value={report.amounts.map((row) => row.avgTicket === null ? "—" : money(row.avgTicket, row.key)).join(" · ") || "—"} current={singleCurrency?.avgTicket} previous={previousCurrency?.avgTicket} hint="Valor por negócio ganho" />
      <KpiCard label="Negócios criados" value={num(report.leads)} hint="Pelo período de criação" />
    </div>
    <Panel title="Negócios para acompanhar" action={
      <Select value={String(days)} onValueChange={(value) => { setDays(Number(value)); setPage({ index: 0, filters }); }}>
        <SelectTrigger aria-label="Dias sem mudar de etapa" className="w-36"><SelectValue /></SelectTrigger>
        <SelectContent>{[7, 14, 30].map((n) => <SelectItem key={n} value={String(n)}>{n}+ dias na etapa</SelectItem>)}</SelectContent>
      </Select>
    }>
      <p className="mb-3 text-sm text-muted-foreground"><span className="font-semibold text-foreground">{num(report.attention.length)} de {num(report.open)} negócios abertos</span> estão há pelo menos {days} dias na etapa atual. {report.unknownAge > 0 && `${num(report.unknownAge)} sem data de etapa utilizável ficaram fora da fila.`}</p>
      <SimpleTable rows={report.attention.slice(index * PAGE_SIZE, (index + 1) * PAGE_SIZE)} empty="Nenhum negócio aberto atingiu o limite com data de etapa registrada." cols={[
        { label: "Negócio", cell: ({ deal }) => <ExtLink href={dealUrl(data?.companyDomain, deal.id)}>{deal.title}</ExtLink> },
        { label: "Responsável", cell: ({ deal }) => deal.ownerName || "—" },
        { label: "Etapa atual", cell: ({ deal }) => stages.get(deal.stageId) ?? "—" },
        { label: "Dias na etapa", cell: ({ days }) => num(days), align: "right" },
      ]} />
      {lastPage > 0 && <div className="mt-3 flex flex-wrap items-center justify-end gap-2 text-xs text-muted-foreground">
        <span>Página {index + 1} de {lastPage + 1}</span>
        <Button size="sm" variant="outline" disabled={index === 0} onClick={() => setPage({ index: index - 1, filters })}>Anterior</Button>
        <Button size="sm" variant="outline" disabled={index === lastPage} onClick={() => setPage({ index: index + 1, filters })}>Próxima</Button>
      </div>}
    </Panel>
    <ClinicAgenda />
    <div className="grid gap-4 xl:grid-cols-2">
      <Panel title="Quais canais trazem vendas?">
        {source ? <>
          {source.type === "set" && <p className="mb-3 text-xs text-muted-foreground">Um negócio pode aparecer em mais de uma captação.</p>}
          <SimpleTable rows={report.sources} cols={[
            { label: "Captação", cell: (row) => row.source },
            { label: "Ganhos", cell: (row) => num(row.count), align: "right" },
            { label: "Valor vendido", cell: (row) => row.amounts.map((amount) => money(amount.wonValue, amount.key)).join(" · "), align: "right" },
          ]} />
        </> : <p className="text-sm text-muted-foreground">O campo de captação pode ser configurado em <Link className="underline" to="/conexoes">Conexões</Link>.</p>}
      </Panel>
      <Panel title="Por que os negócios foram perdidos?">
        <p className="mb-3 text-sm text-muted-foreground">Motivos registrados nos negócios criados no período que estão perdidos hoje.</p>
        <SimpleTable rows={report.losses} cols={[
          { label: "Motivo", cell: (row) => row.key },
          { label: "Negócios", cell: (row) => num(row.total), align: "right" },
        ]} />
      </Panel>
    </div>
  </div>;
}
