import { createFileRoute } from "@tanstack/react-router";
import { DataGate } from "@/components/app/DataGate";
import { PageHeader } from "@/components/app/ui";
import { ReportExplorer } from "@/components/app/ReportExplorer";
export const Route = createFileRoute("/_app/construtor")({
  head: () => ({
    meta: [
      { title: "Construtor de Relatórios — Dash Ávora" },
      {
        name: "description",
        content: "Análises cruzadas, relatórios personalizados e exportações do Pipedrive.",
      },
      { property: "og:title", content: "Construtor de Relatórios — Dash Ávora" },
      {
        property: "og:description",
        content: "Análises cruzadas e relatórios personalizados da clínica.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Page,
});
function Page() {
  return (
    <>
      <PageHeader title="Construtor de Relatórios" />
      <DataGate>{(ds) => <ReportExplorer key={ds.conn?.id} />}</DataGate>
    </>
  );
}
