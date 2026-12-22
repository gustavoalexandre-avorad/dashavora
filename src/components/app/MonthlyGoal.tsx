import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { useAuth } from "@/hooks/useAuth";
import { getMonthlyGoal, saveMonthlyGoal } from "@/lib/monthly-goal.functions";
import { monthlySales, salesDay } from "@/lib/monthly-goal";
import { brl, num, pct } from "@/lib/metrics";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { useDataset, usePipedrive } from "./data";
import { KpiCard, Panel } from "./ui";

function useGoal(organizationId: string | null | undefined, connectionId: string | undefined, month: string) {
  const read = useServerFn(getMonthlyGoal);
  const userId = useAuth().user?.id;
  return useQuery({
    queryKey: ["monthly-goal", organizationId, connectionId, month, userId],
    enabled: Boolean(organizationId && connectionId && userId && /^\d{4}-(0[1-9]|1[0-2])$/.test(month)),
    queryFn: () => {
      if (!organizationId || !connectionId) throw new Error("Selecione uma conexão.");
      return read({ data: { organizationId, connectionId, month } });
    },
    staleTime: 30_000,
  });
}

export function MonthlyGoalSettings({ organizationId, connectionId, canEdit }: {
  organizationId: string; connectionId: string; canEdit: boolean;
}) {
  const [month, setMonth] = useState(() => salesDay(new Date()).slice(0, 7));
  const query = useGoal(organizationId, connectionId, month);
  const [draft, setDraft] = useState<{ month: string; amount: string }>();
  const amount = draft?.month === month ? draft.amount : query.data?.amount?.toString() ?? "";
  const write = useServerFn(saveMonthlyGoal);
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const valid = /^\d{4}-(0[1-9]|1[0-2])$/.test(month) && Number(amount) >= 0.01 && Number(amount) <= 1e9;
  async function save(value: number | null) {
    if (busy || !canEdit) return;
    setBusy(true);
    try {
      await write({ data: { organizationId, connectionId, month, amount: value } });
      await qc.invalidateQueries({ queryKey: ["monthly-goal", organizationId, connectionId, month] });
      setDraft(undefined);
      toast.success(value === null ? "Meta removida." : "Meta mensal salva.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar a meta.");
    } finally { setBusy(false); }
  }
  return <Panel title="Metas comerciais">
    <p className="mb-4 text-sm text-muted-foreground">Defina o valor de vendas a fechar em cada mês nesta conexão. A meta fica visível aos usuários da clínica com acesso ao painel.</p>
    <div className="flex flex-wrap items-end gap-3">
      <label className="grid gap-1 text-sm font-medium">Mês
        <Input aria-label="Mês da meta" type="month" value={month} disabled={busy} onChange={event => { setMonth(event.target.value); setDraft(undefined); }} />
      </label>
      <label className="grid min-w-0 gap-1 text-sm font-medium">Meta de vendas (R$)
        <Input aria-label="Meta de vendas em reais" value={amount} type="number" min="0.01" max="1000000000" step="0.01" placeholder="Ex.: 100000"
          disabled={!canEdit || busy || query.isLoading || query.isError} onChange={event => setDraft({ month, amount: event.target.value })} />
      </label>
      {canEdit && <><Button disabled={busy || query.isLoading || query.isError || !valid} onClick={() => void save(Number(amount))}>{busy ? "Salvando…" : "Salvar meta"}</Button>
        {query.data?.amount != null && <Button variant="outline" disabled={busy} onClick={() => void save(null)}>Remover meta</Button>}</>}
    </div>
    {query.isError && <p role="alert" className="mt-3 text-sm text-destructive">Não foi possível consultar as metas.</p>}
    {!canEdit && <p className="mt-3 text-xs text-muted-foreground">Proprietários e gerentes podem editar metas.</p>}
  </Panel>;
}

