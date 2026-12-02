import { pipedriveUrl } from "./provider-policy";

/** Validate the destination before attaching credentials; never follow redirects. */
export async function registerWebhook(apiDomain: string, token: string, payload: Record<string, unknown>) {
  const response = await fetch(pipedriveUrl(apiDomain, "/webhooks"), {
    method: "POST",
    redirect: "manual",
    signal: AbortSignal.timeout(15_000),
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (response.status >= 300 && response.status < 400) throw new Error("Redirecionamento Pipedrive recusado.");
  if (!response.ok) throw new Error(`Pipedrive não confirmou a assinatura [${response.status}].`);
  return response;
}

export async function webhookPassword(connectionId: string) {
  const secret = process.env["TOKEN_ENCRYPTION_KEY"];
  if (!secret) throw new Error("Proteção de eventos não configurada.");
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return Array.from(new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`pipedrive-webhook:${connectionId}`))), (v) => v.toString(16).padStart(2, "0")).join("");
}
export async function validWebhookAuth(header: string, connectionId: string) {
  const expected = `Basic ${btoa(`clinilytics:${await webhookPassword(connectionId)}`)}`;
  let difference = header.length ^ expected.length;
  for (let i = 0; i < expected.length; i++) difference |= expected.charCodeAt(i) ^ (header.charCodeAt(i) || 0);
  return difference === 0;
}