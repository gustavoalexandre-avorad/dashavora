import { useMemo, useState } from "react";
import { RefreshCw, SlidersHorizontal, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import type { CustomFilter, CustomOp } from "@/lib/metrics";
import type { PipedriveData, PipedriveDealFilter } from "@/lib/pipedrive.functions";
import { PERIODS, useFilters } from "./data";
import { changeCreationPeriod, changePipeline, changePipedriveFilter, currentMonth, localDay } from "@/lib/filter-state";

const ALL = "__all";
const daysAgo = (n: number) => { const d = new Date(); return localDay(new Date(d.getFullYear(), d.getMonth(), d.getDate() - n)); };

function opsFor(type: string): { op: CustomOp; label: string }[] {
  if (["enum", "set", "user"].includes(type)) return [{ op: "in", label: "é um de" }];
  if (["double", "monetary", "int", "date"].includes(type)) return [{ op: "gte", label: "maior ou igual" }, { op: "lte", label: "menor ou igual" }];
  return [{ op: "contains", label: "contém" }];
}

export function FiltersBar({ data, fetchedAt, onRefresh, refreshing, dashboard, financial, crc, savedFilters = [], filtersLoading = false, filtersError }: {
  data: PipedriveData; fetchedAt?: string | undefined; onRefresh: () => void; refreshing: boolean;
  dashboard?: "won" | "stage" | "overview" | "management";
  financial?: boolean;
  crc?: boolean;
  savedFilters?: PipedriveDealFilter[]; filtersLoading?: boolean; filtersError?: string | undefined;
}) {
  const { filters, setFilters } = useFilters();
  const [expanded, setExpanded] = useState(false);
  const activeCount = [filters.pipelineId, filters.ownerId, filters.pipedriveFilterId,
    dashboard !== "stage" && filters.stageId, dashboard === "stage" && filters.status,
  ].filter(Boolean).length + (filters.custom?.length ?? 0);
  const compact = dashboard === "won" || dashboard === "stage";
  const visible = !compact || expanded || activeCount > 0;
  const periodId = useMemo(() => !filters.from && !filters.to ? ALL : filters.from === currentMonth().from && filters.to === currentMonth().to ? "month" : PERIODS.find((p) => filters.from === daysAgo(p.days - 1) && filters.to === daysAgo(0))?.id ?? "custom", [filters.from, filters.to]);
  const stages = data.stages.filter((s) => !filters.pipelineId || s.pipelineId === filters.pipelineId).sort((a, b) => a.order - b.order);

  const creationPeriod = (
    <>
      <span className="text-xs text-muted-foreground">{crc ? "Período da análise" : financial ? "Data de criação nas análises detalhadas" : "Data de criação dos negócios"}</span>
      <Select value={periodId} onValueChange={(v) => { if (v === ALL) { setFilters(changeCreationPeriod(filters, null)); return; } if (v === "month") { setFilters({ ...filters, ...currentMonth() }); return; } const p = PERIODS.find((x) => x.id === v); if (p) setFilters(changeCreationPeriod(filters, p.days)); }}>
        <SelectTrigger aria-label="Período de criação" className="h-8 w-[160px] text-xs"><SelectValue placeholder="Período" /></SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>Todo o histórico</SelectItem>
          <SelectItem value="month">Este mês</SelectItem>
          {PERIODS.map((p) => <SelectItem key={p.id} value={p.id}>{p.label}</SelectItem>)}
          {periodId === "custom" && <SelectItem value="custom">Personalizado</SelectItem>}
        </SelectContent>
      </Select>
      <label className="flex items-center gap-2 text-xs text-muted-foreground">Criados de
        <Input type="date" className="h-8 w-[140px] text-xs" value={filters.from ?? ""} onChange={(e) => setFilters({ ...filters, from: e.target.value || undefined })} aria-label="Criados de" />
      </label>
      <label className="flex items-center gap-2 text-xs text-muted-foreground">Até
        <Input type="date" className="h-8 w-[140px] text-xs" value={filters.to ?? ""} onChange={(e) => setFilters({ ...filters, to: e.target.value || undefined })} aria-label="Criados até" />
      </label>
    </>
  );

  return (
    <div aria-label="Filtros do relatório" role="group" className="report-surface report-filters [&>button[role=combobox]]:min-w-0 [&>button[role=combobox]]:grow">
      <div className="flex w-full flex-wrap items-center justify-between gap-2">
        {compact && !activeCount ? <Button variant="outline" size="sm" aria-expanded={visible} onClick={() => setExpanded(!expanded)}><SlidersHorizontal className="size-4" />{visible ? "Recolher filtros" : "Filtrar negócios"}</Button> : <div className="flex items-center gap-2 text-xs font-semibold">
          <SlidersHorizontal aria-hidden="true" className="size-3.5 text-primary" /> Filtros
        </div>}
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          {data.partialSince && <span role="status" className="text-primary">{refreshing ? "Dados parciais. Carregando histórico…" : "Exibindo dados parciais."}</span>}
          {fetchedAt && <span>Atualizado {new Date(fetchedAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</span>}
          <Button size="sm" variant="outline" className="h-8" onClick={onRefresh} disabled={refreshing}>
            <RefreshCw aria-hidden="true" className={refreshing ? "size-3.5 motion-safe:animate-spin" : "size-3.5"} /> Atualizar
          </Button>
        </div>
      </div>
      <div className={visible ? "contents" : "hidden"}>
      <Select value={String(filters.pipedriveFilterId ?? ALL)} onValueChange={(v) => setFilters(changePipedriveFilter(v === ALL ? null : Number(v)))} disabled={filtersLoading}>
        <SelectTrigger aria-label="Filtro de negócios do Pipedrive" className="h-8 w-[220px] text-xs"><SelectValue placeholder="Filtros do Pipedrive" /></SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>{filtersLoading ? "Carregando filtros…" : "Sem filtro do Pipedrive"}</SelectItem>
          {filters.pipedriveFilterId && !savedFilters.some((f) => f.id === filters.pipedriveFilterId) && <SelectItem value={String(filters.pipedriveFilterId)}>Filtro #{filters.pipedriveFilterId}</SelectItem>}
          {savedFilters.map((f) => <SelectItem key={f.id} value={String(f.id)}>{f.name}</SelectItem>)}
          {!filtersLoading && savedFilters.length === 0 && <SelectItem value="__empty" disabled>Nenhum filtro salvo</SelectItem>}
        </SelectContent>
      </Select>
      {filtersError && <span role="alert" className="text-xs text-destructive">{filtersError}</span>}
      {(dashboard === "overview" || dashboard === "management") && (
        <Popover>
          <PopoverTrigger asChild><Button variant="outline" size="sm" className="h-8 text-xs">{dashboard === "management" ? "Período de criação" : "Período da visão geral"}</Button></PopoverTrigger>
          <PopoverContent align="start" className="flex max-w-[calc(100vw-2rem)] flex-wrap items-center gap-2">{creationPeriod}</PopoverContent>
        </Popover>
      )}
      <Select value={String(filters.pipelineId ?? ALL)} onValueChange={(v) => setFilters(changePipeline(filters, v === ALL ? null : Number(v)))}>
        <SelectTrigger aria-label="Pipeline" className="h-8 w-[170px] text-xs"><SelectValue placeholder="Pipeline" /></SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>Todos os pipelines</SelectItem>
          {data.pipelines.map((p) => <SelectItem key={p.id} value={String(p.id)}>{p.name}</SelectItem>)}
        </SelectContent>
      </Select>
      {dashboard !== "stage" && <Select value={String(filters.stageId ?? ALL)} onValueChange={(v) => setFilters({ ...filters, stageId: v === ALL ? undefined : Number(v) })}>
        <SelectTrigger aria-label="Etapa" className="h-8 w-[170px] text-xs"><SelectValue placeholder="Etapa" /></SelectTrigger>
        <SelectContent><SelectItem value={ALL}>Todas as etapas</SelectItem>{stages.map((s) => <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>)}</SelectContent>
      </Select>}
      <Select value={String(filters.ownerId ?? ALL)} onValueChange={(v) => setFilters({ ...filters, ownerId: v === ALL ? undefined : Number(v) })}>
        <SelectTrigger aria-label="Responsável" className="h-8 w-[160px] text-xs"><SelectValue placeholder="Responsável" /></SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>Todos os responsáveis</SelectItem>
          {data.users.map((u) => <SelectItem key={u.id} value={String(u.id)}>{u.name}</SelectItem>)}
        </SelectContent>
      </Select>
      {dashboard !== "won" && dashboard !== "management" && <Select value={filters.status ?? ALL} onValueChange={(v) => setFilters({ ...filters, status: v === ALL ? undefined : (v as never) })}>
        <SelectTrigger aria-label="Status" className="h-8 w-[130px] text-xs"><SelectValue placeholder="Status" /></SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>Todos os status</SelectItem>
          <SelectItem value="open">Em aberto</SelectItem>
          <SelectItem value="won">Ganhos</SelectItem>
          <SelectItem value="lost">Perdidos</SelectItem>
        </SelectContent>
      </Select>}
      <CustomFilters fields={data.fields} deals={data.deals} />
      <Button variant="ghost" size="sm" className="h-8 text-xs" onClick={() => setFilters({ pipelineId: null, ...(dashboard === "stage" ? { wonFrom: filters.wonFrom, wonTo: filters.wonTo } : {}) })}><X className="h-3.5 w-3.5" />{dashboard === "stage" ? "Limpar filtros da barra" : "Limpar filtros"}</Button>
      {!dashboard && <div className="flex w-full flex-wrap items-center gap-2 rounded-md bg-muted/45 px-2.5 py-2">{creationPeriod}</div>}
      {!financial && !crc && (!dashboard || dashboard === "overview" || dashboard === "management") && <div className="flex w-full flex-wrap items-center gap-2 rounded-md bg-muted/45 px-2.5 py-2">
        <span className="text-xs text-muted-foreground">Data de ganho dos negócios</span>
        <label className="flex items-center gap-2 text-xs text-muted-foreground">Ganhos de
          <Input type="date" className="h-8 w-[140px] text-xs" value={filters.wonFrom ?? ""} onChange={(e) => setFilters({ ...filters, wonFrom: e.target.value || undefined })} aria-label="Ganhos de" />
        </label>
        <label className="flex items-center gap-2 text-xs text-muted-foreground">Até
          <Input type="date" className="h-8 w-[140px] text-xs" value={filters.wonTo ?? ""} onChange={(e) => setFilters({ ...filters, wonTo: e.target.value || undefined })} aria-label="Ganhos até" />
        </label>
        {(filters.wonFrom || filters.wonTo) && <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Limpar datas de ganho" title="Limpar datas de ganho" onClick={() => setFilters({ ...filters, wonFrom: undefined, wonTo: undefined })}><X className="h-3.5 w-3.5" /></Button>}
        {filters.wonFrom && filters.wonTo && filters.wonFrom > filters.wonTo && <span role="alert" className="text-xs text-destructive">A data inicial de ganho deve ser anterior à final.</span>}
      </div>}
      {(filters.custom ?? []).map((c, i) => {
        const f = data.fields.find((x) => x.key === c.key);
        return (
          <span key={`${c.key}:${c.op}:${Array.isArray(c.value) ? c.value.join("|") : String(c.value)}`} className="inline-flex h-8 items-center gap-1 rounded-md border bg-accent px-2 text-xs text-accent-foreground">
            {f?.name}: {Array.isArray(c.value) ? c.value.join(", ") : String(c.value)}
             <Button size="icon" variant="ghost" className="h-5 w-5" aria-label="Remover filtro" onClick={() => setFilters({ ...filters, custom: (filters.custom ?? []).filter((_, j) => j !== i) })}><X className="h-3 w-3" /></Button>
          </span>
        );
      })}
      </div>
      {(!dashboard || dashboard === "overview") && filters.from && filters.to && filters.from > filters.to && <span role="alert" className="text-xs text-destructive">A data inicial deve ser anterior à final.</span>}
    </div>
  );
}

function CustomFilters({ fields, deals }: { fields: PipedriveData["fields"]; deals: PipedriveData["deals"] }) {
  const { filters, setFilters } = useFilters();
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState<string>("");
  const field = fields.find((f) => f.key === key);
  const ops = field ? opsFor(field.type) : [];
  const [op, setOp] = useState<CustomOp>("in");
  const [text, setText] = useState("");
  const [sel, setSel] = useState<string[]>([]);

  const options = useMemo(() => {
    if (!open || !field) return [];
    const s = new Set<string>();
    field.options?.forEach((o) => s.add(o.label));
    for (const d of deals) { const v = d.custom[field.key]; if (Array.isArray(v)) v.forEach((x) => s.add(x)); else if (v !== null && v !== undefined) s.add(String(v)); }
    return [...s];
  }, [open, field, deals]);

  function add() {
    if (!field) return;
    const value: CustomFilter["value"] = op === "in" ? sel : op === "contains" ? text : field.type === "date" ? text : Number(text);
    setFilters({ ...filters, custom: [...(filters.custom ?? []), { key: field.key, op, value }] });
    setOpen(false); setKey(""); setSel([]); setText("");
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button size="sm" variant="outline" className="h-8 text-xs"><SlidersHorizontal className="h-3.5 w-3.5" /> Campos</Button>
      </PopoverTrigger>
      <PopoverContent className="w-80 max-w-[calc(100vw-2rem)] space-y-3" align="start">
        <div className="text-sm font-medium">Filtrar por campo do Pipedrive</div>
        {fields.length === 0 && <p className="text-xs text-muted-foreground">Nenhum campo filtrável encontrado na conta.</p>}
        <Select value={key} onValueChange={(v) => { setKey(v); setSel([]); setText(""); const f = fields.find((x) => x.key === v); const first = f ? opsFor(f.type)[0] : undefined; if (first) setOp(first.op); }}>
          <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Escolha um campo" /></SelectTrigger>
          <SelectContent>{fields.map((f) => <SelectItem key={f.key} value={f.key}>{f.name}</SelectItem>)}</SelectContent>
        </Select>
        {field && ops.length > 1 && (
          <Select value={op} onValueChange={(v) => setOp(v as CustomOp)}>
            <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>{ops.map((o) => <SelectItem key={o.op} value={o.op}>{o.label}</SelectItem>)}</SelectContent>
          </Select>
        )}
        {field && op === "in" && (
          <div className="max-h-48 space-y-1.5 overflow-auto">
            {options.map((o) => (
              <label key={o} className="flex items-center gap-2 text-sm">
                <Checkbox checked={sel.includes(o)} onCheckedChange={(c) => setSel(c ? [...sel, o] : sel.filter((x) => x !== o))} /> {o}
              </label>
            ))}
          </div>
        )}
        {field && op !== "in" && <Input className="h-8 text-xs" type={field.type === "date" ? "date" : op === "contains" ? "text" : "number"} value={text} onChange={(e) => setText(e.target.value)} />}
        <Button size="sm" className="w-full" disabled={!field || (op === "in" ? !sel.length : !text)} onClick={add}>Aplicar a todo o painel</Button>
      </PopoverContent>
    </Popover>
  );
}
