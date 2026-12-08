import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { dealsForBasis } from "@/lib/crc-funnel";
import { applyFilters, groupBy, num } from "@/lib/metrics";
import { matchesWonPeriod } from "@/lib/semantic-metrics";
import { dealUrl, useDataset, useFilters } from "./data";
import { ExtLink, KpiCard, Panel, SimpleTable } from "./ui";

const PAGE_SIZE = 25;
const formatDay = (value?: string | null) =>
  value && Number.isFinite(Date.parse(value.replace(" ", "T"))) ? value.slice(0, 10).split("-").reverse().join("/") : "—";
const currencyCode = (value?: string) => value && /^[A-Z]{3}$/.test(value) ? value : "BRL";
const money = (amount: number, currency: string) => amount.toLocaleString("pt-BR", { style: "currency", currency });

export function DashboardPeriodReport({ mode }: { mode: "won" | "stage" }) {
  const { data } = useDataset();
  const { filters, setFilters } = useFilters();
  const [stagePeriod, setStagePeriod] = useState<{ from?: string | undefined; to?: string | undefined }>({});
  const [pagination, setPagination] = useState({ filters, page: 0 });
  const isWon = mode === "won";
  const from = isWon ? filters.wonFrom : stagePeriod.from;
  const to = isWon ? filters.wonTo : stagePeriod.to;
  const invalid = Boolean(from && to && from > to);

  const setPage = (page: number) => setPagination({ filters, page });

  function setPeriod(nextFrom?: string, nextTo?: string) {
    setPage(0);
    if (isWon) setFilters({ ...filters, wonFrom: nextFrom, wonTo: nextTo });
    else setStagePeriod({ from: nextFrom, to: nextTo });
  }

  const rows = useMemo(() => {
    if (!data || invalid) return [];
    const base = applyFilters(data.deals, {
      ...filters,
      from: undefined,
      to: undefined,
      status: isWon ? "won" : filters.status,
    });
    const matching = isWon
      ? base.filter((deal) => matchesWonPeriod(deal, { wonFrom: from, wonTo: to }))
      : dealsForBasis(base, "stageChange", from, to);
    return matching.sort((a, b) => {
      const aDate = isWon ? a.wonTime : a.stageChangeTime;
      const bDate = isWon ? b.wonTime : b.stageChangeTime;
      return (bDate ?? "").localeCompare(aDate ?? "") || a.id - b.id;
    });
  }, [data, filters, from, to, invalid, isWon]);
  const stages = useMemo(() => new Map(data?.stages.map((stage) => [stage.id, stage.name])), [data?.stages]);
  const currencies = useMemo(() => isWon ? groupBy(rows, (deal) => currencyCode(deal.currency)) : [], [isWon, rows]);
  const lastPage = Math.max(0, Math.ceil(rows.length / PAGE_SIZE) - 1);
  const currentPage = pagination.filters === filters ? Math.min(pagination.page, lastPage) : 0;

  return (
    <div className="space-y-4">
      <Panel title={isWon ? "Período de ganho" : "Data de entrada na etapa"}>
        <p className="mb-3 text-sm text-muted-foreground">
          {isWon ? "Negócios ganhos, de qualquer data de criação. Preencha as datas para restringir o período de ganho."
            : "Escolha uma etapa na barra de filtros. A data corresponde à última mudança registrada no Pipedrive para a etapa atual."}
        </p>
        <div className="flex flex-wrap items-end gap-2">
          <label className="grid min-w-0 flex-[1_1_7.5rem] gap-1 text-xs font-medium sm:max-w-40">De
            <Input className="min-w-0 px-2" type="date" value={from ?? ""} onChange={(event) => setPeriod(event.target.value || undefined, to)} />
          </label>
          <label className="grid min-w-0 flex-[1_1_7.5rem] gap-1 text-xs font-medium sm:max-w-40">Até
            <Input className="min-w-0 px-2" type="date" value={to ?? ""} onChange={(event) => setPeriod(from, event.target.value || undefined)} />
          </label>
          {(from || to) && <Button variant="ghost" onClick={() => setPeriod()}>Limpar período</Button>}
        </div>
        {invalid && <p role="alert" className="mt-2 text-sm text-destructive">A data final deve ser igual ou posterior à inicial.</p>}
      </Panel>
      {!invalid && <>
        {isWon && <div className="grid gap-3 sm:grid-cols-3">
          <KpiCard label="Negócios ganhos" value={num(rows.length)} hint={from || to ? "No período selecionado" : "Sem período de ganho"} />
          <KpiCard label="Valor vendido" value={currencies.length ? currencies.map(({ key, wonValue }) => money(wonValue, key)).join(" · ") : "—"} hint="Valor comercial dos negócios" />
          <KpiCard label="Ticket médio" value={currencies.filter(({ avgTicket }) => avgTicket !== null).map(({ key, avgTicket }) => money(avgTicket ?? 0, key)).join(" · ") || "—"} hint="Por negócio ganho" />
        </div>}
        <Panel title={isWon ? "Negócios ganhos" : "Negócios por data de entrada"} action={<span className="text-xs text-muted-foreground">{num(rows.length)} negócios</span>}>
          <SimpleTable
            rows={rows.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE)}
            empty={isWon ? "Nenhum negócio ganho para os filtros selecionados." : "Nenhum negócio com entrada registrada para os filtros selecionados."}
            cols={[
              { label: "Negócio", cell: (deal) => <div className="min-w-36 max-w-80 whitespace-normal break-words"><ExtLink href={dealUrl(data?.companyDomain, deal.id)}>{deal.title}</ExtLink></div> },
              { label: "Etapa atual", cell: (deal) => stages.get(deal.stageId) ?? "—" },
              { label: "Responsável", cell: (deal) => deal.ownerName || "—" },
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
      </>}
    </div>
  );
}
