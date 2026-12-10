import { expect, it, vi } from "vitest";

const admin = vi.hoisted(() => ({ from: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    const builder = {
      middleware: () => builder,
      inputValidator: () => builder,
      handler: (fn: unknown) => fn,
    };
    return builder;
  },
}));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: admin }));

import { getStageHistoryCoverage, getStageHistoryPage } from "./stage-history.functions";

const handler = getStageHistoryPage as unknown as (input: {
  context: { supabase: { from: ReturnType<typeof vi.fn> } };
  data: { connectionId: string; stageId?: number };
}) => Promise<unknown>;

function connectionLookup(connection: { id: string; webhook_id: number | null } | null) {
  const lookup = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn().mockResolvedValue({ data: connection, error: null }),
  };
  return { from: vi.fn().mockReturnValue(lookup) };
}

it("rejects connections hidden by the caller's access policy before reading events", async () => {
  admin.from.mockClear();
  const supabase = connectionLookup(null);
  await expect(handler({ context: { supabase }, data: { connectionId: "other" } })).rejects.toThrow("Histórico indisponível");
  expect(supabase.from).toHaveBeenCalledWith("pipedrive_connections");
  expect(admin.from).not.toHaveBeenCalled();
});

it("scopes the events query to the authorized connection and requested destination stage", async () => {
  const supabase = connectionLookup({ id: "allowed", webhook_id: 1 });
  const events = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    not: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    then: (resolve: (value: unknown) => void) => resolve({ data: [{ id: "event" }], error: null }),
  };
  admin.from.mockReturnValue(events);
  await expect(handler({ context: { supabase }, data: { connectionId: "allowed", stageId: 4 } }))
    .resolves.toEqual({ entries: [{ id: "event" }], next: undefined });
  expect(events.eq.mock.calls).toEqual([["connection_id", "allowed"], ["stage_id", 4]]);
});

it("reports the first occurrence and latest receipt for the authorized connection", async () => {
  const supabase = connectionLookup({ id: "allowed", webhook_id: 1 });
  const queries = [
    { occurred_at: "2026-12-01T12:00:00Z" }, { received_at: "2026-12-10T12:00:00Z" },
  ].map((data) => ({
    select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), order: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(), maybeSingle: vi.fn().mockResolvedValue({ data, error: null }),
  }));
  admin.from.mockReturnValueOnce(queries[0]).mockReturnValueOnce(queries[1]);
  await expect((getStageHistoryCoverage as unknown as typeof handler)({
    context: { supabase }, data: { connectionId: "allowed" },
  })).resolves.toEqual({ firstAt: "2026-12-01T12:00:00Z", lastReceivedAt: "2026-12-10T12:00:00Z" });
  for (const query of queries) expect(query.eq).toHaveBeenCalledWith("connection_id", "allowed");
  expect(queries[0]?.order).toHaveBeenCalledWith("occurred_at");
  expect(queries[1]?.order).toHaveBeenCalledWith("received_at", { ascending: false });
});
