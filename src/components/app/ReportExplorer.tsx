import { useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BarChart3,
  Table2,
  TrendingUp,
  LayoutGrid,
  Download,
  Save,
  Copy,
  Trash2,
  ChevronLeft,
  ChevronRight,
  AreaChart as AreaIcon,
  Hash,
} from "lucide-react";
import {
  Line,
  LineChart,
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import {
  aggregateReport,
  dimensions,
  formatMetric,
  exportReport,
  reportSchema,
  type ReportConfig,
} from "@/lib/report-engine";
import { METRIC_DEFINITIONS, matchesWonPeriod, semanticMetrics } from "@/lib/semantic-metrics";
import { pctChange, num, type Deal } from "@/lib/metrics";
import { listReports, saveReport, deleteReport } from "@/lib/reports.functions";
import { useAuth } from "@/hooks/useAuth";
import { useDataset, useFilters, dealUrl } from "./data";
import { HBar, SimpleTable, ExtLink, Panel, MetricValue } from "./ui";
import { useSingleFlight } from "@/hooks/use-single-flight";
import { useDebouncedValue } from "@/hooks/use-debounced-value";

export function DealDetails({
  deals,
  title,
  onClose,
}: {
  deals: Deal[];
  title: string;
  onClose: () => void;
}) {
  const ds = useDataset();
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search, 300);
  const [page, setPage] = useState(0);
  const filtered = useMemo(() => {
    const term = debouncedSearch.toLowerCase();
    return deals.filter((d) => `${d.title} ${d.ownerName}`.toLowerCase().includes(term));
  }, [deals, debouncedSearch]);
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="max-w-4xl max-h-[85dvh] overflow-y-auto">
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{num(filtered.length)} negócios · filtros preservados</DialogDescription>
        <Input
          aria-label="Buscar negócios"
          placeholder="Buscar negócio ou responsável"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(0);
          }}
        />
        <SimpleTable
          rows={filtered.slice(page * 25, (page + 1) * 25)}
          cols={[
            {
              label: "Negócio",
              cell: (d) => (
                <ExtLink href={dealUrl(ds.data?.companyDomain, d.id)}>{d.title}</ExtLink>
              ),
            },
            { label: "Responsável", cell: (d) => d.ownerName },
            {
              label: "Status",
              cell: (d) =>
                ({ won: "Ganho", lost: "Perdido", open: "Em aberto", deleted: "Excluído" })[
                  d.status
                ],
            },
            { label: "Criado em", cell: (d) => d.addTime.slice(0, 10) },
          ]}
        />
        <div className="flex justify-between items-center">
          <span className="text-xs text-muted-foreground">
            Página {page + 1} de {Math.max(1, Math.ceil(filtered.length / 25))}
          </span>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="icon"
              aria-label="Página anterior"
              disabled={!page}
              onClick={() => setPage(page - 1)}
            >
              <ChevronLeft />
            </Button>
            <Button
              variant="outline"
              size="icon"
              aria-label="Próxima página"
              disabled={(page + 1) * 25 >= filtered.length}
              onClick={() => setPage(page + 1)}
            >
              <ChevronRight />
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
const initial: ReportConfig = { dimension: "owner", column: "none", metric: "total", view: "bar" };
export function ReportExplorer({
  preset = initial,
  editable = true,
}: {
  preset?: ReportConfig;
  editable?: boolean;
}) {
  const ds = useDataset();
  const { user } = useAuth();
  const { filters, setFilters } = useFilters();
  const [config, setConfig] = useState<ReportConfig>(preset);
  const [id, setId] = useState<string>();
  const [name, setName] = useState("Meu relatório");
  const [shared, setShared] = useState(false);
  const [pinned, setPinned] = useState(false);
  const { busy, run } = useSingleFlight();
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<{ title: string; deals: Deal[] } | null>(null);
  const [search, setSearch] = useState("");
  const groupSearch = useDebouncedValue(search, 300);
  const [ascending, setAscending] = useState(false);
  const [page, setPage] = useState(0);
  const [columnPage, setColumnPage] = useState(0);
  const list = useServerFn(listReports),
    save = useServerFn(saveReport),
    remove = useServerFn(deleteReport),
    qc = useQueryClient();
  const org = ds.ws.data?.activeOrgId,
    connection = ds.conn?.id;
  const query = useQuery({
    queryKey: ["reports", org, connection, user?.id],
    queryFn: () => {
      if (!org || !connection) throw new Error("Selecione uma clínica");
      return list({ data: { organizationId: org, connectionId: connection } });
    },
    enabled: editable && !!org && !!connection,
    staleTime: 60_000,
  });
  const dims = useMemo(() => (ds.data ? dimensions(ds.data) : []), [ds.data]);
  const row = dims.find((d) => d.id === config.dimension) ?? dims[0];
  const column = dims.find((d) => d.id === config.column);
  const metric = METRIC_DEFINITIONS.find((m) => m.id === config.metric);
  const rows = useMemo(
    () => (row ? aggregateReport(ds.deals, row, column, filters, [config.metric]) : []),
    [ds.deals, row, column, filters, config.metric],
  );
  const prev = useMemo(
    () =>
      row
        ? new Map(
            aggregateReport(ds.prevDeals, row, column, ds.prevFilters, [config.metric]).map((r) => [r.key, r.values[config.metric]]),
          )
        : new Map<string, number | null>(),
    [ds.prevDeals, ds.prevFilters, row, column, config.metric],
  );
  const total = useMemo(() => semanticMetrics(ds.deals, filters, [config.metric])[config.metric], [ds.deals, config.metric, filters]);
  const display = useMemo(() => rows
    .filter((r) => `${r.label} ${r.columnLabel}`.toLowerCase().includes(groupSearch.toLowerCase()))
    .sort((a, b) =>
      config.view === "line" || config.view === "area"
        ? a.row.localeCompare(b.row)
        : (ascending ? 1 : -1) *
          ((a.values[config.metric] ?? -Infinity) - (b.values[config.metric] ?? -Infinity)),
    ), [rows, groupSearch, ascending, config.view, config.metric]);
  const cellIndex = useMemo(() => new Map(rows.map((r) => [r.key, r])), [rows]);
  const cols = useMemo(() => [...new Map(rows.map((r) => [r.column, r.columnLabel])).entries()].sort(([a], [b]) => a.localeCompare(b)), [rows]);
  const matrixRows = useMemo(() => [...new Map(rows.map((r) => [r.row, r.label])).entries()], [rows]);
  if (!row || !metric) return null;
  const format = (value: number | null) => formatMetric(config.metric, value);
  const change = (patch: Partial<ReportConfig>) => {
    setConfig({ ...config, ...patch });
    setPage(0);
    setColumnPage(0);
  };
  const views = column
    ? [
        { id: "matrix", label: "Matriz", icon: LayoutGrid },
        { id: "table", label: "Tabela", icon: Table2 },
      ]
    : [
        { id: "bar", label: "Barras", icon: BarChart3 },
        { id: "table", label: "Tabela", icon: Table2 },
        { id: "kpi", label: "Indicador", icon: Hash },
        ...(row.id === "month"
          ? [
              { id: "line", label: "Linhas", icon: TrendingUp },
              { id: "area", label: "Área", icon: AreaIcon },
            ]
          : []),
      ];
  const view = views.some((v) => v.id === config.view) ? config.view : views[0]?.id;
  const sample = (items: Deal[]) =>
    config.metric === "meanSalesDays" || config.metric === "medianSalesDays"
      ? items.filter(
          (d) =>
            matchesWonPeriod(d, filters) &&
            d.wonTime &&
            Number.isFinite(Date.parse(d.wonTime)) &&
            Date.parse(d.wonTime) >= Date.parse(d.addTime),
        ).length
      : config.metric === "avgTicket"
        ? items.filter((d) => matchesWonPeriod(d, filters)).length
        : config.metric === "closeRate"
          ? items.filter((d) => matchesWonPeriod(d, filters) || d.status === "lost").length
          : items.length;
  const exportRows = (): (string | number | null)[][] => [
    [
      row.label,
      ...(column ? [column.label] : []),
      metric.label,
      "Negócios na amostra",
      "Período de criação inicial",
      "Período de criação final",
      "Período de ganho inicial",
      "Período de ganho final",
    ],
    ...display.map((r) => [
      r.label,
      ...(column ? [r.columnLabel] : []),
      r.values[config.metric],
      r.values.total,
      filters.from ?? "",
      filters.to ?? "",
      filters.wonFrom ?? "",
      filters.wonTo ?? "",
    ]),
    [
      "Total único",
      ...(column ? [""] : []),
      total,
      ds.deals.length,
      filters.from ?? "",
      filters.to ?? "",
      filters.wonFrom ?? "",
      filters.wonTo ?? "",
    ],
  ];
  const doSave = () => run(async () => {
    if (!org || !connection) return;
    setError("");
    try {
      const r = await save({
        data: {
          id,
          organizationId: org,
          connectionId: connection,
          name,
          shared,
          onDashboard: pinned,
          config: { ...config, filters },
        },
      });
      setId(r.id);
      await qc.invalidateQueries({ queryKey: ["reports"] });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível salvar");
    }
  });
  const chart = display.map((r) => ({ name: r.label, value: r.values[config.metric] }));
  return (
    <div className="space-y-5">
      {editable && (
        <>
          <div className="flex flex-wrap gap-2 items-center">
            <Input
              aria-label="Nome do relatório"
              className="max-w-72"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <Button onClick={doSave} disabled={busy || !name.trim()}>
              <Save className="h-4 w-4" />
              {id ? "Atualizar" : "Salvar"}
            </Button>
            <Button
              variant="outline"
              title="Duplicar relatório"
              aria-label="Duplicar relatório"
              onClick={() => {
                setId(undefined);
                setName(`${name} (cópia)`);
                setShared(false);
              }}
            >
              <Copy className="h-4 w-4" />
            </Button>
            <label className="flex items-center gap-2 text-xs">
              <Checkbox checked={pinned} onCheckedChange={(v) => setPinned(v === true)} />
              No dashboard
            </label>
            {["owner", "manager"].includes(ds.ws.data?.role ?? "") && (
              <label className="flex items-center gap-2 text-xs">
                <Checkbox checked={shared} onCheckedChange={(v) => setShared(v === true)} />
                Compartilhar com clínica
              </label>
            )}
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Select
              value={row.id}
              onValueChange={(dimension) => change({ dimension, view: column ? "matrix" : "bar" })}
            >
              <SelectTrigger aria-label="Dimensão das linhas" className="w-60">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {dims.map((d) => (
                  <SelectItem key={d.id} value={d.id}>
                    {d.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={config.column}
              onValueChange={(column) =>
                change({ column, view: column === "none" ? "bar" : "matrix" })
              }
            >
              <SelectTrigger aria-label="Dimensão das colunas" className="w-60">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Sem segunda dimensão</SelectItem>
                {dims
                  .filter((d) => d.id !== row.id)
                  .map((d) => (
                    <SelectItem key={d.id} value={d.id}>
                      {d.label}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
            <Select
              value={config.metric}
              onValueChange={(metric) => change({ metric: metric as ReportConfig["metric"] })}
            >
              <SelectTrigger aria-label="Métrica do relatório" className="w-64">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {METRIC_DEFINITIONS.map((m) => (
                  <SelectItem key={m.id} value={m.id}>
                    {m.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </>
      )}
      <div className="flex flex-wrap justify-between gap-3">
        <div className="flex gap-1">
          {views.map((v) => (
            <Button
              key={v.id}
              variant={view === v.id ? "secondary" : "ghost"}
              size="icon"
              title={v.label}
              aria-label={v.label}
              onClick={() => change({ view: v.id as ReportConfig["view"] })}
            >
              <v.icon className="h-4 w-4" />
            </Button>
          ))}
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => exportReport(exportRows(), name, "csv").catch((e) => setError(String(e)))}
          >
            <Download className="h-4 w-4" />
            CSV
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => exportReport(exportRows(), name, "xlsx").catch((e) => setError(String(e)))}
          >
            <Download className="h-4 w-4" />
            XLSX
          </Button>
        </div>
      </div>
      <div className="border-l-2 border-primary pl-3 text-xs text-muted-foreground">
        <p>{metric.rule}</p>
        <p className="mt-1">Denominador: {metric.denominator} · Período por criação.</p>
        {(row.multi || column?.multi) && (
          <p className="mt-1">
            Grupos sobrepostos. O total considera negócios únicos, não a soma das células.
          </p>
        )}
      </div>
      {view === "bar" && (
        <Panel title={`${metric.label} por ${row.label.toLowerCase()}`}>
          <HBar
            data={chart.filter((r) => r.value !== null).slice(0, 20)}
            dataKey="value"
            nameKey="name"
            formatter={format}
            height={Math.max(240, Math.min(chart.length, 20) * 32)}
          />
        </Panel>
      )}
      {(view === "line" || view === "area") && (
        <Panel title={`${metric.label} por mês de criação`}>
          <ResponsiveContainer className="report-chart" height={300} width="100%" minWidth={0} debounce={80}>
            {view === "line" ? (
              <LineChart data={chart}>
                <CartesianGrid stroke="var(--border)" />
                <XAxis dataKey="name" />
                <YAxis width={85} tickFormatter={format} />
                <Tooltip formatter={(v: number) => format(v)} />
                <Line
                  dataKey="value"
                  name={metric.label}
                  stroke="var(--chart-1)"
                  connectNulls={false}
                />
              </LineChart>
            ) : (
              <AreaChart data={chart}>
                <CartesianGrid stroke="var(--border)" />
                <XAxis dataKey="name" />
                <YAxis width={85} tickFormatter={format} />
                <Tooltip formatter={(v: number) => format(v)} />
                <Area
                  dataKey="value"
                  name={metric.label}
                  stroke="var(--chart-1)"
                  fill="var(--chart-1)"
                  fillOpacity={0.15}
                />
              </AreaChart>
            )}
          </ResponsiveContainer>
        </Panel>
      )}
      {view === "kpi" && (
        <Button
          variant="outline"
          className="h-auto w-full min-w-0 flex-col items-start whitespace-normal p-5 text-left"
          onClick={() => setSelected({ title: metric.label, deals: ds.deals })}
        >
          <span className="text-xs text-muted-foreground">{metric.label}</span>
          <MetricValue value={format(total)} />
          <span className="mt-2 text-xs">{num(ds.deals.length)} negócios únicos</span>
        </Button>
      )}
      {view === "matrix" ? (
        <div className="overflow-x-auto border-y py-4">
          <table className="w-full text-sm">
            <thead>
              <tr>
                <th className="p-2 text-left">
                  {row.label} × {column?.label}
                </th>
                {cols.slice(columnPage * 12, (columnPage + 1) * 12).map(([key, label]) => (
                  <th className="p-2 text-right" key={key}>
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {matrixRows.slice(page * 25, (page + 1) * 25).map(([key, label]) => (
                <tr className="border-t" key={key}>
                  <td className="p-2">{label}</td>
                  {cols.slice(columnPage * 12, (columnPage + 1) * 12).map(([c]) => {
                    const cell = cellIndex.get(JSON.stringify([key, c]));
                    return (
                      <td className="p-2 text-right" key={c}>
                        {cell ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="tabular bg-accent/50"
                            onClick={() =>
                              setSelected({
                                title: `${label} × ${cell.columnLabel}`,
                                deals: cell.deals,
                              })
                            }
                          >
                            {format(cell.values[config.metric])}
                          </Button>
                        ) : (
                          "—"
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
            <span>{matrixRows.length} linhas · {cols.length} colunas · Página {page + 1}</span>
            <div className="flex gap-1">
              <Button variant="outline" size="icon" aria-label="Linhas anteriores" disabled={!page} onClick={() => setPage(page - 1)}><ChevronLeft /></Button>
              <Button variant="outline" size="icon" aria-label="Próximas linhas" disabled={(page + 1) * 25 >= matrixRows.length} onClick={() => setPage(page + 1)}><ChevronRight /></Button>
              <Button variant="outline" size="icon" aria-label="Colunas anteriores" disabled={!columnPage} onClick={() => setColumnPage(columnPage - 1)}><ChevronLeft /></Button>
              <Button variant="outline" size="icon" aria-label="Próximas colunas" disabled={(columnPage + 1) * 12 >= cols.length} onClick={() => setColumnPage(columnPage + 1)}><ChevronRight /></Button>
            </div>
          </div>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            <Input
              aria-label="Buscar grupos"
              placeholder="Buscar grupo"
              className="max-w-64"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(0);
              }}
            />
            <Button variant="outline" size="sm" onClick={() => setAscending(!ascending)}>
              Ordenar {ascending ? "↑" : "↓"}
            </Button>
          </div>
          <SimpleTable
            rows={display.slice(page * 25, (page + 1) * 25)}
            cols={[
              {
                label: row.label,
                cell: (r) => (
                  <Button
                    variant="link"
                    className="h-auto p-0 text-left whitespace-normal"
                    onClick={() => setSelected({ title: r.label, deals: r.deals })}
                  >
                    {r.label}
                  </Button>
                ),
              },
              ...(column
                ? [{ label: column.label, cell: (r: (typeof rows)[number]) => r.columnLabel }]
                : []),
              { label: metric.label, cell: (r) => format(r.values[config.metric]), align: "right" },
              { label: "Amostra elegível", cell: (r) => num(sample(r.deals)), align: "right" },
              { label: "Anterior", cell: (r) => format(prev.get(r.key) ?? null), align: "right" },
              {
                label: "Variação",
                cell: (r) => {
                  const current = r.values[config.metric],
                    previous = prev.get(r.key);
                  const delta =
                    current != null && previous != null ? pctChange(current, previous) : null;
                  return delta === null ? "—" : `${(delta * 100).toFixed(1)}%`;
                },
                align: "right",
              },
            ]}
          />
          <div className="flex justify-between items-center">
            <span className="text-xs text-muted-foreground">
              {display.length} grupos · Página {page + 1}
            </span>
            <div className="flex gap-1">
              <Button
                variant="outline"
                size="icon"
                aria-label="Grupos anteriores"
                disabled={!page}
                onClick={() => setPage(page - 1)}
              >
                <ChevronLeft />
              </Button>
              <Button
                variant="outline"
                size="icon"
                aria-label="Próximos grupos"
                disabled={(page + 1) * 25 >= display.length}
                onClick={() => setPage(page + 1)}
              >
                <ChevronRight />
              </Button>
            </div>
          </div>
        </>
      )}
      <div className="flex justify-between border-t pt-3 text-sm font-medium">
        <span>Total único · {num(ds.deals.length)} negócios</span>
        <span>{format(total)}</span>
      </div>
      {editable && (
        <section className="border-t pt-5">
          <h2 className="text-sm font-semibold mb-3">Relatórios salvos</h2>
          {query.error && (
            <p role="alert" className="text-sm text-destructive">
              {query.error.message}
            </p>
          )}
          {query.isLoading ? (
            <p className="text-xs text-muted-foreground">Carregando…</p>
          ) : !query.data?.length ? (
            <p className="text-xs text-muted-foreground">Nenhum relatório salvo.</p>
          ) : (
            <div className="divide-y">
              {query.data.map((r) => (
                <div key={r.id} className="flex items-center justify-between py-3 gap-2">
                  <Button
                    variant="link"
                    className="p-0 text-left whitespace-normal"
                    onClick={() => {
                      const parsed = reportSchema.safeParse(r.config);
                      if (!parsed.success) {
                        setError("Configuração incompatível");
                        return;
                      }
                      setConfig(parsed.data);
                      setName(r.name);
                      setId(r.user_id === user?.id ? r.id : undefined);
                      setShared(r.shared && r.user_id === user?.id);
                      setPinned(r.on_dashboard);
                      if (parsed.data.filters) setFilters(parsed.data.filters);
                      setPage(0);
                      setColumnPage(0);
                    }}
                  >
                    {r.name}
                    <span className="ml-2 text-xs text-muted-foreground">
                      {r.shared ? "Clínica" : "Pessoal"}
                      {r.on_dashboard ? " · Dashboard" : ""}
                    </span>
                  </Button>
                  {r.user_id === user?.id && (
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={`Excluir ${r.name}`}
                      disabled={busy}
                      onClick={() => {
                        if (!confirm(`Excluir "${r.name}"?`)) return;
                        void run(async () => { try {
                          await remove({ data: { id: r.id } });
                          if (id === r.id) setId(undefined);
                          await qc.invalidateQueries({ queryKey: ["reports"] });
                        } catch (e) {
                          setError(e instanceof Error ? e.message : "Não foi possível excluir");
                        } });
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}
      {selected && (
        <DealDetails key={selected.title} {...selected} onClose={() => setSelected(null)} />
      )}
    </div>
  );
}
