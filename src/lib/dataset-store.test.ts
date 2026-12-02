import "fake-indexeddb/auto";
import { expect, it } from "vitest";
import { loadDataset, purgeOtherAccounts, saveDataset } from "./dataset-store";

it("keeps the device copy only for its own account and connection", async () => {
  await saveDataset("ana", "c1", { deals: [1] });
  await saveDataset("bia", "c1", { deals: [2] });
  expect(await loadDataset("ana", "c1")).toEqual({ deals: [1] });
  expect(await loadDataset("ana", "c2")).toBeUndefined();
  await purgeOtherAccounts("ana");
  expect(await loadDataset("bia", "c1")).toBeUndefined();
  expect(await loadDataset("ana", "c1")).toEqual({ deals: [1] });
  await purgeOtherAccounts(null);
  expect(await loadDataset("ana", "c1")).toBeUndefined();
});

it("ignores copies older than seven days", async () => {
  await saveDataset("ana", "c1", { deals: [1] });
  expect(await loadDataset("ana", "c1", Date.now() + 8 * 24 * 60 * 60 * 1000)).toBeUndefined();
});
