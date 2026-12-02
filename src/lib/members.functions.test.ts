import { expect, it, vi } from "vitest";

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
vi.mock("@tanstack/react-start/server", () => ({ getRequest: vi.fn() }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/integrations/supabase/client.server", () => { throw new Error("Privileged account access must not be reached"); });

import { updateMemberAccess } from "./members.functions";

type ResetHandler = (input: {
  context: { userId: string; supabase: { rpc: ReturnType<typeof vi.fn> } };
  data: { organizationId: string; userId: string; action: "reset"; page: number };
}) => Promise<unknown>;

it.each(["manager", "owner"])("%s cannot obtain an existing member's password recovery link", async (role) => {
  const handler = updateMemberAccess as unknown as ResetHandler;
  const rpc = vi.fn().mockResolvedValue({ data: role, error: null });
  await expect(handler({
    context: { userId: "actor", supabase: { rpc } },
    data: { organizationId: "organization", userId: "target", action: "reset", page: 0 },
  })).rejects.toThrow("Links de recuperação de contas existentes são restritos ao administrador da plataforma.");
  expect(rpc).toHaveBeenCalledWith("org_role_of", { _org: "organization", _user: "actor" });
});