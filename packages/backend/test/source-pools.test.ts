import { describe, expect, it } from "vitest";
import { RunSlots } from "../src/limits/runs.js";
import { SourcePools } from "../src/api/pools.js";

describe("M5: concurrency of runs", () => {
  it("holds per actor and per source and frees a slot on release", () => {
    const slots = new RunSlots(2, 3);
    const a1 = slots.acquire("a", "s1");
    const a2 = slots.acquire("a", "s1");
    expect(a1.ok && a2.ok).toBe(true);
    expect(slots.acquire("a", "s2")).toEqual({ ok: false, by: "actor" });
    const b1 = slots.acquire("b", "s1");
    expect(b1.ok).toBe(true);
    expect(slots.acquire("c", "s1")).toEqual({ ok: false, by: "source" });
    // a refused attempt took nothing
    if (a1.ok) a1.release();
    if (a1.ok) a1.release(); // twice is harmless
    expect(slots.acquire("a", "s2").ok).toBe(true);
    expect(slots.acquire("c", "s1").ok).toBe(true);
  });

  it("0 turns a cap off", () => {
    const slots = new RunSlots(0, 0);
    for (let i = 0; i < 50; i++) expect(slots.acquire("a", "s").ok).toBe(true);
  });
});

describe("M5: one shared pool per source", () => {
  const fakeConn = () => {
    const c = { closed: 0, close: async () => void c.closed++ };
    return c;
  };

  it("opens once, reuses it across runs and shares a pending open", async () => {
    const pools = new SourcePools(60_000, () => 0);
    const opened: ReturnType<typeof fakeConn>[] = [];
    const open = async () => {
      await new Promise((r) => setTimeout(r, 5));
      const c = fakeConn();
      opened.push(c);
      return c as never;
    };
    await Promise.all([1, 2, 3].map(() => pools.use("s1", "fp", open, async () => undefined)));
    await pools.use("s1", "fp", open, async () => undefined);
    expect(opened).toHaveLength(1);
    await pools.use("s2", "fp", open, async () => undefined);
    expect(opened).toHaveLength(2);
    await pools.closeAll();
    expect(opened.map((c) => c.closed)).toEqual([1, 1]);
  });

  it("replaces the pool when the source changed, closes on drop, and does not cache a failed open", async () => {
    const pools = new SourcePools(60_000, () => 0);
    const made: ReturnType<typeof fakeConn>[] = [];
    const open = async () => {
      const c = fakeConn();
      made.push(c);
      return c as never;
    };
    await pools.use("s", "v1", open, async () => undefined);
    await pools.use("s", "v2", open, async () => undefined);
    expect(made.map((c) => c.closed)).toEqual([1, 0]);
    await pools.drop("s");
    expect(made.map((c) => c.closed)).toEqual([1, 1]);
    await expect(pools.use("s", "v3", async () => Promise.reject(new Error("down")), async () => undefined)).rejects.toThrow("down");
    await pools.use("s", "v3", open, async () => undefined);
    expect(made).toHaveLength(3);
    await pools.closeAll();
  });

  it("closes a pool that has been idle, but not one in use, and the key never holds the url", async () => {
    let t = 0;
    const pools = new SourcePools(1000, () => t);
    const c = fakeConn();
    let release!: () => void;
    const busy = pools.use("s", "fp", async () => c as never, () => new Promise<void>((r) => (release = r)));
    await new Promise((r) => setTimeout(r, 5));
    t = 5000;
    await pools.sweep();
    expect(c.closed).toBe(0);
    release();
    await busy;
    t = 5500; // 500 ms after its last use
    await pools.sweep();
    expect(c.closed).toBe(0);
    t = 6000;
    await pools.sweep();
    expect(c.closed).toBe(1);
    expect(pools.size).toBe(0);
    // a pool is found by the id of the source, never by an address
    const id = "00000000-0000-4000-8000-000000000001";
    await pools.use(id, "f".repeat(64), async () => fakeConn() as never, async () => undefined);
    expect([...pools.keys()]).toEqual([id]);
    await pools.closeAll();
  });

  it("retireSource closes an idle pool at once and one in use when its run ends", async () => {
    const pools = new SourcePools(60_000, () => 0);
    const made: ReturnType<typeof fakeConn>[] = [];
    const open = async () => {
      const c = fakeConn();
      made.push(c);
      return c as never;
    };
    await pools.use("idle", "v", open, async () => undefined);
    await pools.retireSource("idle");
    expect([made[0]!.closed, pools.size]).toEqual([1, 0]);
    let release!: () => void;
    const running = pools.use("busy", "v", open, () => new Promise<void>((r) => (release = r)));
    await new Promise((r) => setTimeout(r, 5));
    await pools.retireSource("busy");
    expect([made[1]!.closed, pools.size]).toEqual([0, 0]);
    release();
    await running;
    expect(made[1]!.closed).toBe(1);
    await pools.closeAll();
  });
});
