import { encrypt, decrypt } from "./crypto.server";
import { createShortCache } from "./short-cache";
import type { PipedriveData } from "./pipedrive.functions";

export const datasetCache = createShortCache<PipedriveData>(60_000);

export function pipedriveConfig() {
  const clientId = process.env["PIPEDRIVE_CLIENT_ID"];
  const clientSecret = process.env["PIPEDRIVE_CLIENT_SECRET"];
  return { clientId, clientSecret, configured: Boolean(clientId && clientSecret) };
}

export function redirectUriFor(origin: string) {
  return process.env["PIPEDRIVE_REDIRECT_URI"] || `${origin}/api/public/pipedrive/callback`;
}

interface TokenResponse {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  api_domain: string;
}

async function tokenRequest(body: Record<string, string>): Promise<TokenResponse> {
  const { clientId, clientSecret } = pipedriveConfig();
  if (!clientId || !clientSecret) throw new Error("Credenciais do aplicativo Pipedrive não configuradas");
  const res = await fetch("https://oauth.pipedrive.com/oauth/token", {
    method: "POST",
    headers: {
      Authorization: `Basic ${btoa(`${clientId}:${clientSecret}`)}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams(body),
  });
  if (!res.ok) throw new Error(`Pipedrive OAuth falhou [${res.status}]: ${await res.text()}`);
  return res.json();
}

export const exchangeCode = (code: string, redirectUri: string) =>
  tokenRequest({ grant_type: "authorization_code", code, redirect_uri: redirectUri });

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

export async function saveTokens(connectionId: string, t: TokenResponse) {
  const db = await admin();
  const { error } = await db.from("pipedrive_tokens").upsert({
    connection_id: connectionId,
    access_token_enc: await encrypt(t.access_token),
    refresh_token_enc: await encrypt(t.refresh_token),
    expires_at: new Date(Date.now() + (t.expires_in - 60) * 1000).toISOString(),
    updated_at: new Date().toISOString(),
  });
  if (error) throw error;
}

/** Returns a valid access token + api domain, refreshing when expired. Caller must have verified access. */
export async function getAccess(connectionId: string, apiDomain: string) {
  const db = await admin();
  const { data, error } = await db.from("pipedrive_tokens").select("*").eq("connection_id", connectionId).maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("Conexão sem autorização. Reconecte o Pipedrive.");
  if (new Date(data.expires_at).getTime() > Date.now()) {
    return { token: await decrypt(data.access_token_enc), apiDomain };
  }
  const t = await tokenRequest({ grant_type: "refresh_token", refresh_token: await decrypt(data.refresh_token_enc) });
  await saveTokens(connectionId, t);
  await db.from("pipedrive_connections").update({ api_domain: t.api_domain }).eq("id", connectionId);
  return { token: t.access_token, apiDomain: t.api_domain };
}

export async function pdGet<T>(access: { token: string; apiDomain: string }, path: string, params: Record<string, string | number> = {}, version: "v1" | "v2" = "v1"): Promise<T> {
  const url = new URL(`${access.apiDomain.replace(/\/$/, "")}/api/${version}${path}`);
  if (url.protocol !== "https:" || !url.hostname.endsWith(".pipedrive.com")) throw new Error("Domínio Pipedrive inválido");
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
  for (let attempt = 0; attempt < 3; attempt++) {
    const started = Date.now();
    const res = await fetch(url, { headers: { Authorization: `Bearer ${access.token}` }, signal: AbortSignal.timeout(25_000) });
    console.info("pipedrive_request", { path, version, status: res.status, durationMs: Date.now() - started, attempt });
    if (res.status === 429 || res.status >= 500) {
      if (attempt === 2) throw new Error(`Pipedrive respondeu [${res.status}]: ${(await res.text()).slice(0, 300)}`);
      const retryAfter = Number(res.headers.get("retry-after"));
      await new Promise((r) => setTimeout(r, Math.min(10_000, retryAfter > 0 ? retryAfter * 1000 : 1000 * 2 ** attempt)));
      continue;
    }
    if (!res.ok) throw new Error(`Pipedrive respondeu [${res.status}]: ${(await res.text()).slice(0, 300)}`);
    const body = await res.json() as T & { success?: boolean; error?: string };
    if (body.success === false) throw new Error(`Pipedrive recusou a leitura: ${body.error ?? "erro não informado"}`);
    return body;
  }
  throw new Error("Limite de requisições do Pipedrive atingido. Tente novamente em instantes.");
}
