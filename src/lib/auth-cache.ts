import type { QueryClient } from "@tanstack/react-query";
import { purgeOtherAccounts } from "./dataset-store";
/** Identity changes, not token refreshes, terminate all account-bound query data. */
export function resetIdentityCache(client: QueryClient, previous: string | null, next: string | null) {
  if (previous === next) return;
  void purgeOtherAccounts(next);
  void client.cancelQueries();
  client.clear();
}