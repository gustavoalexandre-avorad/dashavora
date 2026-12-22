import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { applyFilters, num, type Deal } from "@/lib/metrics";
import { clinicManagement, dealCurrency } from "@/lib/clinic-management";
import { salesDay } from "@/lib/monthly-goal";
import { dealUrl, useDataset } from "./data";
import { ExtLink, KpiCard, Panel, Ranking, SimpleTable } from "./ui";
import { useActivitiesData } from "./use-activities-data";

const money = (amount: number, currency: string) => amount.toLocaleString("pt-BR", { style: "currency", currency });
const amountLabel = (deals: readonly Deal[]) => {
  const amounts = new Map<string, number>();
  for (const deal of deals) {
    const code = dealCurrency(deal.currency);
    amounts.set(code, (amounts.get(code) ?? 0) + (Number.isFinite(deal.value) ? deal.value : 0));
  }
  return [...amounts].map(([code, amount]) => money(amount, code)).join(" · ") || money(0, "BRL");
};

function useOpenDeals() {
  const { data, filters } = useDataset();
  return useMemo(() => applyFilters(data?.deals ?? [], { ...filters, from: undefined, to: undefined, status: "open" }),
    [data?.deals, filters]);
}

export function ClinicPriorities() {
  const { data, conn } = useDataset();
  const openDeals = useOpenDeals();
  const activities = useActivitiesData(conn?.id, Boolean(data && !data.partialSince && !data.truncated));
  const [filter, setFilter] = useState("all");
  const [page, setPage] = useState(0);
  const today = salesDay(new Date());
  const result = useMemo(() => {
    const overdue = new Set<number>(), next = new Set<number>();
    for (const activity of activities.data?.activities ?? []) {
      if (activity.done || activity.dealId === null || !activity.due) continue;
      if (activity.due.slice(0, 10) < today) overdue.add(activity.dealId);
      else next.add(activity.dealId);
    }
    const stalled = new Map(clinicManagement(openDeals, {}, today, 7).attention.map(item => [item.deal.id, item.days]));
    const rows = openDeals.map(deal => ({
      deal, overdue: overdue.has(deal.id), noNext: !next.has(deal.id), days: stalled.get(deal.id),
    })).filter(row => row.overdue || row.noNext || row.days !== undefined)
      .sort((a, b) => Number(b.overdue) - Number(a.overdue) || (b.days ?? 0) - (a.days ?? 0) || a.deal.id - b.deal.id);
    return { rows, overdue: rows.filter(row => row.overdue).length, noNext: rows.filter(row => row.noNext).length,
      stalled: rows.filter(row => row.days !== undefined).length };
  }, [openDeals, activities.data, today]);
  const selected = result.rows.filter(row => filter === "all" || (filter === "overdue" ? row.overdue : filter === "next" ? row.noNext : row.days !== undefined));
  const stageNames = new Map(data?.stages.map(stage => [stage.id, stage.name]));
  const lastPage = Math.max(0, Math.ceil(selected.length / 10) - 1);
  const index = Math.min(page, lastPage);
  return <Panel title="O que precisa de atenção hoje?" action={<Link to="/atividades" className="text-sm font-medium text-primary hover:underline">Ver atividades →</Link>}>
    {data?.partialSince || data?.truncated || activities.isPlaceholderData || activities.isLoading || activities.isError || !activities.data ?
      <p role="status" className="text-sm text-muted-foreground">{activities.error ? "Não foi possível carregar as atividades." : "Aguardando a leitura completa dos negócios e atividades."} {activities.error && <Button size="sm" variant="outline" onClick={() => void activities.refetch()}>Tentar novamente</Button>}</p>
      : <div className="space-y-4">
        <p className="text-sm"><strong>{num(result.rows.length)} negócios abertos</strong> precisam de atenção no recorte atual. Um negócio pode ter mais de um motivo.</p>
        <div className="grid gap-3 sm:grid-cols-3">
          {[{ id: "overdue", label: "Atividade atrasada", value: result.overdue }, { id: "next", label: "Sem próxima atividade", value: result.noNext }, { id: "stalled", label: "7+ dias na mesma etapa", value: result.stalled }].map(item =>
            <button type="button" key={item.id} className="min-w-0 rounded-lg text-left focus-visible:outline-2 focus-visible:outline-ring"
              aria-pressed={filter === item.id} onClick={() => { setFilter(filter === item.id ? "all" : item.id); setPage(0); }}>
              <KpiCard label={item.label} value={num(item.value)} hint={filter === item.id ? "Selecionado · clique para limpar" : "Clique para ver os negócios"} />
            </button>)}
        </div>
        <SimpleTable rows={selected.slice(index * 10, (index + 1) * 10)} empty="Nenhum negócio com este alerta." cols={[
          { label: "Negócio", cell: ({ deal }) => <ExtLink href={dealUrl(data?.companyDomain, deal.id)}>{deal.title}</ExtLink> },
          { label: "Responsável", cell: ({ deal }) => deal.ownerName || "Sem responsável" },
          { label: "Etapa", cell: ({ deal }) => stageNames.get(deal.stageId) ?? "—" },
          { label: "Motivo", cell: row => <div className="flex flex-wrap gap-1">
            {row.overdue && <span className="rounded border border-destructive/30 bg-destructive/5 px-2 py-1 text-xs text-destructive">Atividade atrasada</span>}
            {row.noNext && <span className="rounded bg-muted px-2 py-1 text-xs">Sem próxima atividade</span>}
            {row.days !== undefined && <span className="rounded bg-muted px-2 py-1 text-xs">{row.days} dias na etapa</span>}
          </div> },
        ]} />
        {lastPage > 0 && <div className="flex flex-wrap items-center justify-end gap-2 text-xs">
          <span>Página {index + 1} de {lastPage + 1}</span>
          <Button size="sm" variant="outline" disabled={index === 0} onClick={() => setPage(index - 1)}>Anterior</Button>
          <Button size="sm" variant="outline" disabled={index === lastPage} onClick={() => setPage(index + 1)}>Próxima</Button>
        </div>}
        <p className="text-xs text-muted-foreground">Considera negócios atualmente abertos, inclusive criados antes do período selecionado. Próxima atividade significa tarefa pendente com data de hoje ou futura.</p>
      </div>}
  </Panel>;
}

