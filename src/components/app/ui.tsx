import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowDownRight, ArrowUpRight, ExternalLink, Plug } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { pctChange } from "@/lib/metrics";
import { cn } from "@/lib/utils";

export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions}
    </div>
  );
}

export function Panel({ title, children, className, action }: { title?: string; children: ReactNode; className?: string; action?: ReactNode }) {
  return (
    <section className={cn("rounded-lg border bg-card", className)}>
      {title && (
        <div className="flex items-center justify-between border-b px-4 py-3">
          <h2 className="text-sm font-medium">{title}</h2>
          {action}
        </div>
      )}
      <div className="p-4">{children}</div>
    </section>
  );
}

export function KpiCard({ label, value, current, previous, format, to, hint, invert }: {
  label: string; value: string; current?: number | null | undefined; previous?: number | null | undefined; format?: string; to?: string; hint?: string | undefined; invert?: boolean;
}) {
  const ch = current != null && previous != null ? pctChange(current, previous) : null;
  const up = ch !== null && ch >= 0;
  const good = invert ? !up : up;
  const body = (
    <div className="group h-full rounded-lg border bg-card p-4 transition-colors hover:border-primary/40">
      <div className="text-xs font-medium text-muted-foreground">{label}</div>
      <div className="mt-2 text-2xl font-semibold tracking-tight tabular">{value}</div>
      <div className="mt-2 flex items-center gap-1 text-xs">
        {ch !== null ? (
          <span className={cn("inline-flex items-center gap-0.5 font-medium", good ? "text-success" : "text-destructive")}>
            {up ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
            {(Math.abs(ch) * 100).toFixed(1)}%
          </span>
        ) : (
          <span className="text-muted-foreground">{hint ?? "sem base anterior"}</span>
        )}
        {ch !== null && <span className="text-muted-foreground">vs período anterior</span>}
      </div>
      {format && <span className="sr-only">{format}</span>}
    </div>
  );
  return to ? <Link to={to}>{body}</Link> : body;
}

export function HBar({ data, dataKey, nameKey, formatter, height = 260 }: {
  data: object[]; dataKey: string; nameKey: string; formatter?: (n: number) => string; height?: number;
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} layout="vertical" margin={{ left: 8, right: 16 }}>
        <CartesianGrid horizontal={false} stroke="var(--border)" />
        <XAxis type="number" tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} {...(formatter ? { tickFormatter: formatter } : {})} axisLine={false} tickLine={false} />
        <YAxis type="category" dataKey={nameKey} width={130} tick={{ fontSize: 12, fill: "var(--foreground)" }} axisLine={false} tickLine={false} />
        <Tooltip cursor={{ fill: "var(--muted)" }} formatter={(v: number) => (formatter ? formatter(v) : v)} contentStyle={{ borderRadius: 8, border: "1px solid var(--border)", fontSize: 12 }} />
        <Bar dataKey={dataKey} fill="var(--chart-1)" radius={[0, 4, 4, 0]} barSize={16} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function SimpleTable<T>({ rows, cols, empty = "Nenhum registro para os filtros atuais." }: {
  rows: T[]; cols: { label: string; cell: (r: T) => ReactNode; align?: "right" }[]; empty?: string;
}) {
  if (!rows.length) return <p className="py-6 text-center text-sm text-muted-foreground">{empty}</p>;
  return (
    <Table>
      <TableHeader>
        <TableRow>{cols.map((c) => <TableHead key={c.label} className={c.align === "right" ? "text-right" : ""}>{c.label}</TableHead>)}</TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((r, i) => (
          <TableRow key={i}>{cols.map((c) => <TableCell key={c.label} className={cn("tabular", c.align === "right" && "text-right")}>{c.cell(r)}</TableCell>)}</TableRow>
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
