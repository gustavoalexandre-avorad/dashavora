import { expect, it } from "vitest";
import type { Deal } from "./metrics";
import { reconcileWonCsv } from "./won-reconciliation";

const deal: Deal = {
  id: 1, title: "Negócio", value: 44310.25, currency: "BRL", status: "won",
  stageId: 1, pipelineId: 1, ownerId: 1, ownerName: "Ana", addTime: "2026-12-01",
  wonTime: "2026-12-07 18:00:00", lostReason: null, activitiesCount: 0,
  orgName: null, personName: null, custom: {},
};

it("matches a quoted Pipedrive CSV with Brazilian dates and currency", () => {
  expect(reconcileWonCsv('\uFEFF"ID do negócio";"Ganho em";"Valor do negócio";"Status";"Moeda"\r\n1;"07/12/2026 18:00";"R$ 44.310,25";Ganho;BRL', [deal]))
    .toEqual({ differences: [], dashboardCount: 1, csvCount: 1 });
});

it("identifies field differences and IDs found only in either source", () => {
  const result = reconcileWonCsv('Deal ID,Won time,Value,Status,Currency\n1,2026-12-08,"44,310.00",lost,USD\n3,2026-12-08,10,won,BRL', [deal, { ...deal, id: 2 }]);
  expect(result.differences.map(({ id, fields }) => ({ id, fields }))).toEqual([
    { id: 1, fields: ["Data de ganho", "Valor", "Status", "Moeda"] },
    { id: 3, fields: ["Só no CSV"] },
    { id: 2, fields: ["Só no Dash"] },
  ]);
});

it("rejects duplicate IDs and invalid gain dates", () => {
  const head = "ID do negócio;Data de ganho;Valor\n";
  expect(() => reconcileWonCsv(head + "1;31/02/2026;20", [deal])).toThrow(/registro 1/);
  expect(() => reconcileWonCsv(head + "1;2026-12-01;20\n1;2026-12-01;20", [deal])).toThrow(/mais de uma vez/);
});