export function OpenNegotiations() {
  const { data, filters } = useDataset();
  const deals = useOpenDeals();
  const [stage, setStage] = useState("all");
  const [page, setPage] = useState(0);
  const stages = data?.stages.filter(item => !filters.pipelineId || item.pipelineId === filters.pipelineId) ?? [];
  const selected = deals.filter(deal => stage === "all" || String(deal.stageId) === stage);
  const age = new Map(clinicManagement(selected, {}, salesDay(new Date()), 0).attention.map(item => [item.deal.id, item.days]));
  const ordered = [...selected].sort((a, b) => (age.get(b.id) ?? -1) - (age.get(a.id) ?? -1) || a.id - b.id);
  const ownerGroups = new Map<number, Deal[]>();
  for (const deal of selected) {
    const list = ownerGroups.get(deal.ownerId) ?? [];
    list.push(deal);
    ownerGroups.set(deal.ownerId, list);
  }
  const owners = [...ownerGroups.values()].sort((a, b) => b.length - a.length);
  const lastPage = Math.max(0, Math.ceil(ordered.length / 10) - 1);
  const index = Math.min(lastPage, page);
  return <Panel title="Quanto temos em negociação?" action={<Select value={stage} onValueChange={value => { setStage(value); setPage(0); }}>
    <SelectTrigger aria-label="Etapa das negociações" className="max-w-56"><SelectValue /></SelectTrigger>
    <SelectContent><SelectItem value="all">Todas as etapas abertas</SelectItem>{stages.map(item => <SelectItem key={item.id} value={String(item.id)}>{item.name}</SelectItem>)}</SelectContent>
  </Select>}>
    {data?.partialSince || data?.truncated ? <p role="status" className="text-sm text-muted-foreground">Aguardando leitura completa dos negócios.</p> : <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <KpiCard label="Valor em aberto" value={amountLabel(selected)} hint="Valor cadastrado nos negócios abertos" />
        <KpiCard label="Negócios abertos" value={num(selected.length)} />
        <KpiCard label="7+ dias na mesma etapa" value={num(selected.filter(deal => (age.get(deal.id) ?? -1) >= 7).length)} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Negócios por responsável">
          <Ranking items={owners.map(group => ({ name: group[0]?.ownerName || "Sem responsável", value: group.length }))} />
        </Panel>
        <Panel title="Valor em aberto por responsável">
          <SimpleTable rows={owners} cols={[
            { label: "Responsável", cell: group => group[0]?.ownerName || "Sem responsável" },
            { label: "Negócios", cell: group => num(group.length), align: "right" },
            { label: "Valor", cell: group => amountLabel(group), align: "right" },
          ]} />
        </Panel>
      </div>
      <SimpleTable rows={ordered.slice(index * 10, (index + 1) * 10)} empty="Nenhum negócio aberto nesta etapa." cols={[
        { label: "Negócio", cell: deal => <ExtLink href={dealUrl(data?.companyDomain, deal.id)}>{deal.title}</ExtLink> },
        { label: "Etapa", cell: deal => stages.find(item => item.id === deal.stageId)?.name ?? "—" },
        { label: "Responsável", cell: deal => deal.ownerName || "Sem responsável" },
        { label: "Valor", cell: deal => money(deal.value, dealCurrency(deal.currency)), align: "right" },
        { label: "Dias na etapa", cell: deal => age.has(deal.id) ? num(age.get(deal.id)!) : "—", align: "right" },
      ]} />
      {lastPage > 0 && <div className="flex flex-wrap items-center justify-end gap-2 text-xs">
        <span>Página {index + 1} de {lastPage + 1}</span>
        <Button size="sm" variant="outline" disabled={index === 0} onClick={() => setPage(index - 1)}>Anterior</Button>
        <Button size="sm" variant="outline" disabled={index === lastPage} onClick={() => setPage(index + 1)}>Próxima</Button>
      </div>}
      <p className="text-xs text-muted-foreground">Escolha a etapa de propostas para ver somente os orçamentos em negociação. Os valores são potenciais, e moedas diferentes aparecem separadas. Registros sem data válida aparecem sem dias na etapa.</p>
    </div>}
  </Panel>;
}
