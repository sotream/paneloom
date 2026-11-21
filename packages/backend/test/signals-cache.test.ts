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
    expect(cache.apply("a", K, s)).toBe(true);
    expect(s.tables[0]).toMatchObject({ rows: 400, columns: [{ duplicates: 20 }, { hasNegative: true }] });
    expect(s.tables[1]).not.toHaveProperty("rows"); // a table the cache does not know
    const gone = { ...bare(), tables: [{ name: "tickets", kind: "table", columns: [{ name: "other", type: "text", nullable: false }] }] } as unknown as Schema;
    cache.apply("a", K, gone);
    expect(gone.tables[0]!.columns[0]).toEqual({ name: "other", type: "text", nullable: false }); // a dropped column takes nothing
  });

  it("expires after 5 minutes", () => {
    const { cache, advance } = setup();
    cache.store("a", K, withChecks());
    advance(5 * MIN);
    expect(cache.has("a", K)).toBe(false);
    expect(cache.apply("a", K, bare())).toBe(false);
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
});
