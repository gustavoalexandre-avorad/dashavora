import { encrypt, decrypt } from "./crypto.server";
import { createShortCache } from "./short-cache";
import type { PipedriveData, PipedriveDealFilter } from "./pipedrive.functions";
import { pipedriveUrl, remainingReadTime, READ_BUDGET_MS } from "./provider-policy";

export const datasetCache = createShortCache<PipedriveData>(60_000);
export const dealFiltersCache = createShortCache<PipedriveDealFilter[]>(60_000);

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
    redirect: "manual",
    signal: AbortSignal.timeout(15_000),
    headers: {
      Authorization: `Basic ${btoa(`${clientId}:${clientSecret}`)}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams(body),
  });
  if (res.status >= 300 && res.status < 400) throw new Error("Redirecionamento Pipedrive recusado.");
  if (!res.ok) throw new Error(`Pipedrive OAuth falhou [${res.status}]. Reconecte se a autorização expirou.`);
  const token = await res.json() as TokenResponse;
  pipedriveUrl(token.api_domain, "/users/me");
  return token;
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
const accessInFlight = new Map<string, Promise<{ token: string; apiDomain: string }>>();
export function getAccess(connectionId: string, apiDomain: string) {
  pipedriveUrl(apiDomain, "/users/me");
  const pending = accessInFlight.get(connectionId);
  if (pending) return pending;
  const work = readAccess(connectionId, apiDomain).finally(() => accessInFlight.delete(connectionId));
  accessInFlight.set(connectionId, work);
  return work;
}
async function readAccess(connectionId: string, apiDomain: string) {
  const db = await admin();
  const waitUntil = Date.now() + 20_000;
  while (Date.now() < waitUntil) {
    const { data, error } = await db.from("pipedrive_tokens").select("access_token_enc,refresh_token_enc,expires_at").eq("connection_id", connectionId).maybeSingle();
    if (error) throw error;
    if (!data) throw new Error("Conexão sem autorização. Reconecte o Pipedrive.");
    if (new Date(data.expires_at).getTime() > Date.now()) {
      const { data: connection, error: connectionError } = await db.from("pipedrive_connections").select("api_domain").eq("id", connectionId).maybeSingle();
      if (connectionError) throw connectionError;
      if (!connection) throw new Error("Conexão não encontrada.");
      const domain = connection.api_domain ?? apiDomain;
      pipedriveUrl(domain, "/users/me");
      return { token: await decrypt(data.access_token_enc), apiDomain: domain };
    }
    const lease = crypto.randomUUID();
    const acquired = await db.rpc("acquire_pipedrive_refresh_lease", { _connection: connectionId, _lease: lease });
    if (acquired.error) throw acquired.error;
    if (!acquired.data) { await new Promise((resolve) => setTimeout(resolve, 500)); continue; }
    // Reread after acquiring the database lease; no competing isolate may refresh.
    const latest = await db.from("pipedrive_tokens").select("refresh_token_enc").eq("connection_id", connectionId).maybeSingle();
    if (latest.error) throw latest.error;
    if (!latest.data) throw new Error("Conexão sem autorização. Reconecte o Pipedrive.");
    const t = await tokenRequest({ grant_type: "refresh_token", refresh_token: await decrypt(latest.data.refresh_token_enc) });
    // Update provider identity before publishing a fresh credential.
    const updated = await db.from("pipedrive_connections").update({ api_domain: t.api_domain }).eq("id", connectionId);
    if (updated.error) throw updated.error;
    await saveTokens(connectionId, t);
    const released = await db.rpc("release_pipedrive_refresh_lease", { _connection: connectionId, _lease: lease });
    if (released.error) console.warn("pipedrive_refresh_lease_release_failed");
    return { token: t.access_token, apiDomain: t.api_domain };
  }
  throw new Error("Autorização Pipedrive em atualização. Aguarde e tente novamente.");
}

export async function pdGet<T>(access: { token: string; apiDomain: string }, path: string, params: Record<string, string | number> = {}, version: "v1" | "v2" = "v1", deadline = Date.now() + READ_BUDGET_MS): Promise<T> {
  const url = pipedriveUrl(access.apiDomain, path, version);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
  for (let attempt = 0; attempt < 3; attempt++) {
    const started = Date.now();
    const res = await fetch(url, { redirect: "manual", headers: { Authorization: `Bearer ${access.token}` }, signal: AbortSignal.timeout(remainingReadTime(deadline)) });
    if (res.status >= 300 && res.status < 400) throw new Error("Redirecionamento Pipedrive recusado.");
    console.info("pipedrive_request", { path, version, status: res.status, durationMs: Date.now() - started, attempt });
    if (res.status === 429 || res.status >= 500) {
      if (attempt === 2) throw new Error(`Pipedrive respondeu [${res.status}]. Tente novamente em instantes.`);
      const retryAfter = Number(res.headers.get("retry-after"));
      const delay = Math.min(10_000, retryAfter > 0 ? retryAfter * 1000 : 1000 * 2 ** attempt);
      if (Date.now() + delay >= deadline) remainingReadTime(deadline, deadline);
      await new Promise((r) => setTimeout(r, delay));
      continue;
    }
    if (!res.ok) {
      const failure = await res.json().catch(() => null) as { error?: string; error_info?: string } | null;
      console.warn("pipedrive_read_rejected", { path, status: res.status, error: failure?.error, info: failure?.error_info });
      throw new Error(`Pipedrive respondeu [${res.status}]. Não foi possível completar a leitura.`);
    }
    const body = await res.json() as T & { success?: boolean; error?: string };
    if (body.success === false) throw new Error(`Pipedrive recusou a leitura: ${body.error ?? "erro não informado"}`);
    return body;
  }
  throw new Error("Limite de requisições do Pipedrive atingido. Tente novamente em instantes.");
}
