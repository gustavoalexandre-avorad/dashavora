import { createFileRoute } from "@tanstack/react-router";
import { ModuleAnalysis } from "@/components/app/ModuleAnalysis";
import { DataGate } from "@/components/app/DataGate";
import { PageHeader } from "@/components/app/ui";
import { DashboardPeriodReport } from "@/components/app/DashboardPeriodReport";
import { TreatmentSalesReport, EvaluationToSaleReport } from "@/components/app/ClinicInsights";
import { DeferredSection } from "@/components/app/DeferredSection";

export const Route = createFileRoute("/_app/financeiro")({
  head: () => ({ meta: [{ title: "Análises Financeiras — Dash Ávora" }, { name: "description", content: "Valor vendido, ticket médio e evolução temporal." }, { property: "og:title", content: "Análises Financeiras — Dash Ávora" }, { property: "og:description", content: "Valor vendido, ticket médio e evolução temporal." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Page,
});

function Page() {
  return (
    <>
      <PageHeader title="Análises Financeiras" description="Valor vendido, ticket médio e negócios pela data de ganho." />
      <DataGate>
        {({ conn }) => (
          <>
            <DashboardPeriodReport key={conn?.id} mode="won" financial />
            <DeferredSection><TreatmentSalesReport /></DeferredSection>
            <DeferredSection><EvaluationToSaleReport /></DeferredSection>
            <ModuleAnalysis presets={[{label:"Valor potencial",config:{dimension:"pipeline",column:"none",metric:"openValue",view:"bar"}},{label:"Valor perdido",config:{dimension:"pipeline",column:"none",metric:"lostValue",view:"bar"}},{label:"Ticket por responsável",config:{dimension:"owner",column:"none",metric:"avgTicket",view:"bar"}},{label:"Valor ganho por mês de criação",config:{dimension:"month",column:"none",metric:"wonValue",view:"line"}}]} />
          </>
        )}
      </DataGate>
    </>
  );
}
