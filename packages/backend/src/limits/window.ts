/** Sliding window counter per key. In memory, so per process; the clock is injectable. */
export class SlidingWindow {
  private hits = new Map<string, number[]>();
  private sinceSweep = 0;

  constructor(
    readonly limit: number,
    private readonly windowMs: number,
    private readonly now: () => number = Date.now,
  ) {}

  private live(key: string): number[] {
    const cutoff = this.now() - this.windowMs;
    const list = (this.hits.get(key) ?? []).filter((t) => t > cutoff);
    if (list.length > 0) this.hits.set(key, list);
    else this.hits.delete(key);
    return list;
  }

  count(key: string): number {
    return this.live(key).length;
  }

  add(key: string): void {
    const list = this.live(key);
    list.push(this.now());
    this.hits.set(key, list);
    // keys come from clients (addresses): drop the idle ones now and then so memory stays bounded
    if (++this.sinceSweep >= 1000) {
      this.sinceSweep = 0;
      for (const k of [...this.hits.keys()]) this.live(k);
    }
  }

  /** Records a hit unless the key is at its limit. */
  take(key: string): boolean {
    if (this.count(key) >= this.limit) return false;
    this.add(key);
    return true;
  }

  /** Takes back the newest hit of the key: what it was counted for turned out not to count. */
  giveBack(key: string): void {
    this.live(key).pop();
  }

  /** Whole seconds until the oldest hit leaves the window, at least 1. */
  retryAfter(key: string): number {
    const list = this.live(key);
    if (list.length === 0) return 1;
    return Math.max(1, Math.ceil((list[0]! + this.windowMs - this.now()) / 1000));
  }
}
