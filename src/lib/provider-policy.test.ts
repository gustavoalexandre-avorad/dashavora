import { expect, it } from "vitest";
import { pipedriveUrl, remainingReadTime } from "./provider-policy";
it("accepts only HTTPS Pipedrive hosts with no credentials or nonstandard port", () => {
  expect(pipedriveUrl("https://api.pipedrive.com", "/webhooks").href).toBe("https://api.pipedrive.com/api/v1/webhooks");
  for (const host of ["https://evil.example", "https://pipedrive.com.evil.example", "http://api.pipedrive.com", "https://secret@api.pipedrive.com", "https://api.pipedrive.com:444", "https://api.pipedrive.com/evil", "https://127.0.0.1", "https://api.pipedrive.com?target=evil"]) expect(() => pipedriveUrl(host, "/webhooks")).toThrow();
});
it("rejects paths that can change the authenticated destination", () => {
  expect(() => pipedriveUrl("https://api.pipedrive.com", "//evil.example")).toThrow();
  expect(() => pipedriveUrl("https://api.pipedrive.com", "/../evil")).toThrow();
});
it("bounds a read attempt by the remaining whole-flow deadline", () => {
  expect(remainingReadTime(100_000, 99_000)).toBe(1000);
  expect(remainingReadTime(100_000, 1)).toBe(25_000);
  expect(() => remainingReadTime(100_000, 100_000)).toThrow();
});