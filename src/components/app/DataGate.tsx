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
    {ds.pd.error && <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">A atualização falhou. Exibindo a última leitura válida: {(ds.pd.error as Error).message}</p>}
    {ds.data.truncated && <p className="rounded-md border bg-accent px-3 py-2 text-xs text-accent-foreground">Exibindo os primeiros 5.000 negócios da conta.</p>}
    {children(ds as DS & { data: NonNullable<DS["data"]> })}
  </>;
}

function Loading() {
  return (
    <div className="space-y-4" role="status" aria-busy="true">
      <span className="sr-only">Carregando dados do Pipedrive</span>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-hidden="true">
        {Array.from({ length: 4 }).map((_, i) => <div key={i} className="report-surface space-y-3 p-4">
          <Skeleton className="h-3 w-2/3" /><Skeleton className="h-7 w-1/2" /><Skeleton className="h-2.5 w-3/4" />
        </div>)}
      </div>
      <div className="report-surface space-y-4 p-5" aria-hidden="true">
        <Skeleton className="h-4 w-40" /><Skeleton className="h-52 w-full" />
      </div>
    </div>
  );
}

function ErrorBox({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="report-surface flex flex-wrap items-start gap-3 p-4">
      <span className="grid size-9 shrink-0 place-items-center rounded-md bg-destructive/10"><AlertTriangle aria-hidden="true" className="size-4 text-destructive" /></span>
      <div className="min-w-0 flex-1 basis-44">
        <div className="text-sm font-semibold">Não foi possível carregar os dados do Pipedrive</div>
        <p className="mt-1 break-words text-sm text-muted-foreground">{message}</p>
      </div>
      <Button size="sm" variant="outline" onClick={onRetry}>Tentar novamente</Button>
    </div>
  );
}
