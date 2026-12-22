import { ModelError } from "./errors.js";

/**
 * Calls of one provider start at least `intervalMs` apart, on the monotonic clock. A turn is reserved up front
 * (so the wait can count against the timeout), but the next call also waits for the last REAL start, and after
 * every timer re-checks the clock: a timer may fire early, and a start may lag its turn under load.
 */
export function createSpacer(intervalMs: number) {
  let nextSlot = 0;
  let lastStart = -Infinity;
  const sleep = (ms: number, signal: AbortSignal) =>
    new Promise<void>((resolve, reject) => {
      if (signal.aborted) return reject(new Error("aborted"));
      const t = setTimeout(resolve, ms);
      signal.addEventListener("abort", () => (clearTimeout(t), reject(new Error("aborted"))), { once: true });
    });
  return {
    /** Takes a turn; throws provider_timeout when the wait alone would exceed `limit`. Returns the turn's time. */
    reserve(limit: number): number {
      const now = performance.now();
      const slot = Math.max(now, nextSlot);
      if (slot - now >= limit) throw new ModelError("provider_timeout", "The model server did not answer in time.");
      nextSlot = slot + intervalMs;
      return slot;
    },
    /** Resolves when the turn has come and the interval since the last start has really elapsed. */
    async wait(slot: number, signal: AbortSignal): Promise<void> {
      for (;;) {
        const ms = Math.max(slot, lastStart + intervalMs) - performance.now();
        if (ms <= 0) break;
        await sleep(ms, signal);
      }
      lastStart = performance.now();
    },
    /** Call right after the request is handed over: marked before it, a pause in between (a busy machine) would let the next call start too early. */
    started(): void {
      lastStart = performance.now();
    },
  };
}
