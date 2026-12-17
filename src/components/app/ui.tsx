import { useEffect, useRef } from "react";
import type { CSSProperties, ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Wallet, Users, CalendarDays, Target, Ticket, Trophy, ChartColumn, ArrowDownRight, ArrowRight, ArrowUpRight, ExternalLink, Inbox, Plug } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { pctChange } from "@/lib/metrics";
import { cn } from "@/lib/utils";

export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-balance text-[clamp(1.65rem,3vw,2.35rem)] font-semibold leading-[1.12] tracking-[-0.045em]">{title}</h1>
        {description && <p className="mt-2 max-w-3xl text-pretty text-sm leading-relaxed text-muted-foreground">{description}</p>}
      </div>
      {actions}
    </header>
  );
}

export function Panel({ title, children, className, action }: { title?: string; children: ReactNode; className?: string; action?: ReactNode }) {
  return (
    <section className={cn("report-surface min-w-0", className)}>
      {title && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-5 sm:px-5">
          <h2 className="min-w-0 text-balance text-base font-semibold tracking-[-0.015em]">{title}</h2>
          {action}
        </div>
      )}
      <div className="min-w-0 p-4 sm:p-5">{children}</div>
    </section>
  );
}

// Measure the formatted string, including its currency symbol and separators.
export function MetricValue({ value }: { value: string }) {
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const element = box.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    const lines = Array.from(element.querySelectorAll("span"));
    function fit() {
      const width = element?.clientWidth;
      if (!width) return;
      for (const line of lines) line.style.fontSize = "";
      const widest = Math.max(...lines.map(line => line.getBoundingClientRect().width));
      if (widest > width) {
        for (const line of lines) line.style.fontSize = ((width - 1) / widest) + "em";
      }
    }
    let lastWidth = 0;
    const observer = new ResizeObserver(([entry]) => {
      if (entry && entry.contentRect.width !== lastWidth) {
        lastWidth = entry.contentRect.width;
        fit();
      }
    });
    fit();
    observer.observe(element);
    document.fonts?.addEventListener("loadingdone", fit);
    return () => {
      observer.disconnect();
      document.fonts?.removeEventListener("loadingdone", fit);
    };
  }, [value]);
  return <span ref={box} className="mt-2 block w-full min-w-0 text-left text-3xl font-semibold leading-tight tracking-tight tabular-nums">
    {value.split(" · ").map((amount, index) =>
      <span key={index} className="block w-max whitespace-nowrap">{amount}</span>
    )}
  </span>;
}

