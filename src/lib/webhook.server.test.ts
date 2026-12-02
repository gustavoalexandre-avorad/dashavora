import { afterEach, expect, it, vi } from "vitest";
import { registerWebhook } from "./webhook.server";

afterEach(() => vi.unstubAllGlobals());

it("never sends a credential to a caller-controlled host", async () => {
  const request = vi.fn();
  vi.stubGlobal("fetch", request);
  await expect(registerWebhook("https://attacker.example", "test-credential", {})).rejects.toThrow("Domínio Pipedrive inválido");
  expect(request).not.toHaveBeenCalled();
});

it("rejects redirects without sending a second credentialed request", async () => {
  const request = vi.fn().mockResolvedValue(new Response(null, { status: 302, headers: { Location: "https://attacker.example" } }));
  vi.stubGlobal("fetch", request);
  await expect(registerWebhook("https://api.pipedrive.com", "test-credential", {})).rejects.toThrow("Redirecionamento Pipedrive recusado");
  expect(request).toHaveBeenCalledTimes(1);
  expect(request).toHaveBeenCalledWith(new URL("https://api.pipedrive.com/api/v1/webhooks"), expect.objectContaining({ redirect: "manual" }));
});

it("keeps valid Pipedrive webhook registration working", async () => {
  const response = new Response(JSON.stringify({ success: true, data: { id: 123 } }), { status: 200 });
  const request = vi.fn().mockResolvedValue(response);
  vi.stubGlobal("fetch", request);
  const payload = { event_object: "deal" };
  expect(await registerWebhook("https://clinic.pipedrive.com", "test-credential", payload)).toBe(response);
  expect(request).toHaveBeenCalledWith(new URL("https://clinic.pipedrive.com/api/v1/webhooks"), expect.objectContaining({
    method: "POST", redirect: "manual", body: JSON.stringify(payload),
    headers: { Authorization: "Bearer test-credential", "Content-Type": "application/json" },
  }));
});