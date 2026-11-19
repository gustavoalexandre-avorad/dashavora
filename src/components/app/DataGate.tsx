import type { ReactNode } from "react";
import { AlertTriangle } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { ConnectCta } from "./ui";
import { useDataset } from "./data";

type DS = ReturnType<typeof useDataset>;

export function DataGate({ children }: { children: (ds: DS & { data: NonNullable<DS["data"]> }) => ReactNode }) {
  const ds = useDataset();
  if (ds.ws.isLoading) return <Loading />;
  if (ds.ws.error) return <ErrorBox message={(ds.ws.error as Error).message} onRetry={() => ds.ws.refetch()} />;
  if (!ds.conn) return <ConnectCta />;
  if (ds.pd.isLoading) return <Loading />;
  if (ds.pd.error && !ds.data) return <ErrorBox message={(ds.pd.error as Error).message} onRetry={ds.refresh} />;
  if (!ds.data) return null;
  return <>
    {ds.pd.error && <p role="alert" className="text-sm text-destructive">A atualização falhou. Exibindo a última leitura válida: {(ds.pd.error as Error).message}</p>}
    {ds.data.truncated && <p className="rounded-md border bg-accent px-3 py-2 text-xs text-accent-foreground">Exibindo os primeiros 5.000 negócios da conta.</p>}
    {children(ds as DS & { data: NonNullable<DS["data"]> })}
  </>;
}

function Loading() {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-28" />)}</div>
      <Skeleton className="h-72" />
    </div>
  );
}

function ErrorBox({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex items-start gap-3 rounded-lg border border-destructive/30 bg-card p-4">
      <AlertTriangle className="mt-0.5 h-4 w-4 text-destructive" />
      <div className="flex-1">
        <div className="text-sm font-medium">Não foi possível carregar os dados do Pipedrive</div>
        <p className="mt-1 text-sm text-muted-foreground">{message}</p>
      </div>
      <Button size="sm" variant="outline" onClick={onRetry}>Tentar novamente</Button>
    </div>
  );
}
