import type { QueryClient } from "@tanstack/react-query";
/** Identity changes, not token refreshes, terminate all account-bound query data. */
export function resetIdentityCache(client: QueryClient, previous: string | null, next: string | null) {
  if (previous === next) return;
  void client.cancelQueries();
  client.clear();
}