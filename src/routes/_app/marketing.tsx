import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { clinicManagement } from "@/lib/clinic-management";
import { localDay } from "@/lib/filter-state";
import { dealUrl } from "@/components/app/data";
import { ExtLink } from "@/components/app/ui";
import { DataGate } from "@/components/app/DataGate";
import { EmptyState, Ranking, PageHeader, Panel, SimpleTable } from "@/components/app/ui";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { brl, customValueToKeys, groupBy, groupBuckets, num, pct, reachedStage } from "@/lib/metrics";
import { ArrivalReport, SourceDependencyReport } from "@/components/app/ClinicInsights";

export const Route = createFileRoute("/_app/marketing")({
  head: () => ({ meta: [{ title: "Marketing e Aquisição — Dash Ávora" }, { name: "description", content: "Leads, agendamentos e vendas por origem." }, { property: "og:title", content: "Marketing e Aquisição — Dash Ávora" }, { property: "og:description", content: "Leads, agendamentos e vendas por origem." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Page,
});

function Page() {
  const [override, setOverride] = useState<string | null>(null);
  return (
    <DataGate>
      {({ data, deals, conn, filters }) => {
        const key = override ?? conn?.source_field_key ?? data.fields.find((f) => ["origin", "channel"].includes(f.key))?.key ?? null;
        const field = data.fields.find((f) => f.key === key);
        const picker = (
          <Select value={key ?? ""} onValueChange={setOverride}>
            <SelectTrigger aria-label="Campo de captação" className="h-8 w-[220px] text-xs"><SelectValue placeholder="Campo de captação" /></SelectTrigger>
            <SelectContent>{data.fields.map((f) => <SelectItem key={f.key} value={f.key}>{f.name}</SelectItem>)}</SelectContent>
          </Select>
        );
        if (!field) {
          return (
            <>
              <PageHeader title="Marketing e Aquisição" actions={picker} />
              <EmptyState title="Qual campo indica a origem do lead?" text="Escolha o campo do Pipedrive que guarda a origem ou canal. Você pode salvar a escolha em Conexões." action={<Button asChild variant="outline"><Link to="/conexoes">Mapear campos</Link></Button>} />
              <ArrivalReport deals={deals} />
            </>
          );
        }
        const buckets = groupBuckets(deals, (d) => customValueToKeys(d.custom[field.key] ?? null));
        const rows = groupBy(deals, (d) => customValueToKeys(d.custom[field.key] ?? null), filters).map((r) => {
          const sub = buckets.get(r.key) ?? [];
          return {
            ...r,
            open: sub.filter(deal => deal.status === "open").length,
            scheduled: conn?.scheduled_stage_id ? reachedStage(sub, data.stages, conn.scheduled_stage_id) : null,
            attended: conn?.attended_stage_id ? reachedStage(sub, data.stages, conn.attended_stage_id) : null,
          };
        });
        const followup = clinicManagement(deals, {}, localDay(new Date()), 7);
        return (
          <>
            <PageHeader title="Marketing e Aquisição" description={`Negócios criados no período, agrupados por ${field.name}. Cada gráfico mostra até 10 origens.${field.type === "set" ? " Um negócio pode aparecer em mais de uma origem." : ""}`} actions={picker} />
            {rows.length > 0 && <div className="grid gap-4 lg:grid-cols-2">
              <Panel title="De onde vieram os novos negócios?"><Ranking color="var(--report-volume)" items={rows.slice(0, 10).map(row => ({ name: row.key, value: row.total }))} /></Panel>
              <Panel title="Quanto esses negócios geraram em vendas?"><Ranking color="var(--report-sales)" items={[...rows].sort((a, b) => b.wonValue - a.wonValue).slice(0, 10).map(row => ({ name: row.key, value: row.wonValue, display: brl(row.wonValue) }))} /></Panel>
            </div>}
            {rows.length > 0 && <div className="grid gap-4 lg:grid-cols-2">
              <Panel title="Quais canais fecharam mais vendas?">
                <Ranking color="var(--report-sales)" items={[...rows].sort((a,b) => b.won - a.won).slice(0, 10).map(r => ({
                  name: r.key, value: r.won, display: num(r.won) + " de " + num(r.total) + " negócios",
                }))} />
              </Panel>
              <Panel title="Onde ainda há oportunidades abertas?">
                <Ranking color="var(--report-volume)" items={[...rows].sort((a,b) => b.open - a.open).slice(0, 10).map(r => ({ name: r.key, value: r.open }))} />
              </Panel>
            </div>}
            <Panel title="Desempenho por captação">
              {field.type === "set" && <p className="mb-3 text-xs text-muted-foreground">Um negócio pode aparecer em mais de uma captação.</p>}
              <SimpleTable rows={rows} cols={[
                { label: "Origem", cell: (r) => r.key },
                { label: "Abertos", cell: (r) => num(r.open), align: "right" },
                { label: "Leads", cell: (r) => num(r.total), align: "right" },
                { label: "Na etapa agendada", cell: (r) => (r.scheduled === null ? "—" : num(r.scheduled)), align: "right" },
                { label: "Na etapa comparecida", cell: (r) => (r.attended === null ? "—" : num(r.attended)), align: "right" },
                { label: "Vendas", cell: (r) => num(r.won), align: "right" },
                { label: "Conversão", cell: (r) => pct(r.total ? r.won / r.total : 0), align: "right" },
                { label: "Valor vendido", cell: (r) => brl(r.wonValue), align: "right" },
                { label: "Ticket médio", cell: (r) => brl(r.avgTicket), align: "right" },
              ]} />
            </Panel>
            <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
              <ArrivalReport deals={deals} />
              <SourceDependencyReport deals={deals} sourceKey={field.key} filters={filters} />
            </div>
            <Panel title="Quem está há 7 dias ou mais na mesma etapa?">
              <p className="mb-4 text-sm text-muted-foreground">{num(followup.attention.length)} de {num(followup.open)} negócios abertos no filtro. Confira o último contato antes de ligar. {followup.unknownAge > 0 && `${num(followup.unknownAge)} sem data válida ficaram fora da lista.`}</p>
              <FollowUp rows={followup.attention} sourceKey={field.key} domain={data.companyDomain} />
            </Panel>
          </>
        );
      }}
    </DataGate>
  );
}

function FollowUp({ rows, sourceKey, domain }: {
  rows: ReturnType<typeof clinicManagement>["attention"];
  sourceKey: string;
  domain: string | null | undefined;
}) {
  const [limit, setLimit] = useState(10);
  return <>
    <SimpleTable rows={rows.slice(0, limit)} empty="Nenhum negócio com data conhecida atingiu 7 dias na etapa." cols={[
      { label: "Negócio", cell: ({ deal }) => <ExtLink href={dealUrl(domain, deal.id)}>{deal.title}</ExtLink> },
      { label: "Origem", cell: ({ deal }) => customValueToKeys(deal.custom[sourceKey] ?? null)?.join(", ") || "Sem origem" },
      { label: "Responsável", cell: ({ deal }) => deal.ownerName || "Sem responsável" },
      { label: "Dias na etapa", cell: ({ days }) => num(days), align: "right" },
    ]} />
    {rows.length > limit && <Button className="mt-3" variant="outline" onClick={() => setLimit(limit + 10)}>Mostrar mais negócios</Button>}
  </>;
}