export function MonthlyGoalOverview() {
  const { ws, conn, data, filters } = useDataset();
  const today = salesDay(new Date());
  const month = today.slice(0, 7);
  const query = useGoal(ws.data?.activeOrgId, conn?.id, month);
  // A monthly clinic goal uses all won deals on this connection, independent of dashboard filters.
  const separate = Boolean(query.data?.amount && filters.pipedriveFilterId);
  const full = usePipedrive(conn?.id, separate);
  const source = separate ? full.data : data;
  const goal = query.data;
  const canEdit = Boolean(ws.data?.platformAdmin || ws.data?.role === "owner" || ws.data?.role === "manager");
  const monthLabel = new Date(month + "-15T12:00:00Z").toLocaleDateString("pt-BR", { month: "long", year: "numeric", timeZone: "America/Sao_Paulo" });
  return <Panel title={"Meta de vendas · " + monthLabel} action={canEdit && <Link to="/configuracoes" className="text-sm font-medium text-primary hover:underline">Configurar meta →</Link>}>
    {query.isLoading ? <p role="status" className="text-sm text-muted-foreground">Carregando meta mensal…</p>
      : query.isError ? <p role="alert" className="text-sm text-destructive">Não foi possível carregar a meta. <Button size="sm" variant="outline" onClick={() => void query.refetch()}>Tentar novamente</Button></p>
      : !goal || goal.amount === null ? <p className="text-sm text-muted-foreground">Ainda não há uma meta para este mês. {canEdit ? "Configure em Configurações." : "Peça ao gerente da clínica para definir a meta."}</p>
      : !source || source.partialSince || source.truncated ? <p role="status" className="text-sm text-muted-foreground">Meta: {brl(goal.amount)}. Aguardando leitura completa das vendas para calcular o progresso.</p>
      : <GoalProgress goal={goal as typeof goal & { amount: number }} deals={source.deals} today={today} />}
  </Panel>;
}

function GoalProgress({ goal, deals, today }: {
  goal: NonNullable<Awaited<ReturnType<typeof getMonthlyGoal>>> & { amount: number };
  deals: NonNullable<ReturnType<typeof useDataset>["data"]>["deals"]; today: string;
}) {
  const metrics = monthlySales(deals, goal, today);
  const progress = metrics.ratio ?? 0;
  const [year, month] = goal.month.split("-").map(Number);
  const daysRemaining = Math.max(0, new Date(Date.UTC(year!, month!, 0)).getUTCDate() - Number(today.slice(-2)) + 1);
  return <div className="space-y-4">
    <div className="grid gap-3 sm:grid-cols-3">
      <KpiCard label="Já vendido no mês" value={brl(metrics.sold)} hint={num(metrics.wins) + " negócios ganhos"} />
      <KpiCard label="Meta mensal" value={brl(goal.amount)} />
      <KpiCard label="Falta vender" value={brl(metrics.remaining ?? 0)} hint={progress >= 1 ? "Meta atingida" : daysRemaining + " dias corridos restantes, incluindo hoje"} />
    </div>
    <div className="space-y-1.5">
      <div className="flex justify-between gap-2 text-sm"><span>{progress >= 1 ? "Meta atingida" : "Progresso"}</span><strong className="tabular-nums">{pct(progress)}</strong></div>
      <div role="progressbar" aria-label="Progresso da meta de vendas" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(Math.min(100, Math.max(0, progress * 100)))} className="h-3 overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full bg-[var(--report-sales)]" style={{ width: Math.min(100, Math.max(0, progress * 100)) + "%" }} />
      </div>
    </div>
    <p className="text-xs text-muted-foreground">Vendas em reais pela data do ganho neste mês, em toda a conexão. {metrics.otherCurrency > 0 && `${num(metrics.otherCurrency)} ganhos em outras moedas excluídos. `}{metrics.missingDate > 0 && `${num(metrics.missingDate)} negócios ganhos sem data válida na base. `}O valor vendido não representa recebimento.</p>
  </div>;
}
