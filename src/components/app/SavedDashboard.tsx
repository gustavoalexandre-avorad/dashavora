import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { listReports } from "@/lib/reports.functions";
import { reportSchema, dimensions, aggregateReport, formatMetric } from "@/lib/report-engine";
import { applyFilters } from "@/lib/metrics";
import { useAuth } from "@/hooks/useAuth";
import { useDataset } from "./data";
import { HBar } from "./ui";
import { useMemo } from "react";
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
  const models = useMemo(() => {
    if (!ds.data) return [];
    const data = ds.data;
    const dims = dimensions(data);
    return (query.data ?? []).filter((r) => r.on_dashboard).flatMap((r) => {
      const parsed = reportSchema.safeParse(r.config);
      if (!parsed.success) return [];
      const c = parsed.data;
      const row = dims.find((d) => d.id === c.dimension);
      const col = dims.find((d) => d.id === c.column);
      if (!row) return [];
      const deals = applyFilters(data.deals, c.filters ?? ds.filters);
      const groups = aggregateReport(deals, row, col, c.filters ?? ds.filters, [c.metric]).sort((a, b) => (b.values[c.metric] ?? 0) - (a.values[c.metric] ?? 0));
      return [{ r, c, col, deals, groups }];
    });
  }, [ds.data, ds.filters, query.data]);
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
        {models.map(({ r, c, col, deals, groups }) => {
            return (
              <article className="rounded-lg border bg-card p-4" key={r.id}>
                <h3 className="text-sm font-medium mb-3">{r.name}</h3>
                <p className="text-xs text-muted-foreground mb-3">
                  Criação: {c.filters?.from ?? "início"} a {c.filters?.to ?? "hoje"} ·{" "}
                  {deals.length} negócios únicos
                </p>
                <HBar
                  data={groups
                    .slice(0, 8)
                    .map((g) => ({
                      label: col ? `${g.label} · ${g.columnLabel}` : g.label,
                      value: g.values[c.metric],
                    }))}
                  dataKey="value"
                  nameKey="label"
                  formatter={(v) => formatMetric(c.metric, v)}
                  height={240}
                />
              </article>
            );
          })}
      </div>
      {!query.isLoading && !query.data?.some((r) => r.on_dashboard) && (
        <p className="text-xs text-muted-foreground">
          Nenhum relatório personalizado no dashboard.
        </p>
      )}
    </section>
  );
}
