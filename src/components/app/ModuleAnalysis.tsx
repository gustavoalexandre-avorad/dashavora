import { useState } from "react";
import { ReportExplorer } from "./ReportExplorer";
import { Button } from "@/components/ui/button";
import type { ReportConfig } from "@/lib/report-engine";
import { DeferredSection } from "./DeferredSection";
export function ModuleAnalysis({
  presets,
}: {
  presets: { label: string; config: ReportConfig }[];
}) {
  const [index, setIndex] = useState(0);
  const selected = presets[index];
  if (!selected) return null;
  return (
    <section className="border-t pt-6 space-y-4">
      <h2 className="text-base font-semibold">Análises detalhadas</h2>
      <div className="flex flex-wrap gap-2">
        {presets.map((p, i) => (
          <Button
            variant={i === index ? "secondary" : "outline"}
            size="sm"
            key={p.label}
            onClick={() => setIndex(i)}
          >
            {p.label}
          </Button>
        ))}
      </div>
      <DeferredSection><ReportExplorer key={selected.label} preset={selected.config} /></DeferredSection>
    </section>
  );
}
