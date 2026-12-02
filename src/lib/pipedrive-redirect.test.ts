import { afterEach, expect, it, vi } from "vitest";
import { pdGet } from "./pipedrive.server";

afterEach(() => vi.unstubAllGlobals());

it("never follows redirects during authenticated CRM reads", async () => {
  const request = vi.fn().mockResolvedValue(new Response(null, { status: 307, headers: { Location: "https://attacker.example" } }));
  vi.stubGlobal("fetch", request);
  await expect(pdGet({ token: "test-credential", apiDomain: "https://api.pipedrive.com" }, "/deals")).rejects.toThrow("Redirecionamento Pipedrive recusado");
  expect(request).toHaveBeenCalledTimes(1);
  expect(request).toHaveBeenCalledWith(new URL("https://api.pipedrive.com/api/v1/deals"), expect.objectContaining({ redirect: "manual" }));
});