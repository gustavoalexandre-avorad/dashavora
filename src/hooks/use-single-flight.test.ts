import { describe, expect, it } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { useSingleFlight } from "./use-single-flight";

describe("useSingleFlight", () => {
  it("ignores a second submit while the first is running", async () => {
    const { result } = renderHook(() => useSingleFlight());
    let calls = 0, release = () => {};
    const action = () => { calls++; return new Promise<void>((r) => { release = r; }); };
    let first: Promise<void> = Promise.resolve();
    act(() => { first = result.current.run(action); void result.current.run(action); });
    expect(calls).toBe(1);
    await act(async () => { release(); await first; });
    await act(async () => { const p = result.current.run(async () => { calls++; }); await p; });
    expect(calls).toBe(2);
  });
});
