import { useMemo, useRef, useState, type ChangeEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { num, type Deal } from "@/lib/metrics";
import { exportReport } from "@/lib/report-engine";
import { reconcileWonCsv } from "@/lib/won-reconciliation";
import { Panel, SimpleTable } from "./ui";

export function WonReconciliation({ deals }: { deals: Deal[] }) {
  const [file, setFile] = useState<{ name: string; text: string }>();
  const [readError, setReadError] = useState<string>();
  const version = useRef(0);
  const comparison = useMemo(() => {
    if (!file) return undefined;
    try { return { data: reconcileWonCsv(file.text, deals) }; }
    catch (error) { return { error: error instanceof Error ? error.message : "Não foi possível comparar o CSV." }; }
  }, [file, deals]);

  async function read(event: ChangeEvent<HTMLInputElement>) {
    const chosen = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    const request = ++version.current;
    setReadError(undefined);
    setFile(undefined);
    if (!chosen) return;
    if (chosen.size > 10 * 1024 * 1024) {
      setReadError("Selecione um CSV de até 10 MB.");
      return;
    }
    try {
      const text = await chosen.text();
      if (version.current === request) setFile({ name: chosen.name, text });
    } catch {
      if (version.current === request) setReadError("Não foi possível ler o arquivo selecionado.");
    }
  }

  const result = comparison?.data;
  return <Panel title="Conciliação com o Pipedrive">
    <p className="mb-3 text-sm text-muted-foreground">Compare os ganhos do recorte atual com um CSV do Pipedrive exportado usando os mesmos filtros. Inclua ID do negócio, data de ganho e valor. Se o arquivo incluir status e moeda, eles também entram na comparação.</p>
    <label className="mb-3 grid max-w-md gap-1 text-sm font-medium">
      CSV do Pipedrive
      <Input type="file" accept=".csv,text/csv" onChange={read} />
    </label>
    {(readError || comparison?.error) && <p role="alert" className="text-sm text-destructive">{readError ?? comparison?.error}</p>}
    {result && <>
      <p role="status" className="mb-2 text-sm">{file?.name} · {num(result.csvCount)} no CSV · {num(result.dashboardCount)} no Dash · {num(result.differences.length)} com divergência</p>
      {result.differences.length > 0 && <Button className="mb-2" variant="outline" size="sm" onClick={() => void exportReport([
        ["ID do negócio", "Diferenças", "Pipedrive", "Dash Ávora"],
        ...result.differences.map((row) => [row.id, row.fields.join(", "), row.pipedrive, row.dashboard]),
      ], "Divergências com Pipedrive", "csv")}>Exportar divergências</Button>}
      {result.differences.length > 50 && <p className="mb-2 text-xs text-muted-foreground">Primeiras 50 divergências. O CSV inclui todas.</p>}
      <SimpleTable rows={result.differences.slice(0, 50)} empty="Os dados comparados coincidem." cols={[
        { label: "ID do negócio", cell: (row) => row.id },
        { label: "Diferenças", cell: (row) => row.fields.join(", ") },
        { label: "Pipedrive", cell: (row) => row.pipedrive },
        { label: "Dash Ávora", cell: (row) => row.dashboard },
      ]} />
    </>}
  </Panel>;
}
