import { describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { useDebouncedValue } from "./use-debounced-value";

describe("useDebouncedValue", () => {
  it("only updates 300ms after typing stops", () => {
    vi.useFakeTimers();
    const { result, rerender } = renderHook(({ v }) => useDebouncedValue(v, 300), { initialProps: { v: "" } });
    rerender({ v: "a" }); act(() => { vi.advanceTimersByTime(200); });
    rerender({ v: "ab" }); act(() => { vi.advanceTimersByTime(299); });
    expect(result.current).toBe("");
    act(() => { vi.advanceTimersByTime(1); });
    expect(result.current).toBe("ab");
    vi.useRealTimers();
  });
});
