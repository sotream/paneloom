import { afterEach, describe, expect, it, vi } from "vitest";
import { createSpacer } from "../src/spacing.js";

describe("spacer", () => {
  afterEach(() => vi.useRealTimers());
  it("does not start a call early when the timer fires 1 ms early, or when the first start lags its turn", async () => {
    vi.useFakeTimers();
    const realSet = globalThis.setTimeout;
    // every timer fires 1 ms before its time
    vi.spyOn(globalThis, "setTimeout").mockImplementation(((fn: () => void, ms?: number) => realSet(fn, Math.max(0, (ms ?? 0) - 1))) as typeof setTimeout);
    const s = createSpacer(400);
    const signal = new AbortController().signal;
    const a = s.reserve(10_000);
    const b = s.reserve(10_000);
    await s.wait(a, signal);
    vi.advanceTimersByTime(30); // the first call leaves 30 ms after its turn
    s.started();
    const first = performance.now();
    const p = s.wait(b, signal).then(() => performance.now());
    await vi.advanceTimersByTimeAsync(1000);
    expect((await p) - first).toBeGreaterThanOrEqual(400);
  });
});