export function KpiCard({ label, value, current, previous, format, to, hint, invert, featured }: {
  label: string; value: string; current?: number | null | undefined; previous?: number | null | undefined; format?: string; to?: string; hint?: string | undefined; invert?: boolean; featured?: boolean;
}) {
  const ch = current != null && previous != null ? pctChange(current, previous) : null;
  const up = ch !== null && ch >= 0;
  const good = invert ? !up : up;
  const [Icon, color] = /vendido|receita|faturamento/i.test(label) ? [Wallet, "var(--report-sales)"] as const
    : /ganho/i.test(label) ? [Trophy, "var(--report-sales)"] as const
    : /ticket/i.test(label) ? [Ticket, "var(--report-volume)"] as const
    : /agendamento/i.test(label) ? [CalendarDays, "var(--report-scheduled)"] as const
    : /comparecimento/i.test(label) ? [Users, "var(--report-attended)"] as const
    : /taxa|conversão/i.test(label) ? [Target, "var(--report-volume)"] as const
    : [ChartColumn, "var(--report-volume)"] as const;
  const body = (
    <div className={cn("report-surface group relative flex h-full min-w-0 flex-col p-4 text-left transition-colors sm:p-5",
      featured && "report-kpi-featured", to && "hover:border-primary/40")} style={{ "--kpi-tone": color } as CSSProperties}>
      <div className="flex items-center justify-between gap-2 text-sm font-medium">
        <span className="min-w-0 [overflow-wrap:anywhere]">{label}</span>
        <span className="report-kpi-icon grid size-8 shrink-0 place-items-center rounded-lg"><Icon aria-hidden className="size-4" /></span>
      </div>
      <MetricValue value={value} />
      <div className="mt-auto flex flex-wrap items-center gap-1 pt-2.5 text-xs">
        {ch !== null ? (
          <span className={cn("inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-semibold tabular-nums", good ? "bg-success/10 text-success" : "bg-destructive/10 text-destructive")}>
            {up ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
            {(Math.abs(ch) * 100).toFixed(1)}%
          </span>
        ) : (
          <span className="text-muted-foreground">{hint ?? (previous != null ? "Sem comparação disponível" : "")}</span>
        )}
        {ch !== null && <span className="text-muted-foreground">vs período anterior</span>}
        {to && <ArrowRight aria-hidden className="ml-auto size-4" />}
      </div>
      {format && <span className="sr-only">{format}</span>}
    </div>
  );
  return to ? <Link to={to} className="block min-w-0 rounded-lg focus-visible:outline-2 focus-visible:outline-ring">{body}</Link> : body;
}

export function Ranking({ items, color = "var(--report-volume)" }: {
  items: { name: string; value: number; display?: string }[]; color?: string;
}) {
  const peak = items.reduce((max, item) => Math.max(max, Math.abs(item.value)), 0);
  if (!items.length) return <p className="py-5 text-sm text-muted-foreground">Nenhum resultado neste período.</p>;
  return <ol className="space-y-3">
    {items.map(({ name, value, display }, index) => (
      <li key={index} className="space-y-1.5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
          <span className="min-w-0 [overflow-wrap:anywhere]">{name || "Sem identificação"}</span>
          <strong className="font-semibold tabular-nums">{display ?? value.toLocaleString("pt-BR")}</strong>
        </div>
        <div aria-hidden className="h-2 rounded-full bg-muted">
          <div className="h-full rounded-full motion-safe:transition-[width]" style={{
            width: (peak ? 100 * Math.abs(value) / peak : 0) + "%",
            backgroundColor: value < 0 ? "var(--destructive)" : color,
          }} />
        </div>
      </li>
    ))}
  </ol>;
}

export function HBar({ data, dataKey, nameKey, formatter, height = 260 }: {
  data: object[]; dataKey: string; nameKey: string; formatter?: (n: number) => string; height?: number;
}) {
  return (
    <ResponsiveContainer className="report-chart" width="100%" height={height} minWidth={0} debounce={80}>
      <BarChart data={data} layout="vertical" margin={{ left: 8, right: 16 }}>
        <CartesianGrid horizontal={false} stroke="var(--border)" />
        <XAxis type="number" tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} {...(formatter ? { tickFormatter: formatter } : {})} axisLine={false} tickLine={false} />
        <YAxis type="category" dataKey={nameKey} width={130} tick={{ fontSize: 12, fill: "var(--foreground)" }} axisLine={false} tickLine={false} />
        <Tooltip cursor={{ fill: "var(--muted)" }} formatter={(v: number) => (formatter ? formatter(v) : v)} contentStyle={{ borderRadius: 8, border: "1px solid var(--border)", fontSize: 12 }} />
        <Bar dataKey={dataKey} fill="var(--report-volume)" radius={[0, 5, 5, 0]} barSize={15} isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function SimpleTable<T>({ rows, cols, empty = "Nenhum registro para os filtros atuais." }: {
  rows: T[]; cols: { label: string; cell: (r: T) => ReactNode; align?: "right" }[]; empty?: string;
}) {
  if (!rows.length) return <div className="flex min-h-28 flex-col items-center justify-center gap-2 rounded-md border border-dashed bg-muted/25 px-4 py-5 text-center">
    <Inbox aria-hidden="true" className="size-4 text-muted-foreground" />
    <p className="text-sm text-muted-foreground">{empty}</p>
  </div>;
  return (
    <Table>
      <TableHeader className="bg-muted/50">
        <TableRow>{cols.map((c) => <TableHead key={c.label} className={c.align === "right" ? "text-right" : ""}>{c.label}</TableHead>)}</TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((r, i) => (
          <TableRow key={i} className="hover:bg-muted/35">{cols.map((c) => <TableCell key={c.label} className={cn("tabular", c.align === "right" ? "text-right whitespace-nowrap" : "max-w-80 whitespace-normal [overflow-wrap:anywhere]")}>{c.cell(r)}</TableCell>)}</TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export function ExtLink({ href, children }: { href?: string | undefined; children: ReactNode }) {
  if (!href) return <>{children}</>;
  return (
    <a href={href} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-primary">
      {children} <ExternalLink className="h-3 w-3 opacity-60" />
    </a>
  );
}

export function EmptyState({ title, text, action }: { title: string; text: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed bg-card px-6 py-16 text-center">
      <div className="grid h-10 w-10 place-items-center rounded-full bg-accent text-accent-foreground"><Plug className="h-5 w-5" /></div>
      <h3 className="mt-4 font-medium">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-muted-foreground">{text}</p>
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

export function ConnectCta() {
  return (
    <EmptyState
      title="Conecte o Pipedrive para ver seus indicadores"
      text="Os dados vêm diretamente da conta Pipedrive da clínica. Nenhum cadastro manual é necessário."
      action={<Button asChild><Link to="/conexoes">Conectar Pipedrive</Link></Button>}
    />
  );
}
