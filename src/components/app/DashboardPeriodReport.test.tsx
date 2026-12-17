import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { Deal } from "@/lib/metrics";
import type { ReactNode } from "react";
import { DashboardPeriodReport } from "./DashboardPeriodReport";

const context = vi.hoisted(() => ({ useDataset: vi.fn(), useFilters: vi.fn() }));
const exports = vi.hoisted(() => ({ exportReport: vi.fn() }));
vi.mock("./data", () => ({ ...context, dealUrl: () => undefined }));
vi.mock("@/lib/report-engine", () => exports);
vi.mock("./use-stage-history", () => ({ useStageHistory: () => ({}), useStageCoverage: () => ({}) }));
vi.mock("@tanstack/react-router", () => ({ Link: ({ children }: { children: ReactNode }) => children }));
afterEach(cleanup);

const olderWin: Deal = {
  id: 1, title: "Venda de setembro", value: 150, status: "won", stageId: 1, pipelineId: 1,
  ownerId: 1, ownerName: "Ana", addTime: "2026-09-01", wonTime: "2026-11-08",
  stageChangeTime: "2026-11-07", lostReason: null, activitiesCount: 0,
  orgName: null, personName: null, custom: {},
};
const deals: Deal[] = [
  olderWin,
  { ...olderWin, id: 2, title: "Sem mudança registrada", status: "open", addTime: "2026-11-07", wonTime: null, stageChangeTime: null },
  { ...olderWin, id: 3, title: "Outra etapa", status: "open", stageId: 2, wonTime: null },
];

function setup(mode: "won" | "stage", filters: object, data = deals, financial = false) {
  context.useDataset.mockReturnValue({ data: { deals: data, companyDomain: null, stages: [] } });
  context.useFilters.mockReturnValue({ filters: { from: "2026-11-01", ...filters }, setFilters: vi.fn() });
  render(<DashboardPeriodReport mode={mode} financial={financial} />);
}

it("shows only won deals even when they were created before the general period", () => {
  setup("won", { status: "open" });
  expect(screen.getByText("Venda de setembro")).toBeInTheDocument();
  expect(screen.getByText("11/2026")).toBeInTheDocument();
  expect(screen.queryByText("Sem mudança registrada")).toBeNull();
  expect(screen.getByLabelText("De")).toHaveValue("");
});

it("uses the actual month of the win in the financial report", () => {
  setup("won", {}, deals, true);
  expect(screen.getByText("11/2026")).toBeInTheDocument();
  expect(screen.queryByText("09/2026")).toBeNull();
  expect(screen.getByRole("combobox", { name: "Agrupar vendas por" })).toBeInTheDocument();
});

it("displays amounts and totals in their own currencies", () => {
  setup("won", {}, [
    { ...olderWin, currency: "BRL", value: 100.25 },
    { ...olderWin, id: 2, currency: "USD", value: 250.5 },
  ]);
  for (const label of ["Valor vendido", "Ticket médio"]) {
    const card = screen.getByText(label).parentElement!.parentElement!;
    expect(card).toHaveTextContent(/R\$\s*100,25/);
    expect(card).toHaveTextContent(/US\$\s*250,50/);
  }
});

it("uses stage and last recorded change with inclusive dates", () => {
  setup("stage", { stageId: 1 });
  fireEvent.change(screen.getByLabelText("De"), { target: { value: "2026-11-07" } });
  fireEvent.change(screen.getByLabelText("Até"), { target: { value: "2026-11-07" } });
  expect(screen.getByText("Venda de setembro")).toBeInTheDocument();
  expect(screen.queryByText("Sem mudança registrada")).toBeNull();
  expect(screen.queryByText("Outra etapa")).toBeNull();
});

it("groups stage changes by day and displays zero days in the selected interval", () => {
  setup("stage", { stageId: 1 });
  fireEvent.change(screen.getByLabelText("De"), { target: { value: "2026-11-06" } });
  fireEvent.change(screen.getByLabelText("Até"), { target: { value: "2026-11-08" } });
  expect(screen.getByText("06/11/2026").parentElement).toHaveTextContent("0");
  expect(screen.getByText("08/11/2026").parentElement).toHaveTextContent("0");
});

it("opens only the selected month's deals and clears the detail when viewing the total", () => {
  setup("won", {}, [olderWin, { ...olderWin, id: 2, title: "Venda de outubro", wonTime: "2026-10-08" }]);
  fireEvent.click(screen.getByText("11/2026"));
  expect(screen.getByText("Venda de setembro")).toBeInTheDocument();
  expect(screen.queryByText("Venda de outubro")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Exportar CSV" }));
  expect(exports.exportReport).toHaveBeenCalledWith([
    expect.arrayContaining(["ID do negócio", "Data de ganho", "Moeda"]),
    expect.arrayContaining([1, "2026-11-08", "BRL"]),
  ], "Negócios ganhos", "csv");
  fireEvent.click(screen.getByRole("button", { name: "Ver negócios do valor vendido" }));
  expect(screen.getByText("Venda de outubro")).toBeInTheDocument();
});
