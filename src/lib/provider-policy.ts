/** Validate before attaching credentials; never allow arbitrary redirects. */
export function pipedriveUrl(apiDomain: string, path: string, version: "v1" | "v2" = "v1") {
  const base = new URL(apiDomain);
  if (base.protocol !== "https:" || !base.hostname.endsWith(".pipedrive.com") || base.username || base.password || base.port || (base.pathname !== "/" && base.pathname !== "") || base.search || base.hash) throw new Error("Domínio Pipedrive inválido");
  if (!/^\/[A-Za-z0-9/_-]+$/.test(path)) throw new Error("Caminho Pipedrive inválido");
  return new URL(`/api/${version}${path}`, base);
}

export const READ_BUDGET_MS = 90_000;
export function remainingReadTime(deadline: number, now = Date.now()) {
  const remaining = deadline - now;
  if (remaining <= 0) throw new Error("A leitura do Pipedrive excedeu o prazo. Dados anteriores preservados; tente novamente.");
  return Math.min(25_000, remaining);
}