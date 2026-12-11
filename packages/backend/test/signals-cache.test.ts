import { describe, expect, it } from "vitest";
import type { Schema } from "@paneloom/data";
import { SignalCache } from "../src/api/signals-cache.js";

const MIN = 60_000;
const withChecks = (): Schema => ({
  namespace: "public", truncated: false,
  tables: [{ name: "tickets", kind: "table", rows: 400, columns: [{ name: "ticket_no", type: "text", nullable: false, duplicates: 20 }, { name: "n", type: "number", nullable: false, hasNegative: true }] }],
} as unknown as Schema);
const bare = (): Schema => ({
  namespace: "public", truncated: false,
  tables: [{ name: "tickets", kind: "table", columns: [{ name: "ticket_no", type: "text", nullable: false }, { name: "n", type: "number", nullable: false }] }, { name: "new_table", kind: "table", columns: [] }],
} as unknown as Schema);
const K = SignalCache.key([]);

function setup() {
  let t = 1_000_000;
  const cache = new SignalCache(() => t);
  return { cache, advance: (ms: number) => (t += ms) };
}

describe("the data-check cache", () => {
  it("reuses within 5 minutes, merging onto a fresh schema by name, and holds no value", () => {
    const { cache, advance } = setup();
    cache.store("a", K, withChecks());
    advance(4 * MIN);
    expect(cache.has("a", K)).toBe(true);
    const s = bare();
    cache.apply(cache.take("a", K)!, s);
    expect(s.tables[0]).toMatchObject({ rows: 400, columns: [{ duplicates: 20 }, { hasNegative: true }] });
    expect(s.tables[1]).not.toHaveProperty("rows"); // a table the cache does not know
    const gone = { ...bare(), tables: [{ name: "tickets", kind: "table", columns: [{ name: "other", type: "text", nullable: false }] }] } as unknown as Schema;
    cache.apply(cache.take("a", K)!, gone);
    expect(gone.tables[0]!.columns[0]).toEqual({ name: "other", type: "text", nullable: false }); // a dropped column takes nothing
  });

  it("expires after 5 minutes", () => {
    const { cache, advance } = setup();
    cache.store("a", K, withChecks());
    advance(5 * MIN);
    expect(cache.has("a", K)).toBe(false);
    expect(cache.take("a", K)).toBeUndefined();
    expect(cache.size).toBe(0);
  });

  it("drops one source, or all", () => {
    const { cache } = setup();
    cache.store("a", K, withChecks());
    cache.store("b", K, withChecks());
    cache.drop("a");
    expect(cache.has("a", K)).toBe(false);
    expect(cache.has("b", K)).toBe(true);
    cache.clear();
    expect(cache.has("b", K)).toBe(false);
  });

  it("misses when a hidden column is added (and when the order of the list differs it does not)", () => {
    const { cache } = setup();
    cache.store("a", K, withChecks());
    expect(cache.has("a", SignalCache.key(["ticket_no"]))).toBe(false);
    cache.store("a", SignalCache.key(["x", "y"]), withChecks());
    expect(cache.has("a", SignalCache.key(["y", "x"]))).toBe(true);
  });

  it("holds at most 200 sources, the oldest dropped first", () => {
    const { cache } = setup();
    for (let i = 0; i < 201; i++) cache.store(`s${i}`, K, withChecks());
    expect(cache.size).toBe(200);
    expect(cache.has("s0", K)).toBe(false);
    expect(cache.has("s1", K)).toBe(true);
    expect(cache.has("s200", K)).toBe(true);
  });

  it("a drop or a clear during an in-flight miss leaves no entry", () => {
    const { cache } = setup();
    const stamp = cache.stamp("a");
    cache.drop("a");
    cache.store("a", K, withChecks(), stamp);
    expect(cache.size).toBe(0);
    const s2 = cache.stamp("a");
    cache.clear();
    cache.store("a", K, withChecks(), s2);
    expect(cache.size).toBe(0);
    cache.store("a", K, withChecks(), cache.stamp("a"));
    expect(cache.size).toBe(1);
    cache.drop("b"); // another source does not disturb it
    const s3 = cache.stamp("a");
    cache.drop("b");
    cache.store("a", K, withChecks(), s3);
    expect(cache.size).toBe(1);
  });

  it("a taken entry still applies after it expired mid-read", () => {
    const { cache, advance } = setup();
    cache.store("a", K, withChecks());
    const e = cache.take("a", K)!;
    advance(6 * MIN);
    const s = bare();
    cache.apply(e, s);
    expect(s.tables[0]).toMatchObject({ rows: 400 });
  });
});

describe("the variants part of the cache (value-variants)", () => {
  const withVariants = (): Schema => ({
    namespace: "public", truncated: false,
    tables: [{ name: "tickets", kind: "table", columns: [
      { name: "ticket_no", type: "text", nullable: false, variants: { groups: [{ name: "A", rows: 3, values: [{ value: "A", rows: 2 }, { value: "a", rows: 1 }] }] } },
      { name: "hidden", type: "text", nullable: false, redacted: true, variants: { groups: [] } },
    ] }],
  } as unknown as Schema);

  it("stores and applies by name, never a hidden column, and keeps the data-check part (and the reverse)", () => {
    const { cache } = setup();
    cache.store("a", K, withChecks());
    cache.storeVariants("a", K, withVariants());
    expect(cache.take("a", K)).toBeDefined(); // the data-check part stays
    const s = bare();
    cache.applyVariants(cache.takeVariants("a", K)!, s);
    expect(s.tables[0]!.columns[0]).toMatchObject({ variants: { groups: [{ name: "A" }] } });
    expect(JSON.stringify(s)).not.toContain("hidden");
    // applying the data checks never carries variants
    const p = bare();
    cache.apply(cache.take("a", K)!, p);
    expect(JSON.stringify(p)).not.toContain("variants");
    cache.store("a", K, withChecks()); // storing the checks keeps the variants
    expect(cache.takeVariants("a", K)).toBeDefined();
    expect(cache.size).toBe(1);
  });

  it("expires after 5 minutes on its own, misses on another key, drops with the source and clears with the settings", () => {
    const { cache, advance } = setup();
    cache.storeVariants("a", K, withVariants());
    expect(cache.takeVariants("a", SignalCache.key(["x"]))).toBeUndefined();
    advance(4 * MIN);
    cache.store("a", K, withChecks());
    advance(2 * MIN);
    expect(cache.takeVariants("a", K)).toBeUndefined(); // expired
    expect(cache.take("a", K)).toBeDefined(); // the checks, 2 minutes old
    cache.storeVariants("a", K, withVariants());
    cache.drop("a");
    expect(cache.takeVariants("a", K)).toBeUndefined();
    cache.storeVariants("b", K, withVariants());
    cache.clear();
    expect(cache.takeVariants("b", K)).toBeUndefined();
    expect(cache.size).toBe(0);
  });

  it("a drop meanwhile makes a late store a no-op, and the cap is on sources, not parts", () => {
    const { cache } = setup();
    const stamp = cache.stamp("a");
    cache.drop("a");
    cache.storeVariants("a", K, withVariants(), stamp);
    expect(cache.takeVariants("a", K)).toBeUndefined();
    for (let i = 0; i < 201; i++) {
      cache.store(`s${i}`, K, withChecks());
      cache.storeVariants(`s${i}`, K, withVariants());
    }
    expect(cache.size).toBe(200);
  });
});
