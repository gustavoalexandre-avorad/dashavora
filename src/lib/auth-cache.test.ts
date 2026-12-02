import { QueryClient } from "@tanstack/react-query";
import { expect, it } from "vitest";
import { resetIdentityCache } from "./auth-cache";
it("clears cached privileged data when the account changes or signs out", () => {
  const client = new QueryClient();
  client.setQueryData(["admin", "owner"], { private: true });
  resetIdentityCache(client, "owner", "operator");
  expect(client.getQueryData(["admin", "owner"])).toBeUndefined();
  client.setQueryData(["activities", "operator"], [1]);
  resetIdentityCache(client, "operator", null);
  expect(client.getQueryCache().getAll()).toHaveLength(0);
});
it("does not discard cached data for token refresh of the same identity", () => {
  const client = new QueryClient();
  client.setQueryData(["pipedrive", "owner"], 42);
  resetIdentityCache(client, "owner", "owner");
  expect(client.getQueryData(["pipedrive", "owner"])).toBe(42);
});