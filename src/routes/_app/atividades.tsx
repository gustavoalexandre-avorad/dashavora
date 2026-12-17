import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useState } from "react";
import { loadDataset, saveDataset } from "@/lib/dataset-store";
import { useAuth } from "@/hooks/useAuth";
import { getActivities, type Activity } from "@/lib/activities.functions";
import { activitySummary } from "@/lib/activity-metrics";
import { DataGate } from "@/components/app/DataGate";
import { ActivityAgendaReport } from "@/components/app/ActivityAgendaReport";
import { useDataset } from "@/components/app/data";
import { KpiCard, PageHeader, SimpleTable } from "@/components/app/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { num, pct } from "@/lib/metrics";
import { exportReport } from "@/lib/report-engine";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
export const Route = createFileRoute("/_app/atividades")({
  head: () => ({
    meta: [
      { title: "Atividades e SLA — Dash Ávora" },
      {
        name: "description",
        content: "Atividades registradas, atrasos e disciplina comercial da clínica.",
      },
      { property: "og:title", content: "Atividades e SLA — Dash Ávora" },
      { property: "og:description", content: "Atividades registradas e acompanhamento comercial." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Page,
});
function Page() {
  return (
    <>
      <PageHeader title="Atividades e SLA" />
      <DataGate>{(ds) => <Activities key={ds.conn?.id} />}</DataGate>
    </>
  );
}
function Activities() {
  const { user } = useAuth();
  const ds = useDataset(),
    read = useServerFn(getActivities);
  const conn = ds.conn?.id;
  const [page, setPage] = useState(0),
    [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search, 300);
  type ActivityData = { activities: Activity[]; fetchedAt: string };
  const userId = user?.id;
  // Last complete read kept on this device: shown at once while the live read refreshes it.
  const [stored, setStored] = useState<ActivityData | undefined>();
  useEffect(() => {
    if (!userId || !conn) return;
    let active = true;
    void loadDataset<ActivityData>(userId, `activities:${conn}`).then((data) => { if (active) setStored(data); });
    return () => { active = false; };
  }, [userId, conn]);
  const q = useQuery<ActivityData>({
    queryKey: ["activities", conn, userId],
    enabled: !!conn && !!userId,
    staleTime: 120000,
    queryFn: async ({ signal }) => {
      if (!conn || !userId) throw new Error("Conexão não selecionada");
      const response = await read({ data: { connectionId: conn } });
      signal.throwIfAborted();
      if (!response.ok) throw new Error(`Leitura falhou [${response.status}]`);
      const data = await response.json() as ActivityData;
      void saveDataset(userId, `activities:${conn}`, data);
      return data;
    },
    placeholderData: () => stored,
  });
  const all = useMemo(() => {
    const ids = new Set(ds.deals.map((d) => d.id));
    return (q.data?.activities ?? []).filter((a) => a.dealId !== null && ids.has(a.dealId));
  }, [ds.deals, q.data?.activities]);
  const items = useMemo(() => all.filter((a) => (!ds.filters.ownerId || a.ownerId === ds.filters.ownerId) && a.subject.toLowerCase().includes(debouncedSearch.toLowerCase())), [all, ds.filters.ownerId, debouncedSearch]);
  const m = useMemo(() => activitySummary(all, q.data?.fetchedAt ?? ""), [all, q.data?.fetchedAt]);
  const noNext = useMemo(() => {
    const next = new Set(all.filter((a) => !a.done && a.due && a.due >= (q.data?.fetchedAt.slice(0, 10) ?? "")).map((a) => a.dealId));
    return ds.deals.filter((d) => d.status === "open" && !next.has(d.id));
  }, [all, ds.deals, q.data?.fetchedAt]);
  if (q.isLoading)
    return <p className="text-sm text-muted-foreground">Carregando atividades registradas…</p>;
  if (q.error)
    return (
      <div className="space-y-3">
        <p role="alert" className="text-sm text-destructive">
          {q.error.message}
        </p>
        <Button variant="outline" onClick={() => q.refetch()}>
          Tentar novamente
        </Button>
      </div>
    );
  if (!q.data) return null;
  return (
    <div className="space-y-5">
      <p className="text-xs text-muted-foreground">
        Atividades vinculadas aos negócios criados no período filtrado; não é período de execução.
        Conclusão não comprova contato efetivo.
      </p>
      {q.isPlaceholderData && (
        <p className="text-xs text-muted-foreground">
          Mostrando a leitura de {new Date(q.data.fetchedAt).toLocaleString("pt-BR")} enquanto busca a versão atual do Pipedrive…
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-4">
        <KpiCard label="Atividades registradas" value={num(m.total)} />
        <KpiCard label="Concluídas" value={num(m.done)} />
        <KpiCard label="Atrasadas hoje" value={num(m.overdue)} />
        <KpiCard label="Concluídas no prazo · datas válidas" value={pct(m.onTimeRate)} />
      </div>
      <ActivityAgendaReport activities={all} fetchedAt={q.data.fetchedAt} />
      <KpiCard
        label="Negócios abertos sem atividade futura registrada"
        value={num(noNext.length)}
      />
      <div className="flex flex-wrap gap-2">
        <Input
          aria-label="Buscar atividades"
          placeholder="Buscar atividade"
          className="max-w-64"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(0);
          }}
        />
        <Button
          variant="outline"
          onClick={() =>
            exportReport(
              [
                ["Atividade", "Tipo", "Criada", "Prevista", "Concluída"],
                ...items.map((a) => [a.subject, a.type, a.created, a.due, a.doneAt]),
              ],
              "atividades",
              "xlsx",
            )
          }
        >
          Exportar XLSX
        </Button>
      </div>
      <SimpleTable
        rows={items.slice(page * 25, (page + 1) * 25)}
        cols={[
          { label: "Atividade", cell: (a) => a.subject },
          {
            label: "Responsável",
            cell: (a) => ds.data?.users.find((u) => u.id === a.ownerId)?.name ?? String(a.ownerId),
          },
          { label: "Tipo", cell: (a) => a.type },
          { label: "Prevista", cell: (a) => a.due ?? "—" },
          {
            label: "Conclusão",
            cell: (a) => a.doneAt?.slice(0, 10) ?? (a.done ? "Sem data registrada" : "Pendente"),
          },
        ]}
      />
      <div className="flex gap-2">
        <Button variant="outline" disabled={!page} onClick={() => setPage(page - 1)}>
          Anterior
        </Button>
        <Button
          variant="outline"
          disabled={(page + 1) * 25 >= items.length}
          onClick={() => setPage(page + 1)}
        >
          Próxima
        </Button>
        <span className="text-xs self-center">
          {items.length} atividades · Página {page + 1}
        </span>
      </div>
    </div>
  );
}
