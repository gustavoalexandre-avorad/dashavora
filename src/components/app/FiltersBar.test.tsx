import { useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { applyFilters, computeKpis, type Deal, type Filters } from "@/lib/metrics";
import { FiltersBar } from "./FiltersBar";

const context = vi.hoisted(() => ({ useFilters: vi.fn() }));
vi.mock("./data", () => ({ PERIODS: [], useFilters: context.useFilters }));
afterEach(cleanup);

it("keeps leads unchanged when won inputs change and clears only won bounds", () => {
  const base: Deal = {
    id: 1, title: "Test", value: 100, status: "won", stageId: 1, pipelineId: 1,
    ownerId: 1, ownerName: "Test", addTime: "2026-10-10", wonTime: "2026-11-20",
    lostReason: null, activitiesCount: 0, orgName: null, personName: null, custom: {},
  };
  const deals = [base, { ...base, id: 2, addTime: "2026-09-10" }, { ...base, id: 3, wonTime: "2026-10-20" }, { ...base, id: 4, status: "open" as const, wonTime: null }];
  function Harness() {
    const [filters, setFilters] = useState<Filters>({});
    context.useFilters.mockReturnValue({ filters, setFilters });
    const k = computeKpis(applyFilters(deals, filters), filters);
    return <>
      <FiltersBar data={{ deals, stages: [], pipelines: [], users: [], fields: [], lostReasons: [], fetchedAt: "2026-11-26", truncated: false, companyDomain: null }} onRefresh={() => {}} refreshing={false} />
      <output aria-label="Matching deal IDs">{applyFilters(deals, filters).map((d) => d.id).join(",")}</output>
      <output aria-label="Lead count">{k.total}</output>
      <output aria-label="Won count">{k.won}</output>
      <output aria-label="Conversion">{k.conversion}</output>
    </>;
  }
  render(<Harness />);
  fireEvent.change(screen.getByLabelText("Criados de"), { target: { value: "2026-10-01" } });
  fireEvent.change(screen.getByLabelText("Criados até"), { target: { value: "2026-10-31" } });
  fireEvent.change(screen.getByLabelText("Ganhos de"), { target: { value: "2026-11-01" } });
  fireEvent.change(screen.getByLabelText("Ganhos até"), { target: { value: "2026-11-26" } });
  expect(screen.getByLabelText("Matching deal IDs").textContent).toBe("1,3,4");
  expect(screen.getByLabelText("Lead count").textContent).toBe("3");
  expect(screen.getByLabelText("Won count").textContent).toBe("1");
  expect(Number(screen.getByLabelText("Conversion").textContent)).toBeCloseTo(1 / 3);
  fireEvent.click(screen.getByRole("button", { name: "Limpar datas de ganho" }));
  expect(screen.getByLabelText("Matching deal IDs").textContent).toBe("1,3,4");
  expect(screen.getByLabelText("Lead count").textContent).toBe("3");
  expect(screen.getByLabelText("Won count").textContent).toBe("2");
  expect(screen.getByLabelText("Criados de")).toHaveValue("2026-10-01");
  expect(screen.getByLabelText("Criados até")).toHaveValue("2026-10-31");
});