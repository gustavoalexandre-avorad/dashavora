import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { DataGate } from "@/components/app/DataGate";
import { PageHeader, Panel, SimpleTable } from "@/components/app/ui";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { applyFilters, customValueToKeys, num, pct, type Deal, type Filters } from "@/lib/metrics";
import { CRC_NAMES, FUNNEL_REFERENCE, crcFunnel, dealsForBasis, findFunnelStages, isCrc, type FunnelStages } from "@/lib/crc-funnel";

const meta = { title: "Funil das CRCs — Dash Ávora", description: "Funil geral e desempenho individual das CRCs por etapa." };
export const Route = createFileRoute("/_app/funil-crc")({
  head: () => ({ meta: [{ title: meta.title }, { name: "description", content: meta.description }, { property: "og:title", content: meta.title }, { property: "og:description", content: meta.description }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Page,
});

function Page() {
  const [context, setContext] = useState("none");
  return (
    <>
      <PageHeader title="Funil das CRCs" description="Entrada, Agendado e Negociação/Compareceu: última alteração de etapa comparada aos negócios criados no período. Referência 30-50-30." />
      <DataGate>
        {({ data, filters }) => {
          const pipelineId = filters.pipelineId;
          if (!pipelineId) return <Panel><p className="text-sm text-muted-foreground">Selecione um pipeline nos filtros.</p></Panel>;
          const st = findFunnelStages(data.stages, pipelineId);
          const missing = [!st.entry && "Entrada", !st.scheduled && "Agendado", !st.attended && "Negociação/Compareceu"].filter(Boolean);
          const base = applyFilters(data.deals, { ...filters, from: undefined, to: undefined } as Filters);
          const field = data.fields.find((f) => f.key === context);
          const groups = field ? [...new Set(base.flatMap((d) => customValueToKeys(d.custom[field.key] ?? null) ?? ["(sem valor)"]))].slice(0, 8) : [];
          return (
            <div className="space-y-6">
              {missing.length > 0 && <p className="rounded-md border bg-accent px-3 py-2 text-xs">Etapas não encontradas neste pipeline: {missing.join(", ")}.</p>}
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <span className="text-muted-foreground">Contexto dos leads</span>
                <Select value={context} onValueChange={setContext}>
                  <SelectTrigger aria-label="Contexto dos leads" className="w-64"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="none">Sem separação</SelectItem>{data.fields.map((f) => <SelectItem key={f.key} value={f.key}>{f.name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <h2 className="text-base font-semibold">Visão geral</h2>
              <FunnelBlock title="Funil geral" deals={base} st={st} filters={filters} />
              {field && groups.map((g) => <FunnelBlock key={g} title={`${field.name}: ${g}`} deals={base.filter((d) => (customValueToKeys(d.custom[field.key] ?? null) ?? ["(sem valor)"]).includes(g))} st={st} filters={filters} />)}
              <h2 className="pt-2 text-base font-semibold">Visões individuais por CRC</h2>
              {CRC_NAMES.map((crc) => {
                const sub = base.filter((d) => isCrc(d.ownerName, crc));
                return <FunnelBlock key={crc} title={crc} deals={sub} st={st} filters={filters} empty={sub.length === 0 ? `Nenhum responsável chamado ${crc} encontrado no Pipedrive.` : undefined} />;
              })}
              <p className="text-xs text-muted-foreground">Percentuais usam a etapa atual de cada negócio. “Última alteração” considera a data da última mudança de etapa registrada no Pipedrive; negócios ganhos contam como tendo passado por todas as etapas. Não comprova o histórico completo de passagens.</p>
            </div>
          );
        }}
      </DataGate>
    </>
  );
}

function FunnelBlock({ title, deals, st, filters, empty }: { title: string; deals: Deal[]; st: FunnelStages; filters: Filters; empty?: string | undefined }) {
  if (empty) return <Panel title={title}><p className="text-sm text-muted-foreground">{empty}</p></Panel>;
  const created = crcFunnel(dealsForBasis(deals, "created", filters.from, filters.to), st);
  const changed = crcFunnel(dealsForBasis(deals, "stageChange", filters.from, filters.to), st);
  const toPct = (v: number | null) => (v === null ? 0 : Math.round(v * 1000) / 10);
  const chart = [
    { stage: "Entrada", changed: toPct(changed.share.entry), created: toPct(created.share.entry) },
    { stage: "Agendado", changed: toPct(changed.share.scheduled), created: toPct(created.share.scheduled) },
    { stage: "Negociação/Compareceu", changed: toPct(changed.share.attended), created: toPct(created.share.attended) },
  ];
  const rows = [
    { step: "Entrada → Agendado", ref: FUNNEL_REFERENCE.scheduled, a: changed.rates.scheduled, b: created.rates.scheduled },
    { step: "Agendado → Compareceu", ref: FUNNEL_REFERENCE.attended, a: changed.rates.attended, b: created.rates.attended },
    { step: "Compareceu → Ganho", ref: FUNNEL_REFERENCE.won, a: changed.rates.won, b: created.rates.won },
  ];
  const mark = (v: number | null, ref: number) => v === null ? <span className="text-muted-foreground">—</span> : <span className={v >= ref ? "text-primary font-medium" : "text-destructive"}>{pct(v)}</span>;
  return (
    <Panel title={`${title} · ${num(changed.total)} por última alteração · ${num(created.total)} criados`}>
      <div className="grid gap-4 lg:grid-cols-2">
        <ResponsiveContainer width="100%" height={240}>
          <BarChart data={chart}>
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis dataKey="stage" tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} axisLine={false} tickLine={false} />
            <YAxis unit="%" tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} axisLine={false} tickLine={false} width={40} />
            <Tooltip formatter={(v: number) => `${v.toLocaleString("pt-BR")}%`} contentStyle={{ borderRadius: 8, border: "1px solid var(--border)", fontSize: 12 }} />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            <Bar dataKey="changed" name="Última alteração de etapa" fill="var(--chart-1)" radius={[4, 4, 0, 0]} />
            <Bar dataKey="created" name="Criados no período" fill="var(--chart-2)" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
        <SimpleTable rows={rows} cols={[
          { label: "Passagem", cell: (r) => r.step },
          { label: "Referência", cell: (r) => pct(r.ref), align: "right" },
          { label: "Última alteração", cell: (r) => mark(r.a, r.ref), align: "right" },
          { label: "Criados", cell: (r) => mark(r.b, r.ref), align: "right" },
        ]} />
      </div>
    </Panel>
  );
}
