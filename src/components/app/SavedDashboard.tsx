import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { listReports } from "@/lib/reports.functions";
import { reportSchema, dimensions, aggregateReport, formatMetric } from "@/lib/report-engine";
import { applyFilters } from "@/lib/metrics";
import { useAuth } from "@/hooks/useAuth";
import { useDataset, usePipedrive } from "./data";
import { HBar } from "./ui";
export function SavedDashboard() {
  const ds = useDataset(),
    { user } = useAuth(),
    list = useServerFn(listReports);
  const org = ds.ws.data?.activeOrgId,
    connection = ds.conn?.id;
  const query = useQuery({
    queryKey: ["reports", org, connection, user?.id],
    queryFn: () => {
      if (!org || !connection) throw new Error("Selecione uma clínica");
      return list({ data: { organizationId: org, connectionId: connection } });
    },
    enabled: !!org && !!connection,
    staleTime: 60_000,
  });
  if (!ds.data) return null;
  return (
    <section className="space-y-4">
      <div className="flex justify-between items-center">
        <h2 className="text-sm font-semibold">Relatórios do dashboard</h2>
        <Link to="/construtor" className="text-xs text-primary">
          Personalizar →
        </Link>
      </div>
      {query.error && <p className="text-sm text-destructive">{query.error.message}</p>}
      <div className="grid gap-4 lg:grid-cols-2">
        {(query.data ?? []).filter((r) => r.on_dashboard).map((r) => <SavedReportCard key={r.id} report={r} />)}
      </div>
      {!query.isLoading && !query.data?.some((r) => r.on_dashboard) && (
        <p className="text-xs text-muted-foreground">
          Nenhum relatório personalizado no dashboard.
        </p>
      )}
    </section>
  );
}

function SavedReportCard({ report }: { report: Awaited<ReturnType<typeof listReports>>[number] }) {
  const ds = useDataset();
  const parsed = reportSchema.safeParse(report.config);
  const config = parsed.success ? parsed.data : null;
  // A global provider filter scopes every panel; otherwise a saved card uses its own saved reference.
  const filterId = ds.filters.pipedriveFilterId ?? config?.filters?.pipedriveFilterId;
  const separate = !!filterId && filterId !== ds.filters.pipedriveFilterId;
  const query = usePipedrive(ds.conn?.id, separate, filterId);
  const data = separate ? query.data : ds.data;
  if (!config) return null;
  if (!data) return <article className="rounded-lg border bg-card p-4"><h3 className="text-sm font-medium mb-3">{report.name}</h3><p role={query.error ? "alert" : "status"} className="text-xs text-muted-foreground">{query.error?.message ?? "Carregando relatório…"}</p></article>;
  const dims = dimensions(data);
  const row = dims.find((d) => d.id === config.dimension);
  const col = dims.find((d) => d.id === config.column);
  if (!row) return null;
  const filters = config.filters ?? ds.filters;
  const deals = applyFilters(data.deals, filters);
  const groups = aggregateReport(deals, row, col, filters, [config.metric]).sort((a, b) => (b.values[config.metric] ?? 0) - (a.values[config.metric] ?? 0));
  return <article className="rounded-lg border bg-card p-4">
    <h3 className="text-sm font-medium mb-3">{report.name}</h3>
    {query.error && separate && <p role="alert" className="text-xs text-destructive">{query.error.message}</p>}
    <p className="text-xs text-muted-foreground mb-3">Criação: {config.filters?.from ?? "início"} a {config.filters?.to ?? "hoje"} · {deals.length} negócios únicos</p>
    <HBar data={groups.slice(0, 8).map((g) => ({ label: col ? `${g.label} · ${g.columnLabel}` : g.label, value: g.values[config.metric] }))} dataKey="value" nameKey="label" formatter={(v) => formatMetric(config.metric, v)} height={240} />
  </article>;
}
