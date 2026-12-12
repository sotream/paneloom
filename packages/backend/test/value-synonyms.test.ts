import { describe, expect, it } from "vitest";
import { cityKeysOf } from "@paneloom/data";
import { due, expand, itemsOf, SynonymCache } from "../src/api/synonyms.js";
import type { RuleRecord } from "../src/api/value-rules.js";

const r = (value: string, rows = 1) => ({ value, rows });
const rec = (kind: "merge" | "kept", values: string[], name: string | null = null, id = "r1"): RuleRecord => ({ id, kind, table_name: "t", column_name: "city", name, values } as RuleRecord);
const keys = (rows: ReturnType<typeof r>[]) => cityKeysOf(rows)!;
const dirty = [r("Kyiv", 3), r("kyiv", 2), r("Kyiv ", 1), r("Kiev", 2), r("Київ", 2), r("Lviv", 1)];

describe("itemsOf: what is sent", () => {
  it("the representative of each key; a spelling that another representative stands for is not sent", () => {
    expect(itemsOf(keys(dirty), [])!.map((i) => i.sent).sort()).toEqual(["Kiev", "Kyiv", "Lviv", "Київ"]);
  });
  it("a rule's name stands for the spellings the rule holds", () => {
    const items = itemsOf(keys(dirty), [rec("merge", ["Kyiv", "kyiv", "Kyiv "], "Kyiv city")])!;
    expect(items.map((i) => i.sent).sort()).toEqual(["Kiev", "Kyiv city", "Lviv", "Київ"]);
  });
  it("a key whose representative is a rule's name: its spellings are offered in Add to, not lost", () => {
    const items = itemsOf(keys([r("Kyiv", 5), r("Kyiv "), r("Lviv"), r("Kiev")]), [rec("merge", ["Kyiv "], "Kyiv")])!;
    expect(items.find((i) => i.rule)!.fresh!.map((v) => v.value)).toEqual(["Kyiv"]);
    const [g] = expand([["Kyiv", "Kiev"]], items, []);
    expect(g).toMatchObject({ name: "Kyiv", add: "r1" });
    expect(g!.values.map((v) => v.value).sort()).toEqual(["Kiev", "Kyiv"]);
  });
  it("over the cap (a rule name of 65 characters) gives nothing", () => {
    expect(itemsOf(keys(dirty), [rec("merge", ["Kyiv"], "x".repeat(65))])).toBeUndefined();
  });
});

describe("due: when a request is worth making", () => {
  it("fewer than two things, all rules, or all held by kept records: no", () => {
    expect(due(itemsOf(keys([r("Kyiv")]), [])!, [])).toBe(false);
    expect(due(itemsOf(keys([r("Kyiv"), r("Kiev")]), [rec("merge", ["Kyiv", "Kiev"], "K")])!, [])).toBe(false);
    expect(due(itemsOf(keys([r("Kyiv"), r("Kiev")]), [])!, [rec("kept", ["Kyiv", "Kiev"])])).toBe(false);
    expect(due(itemsOf(keys([r("Kyiv"), r("Kiev")]), [])!, [])).toBe(true);
  });
});

describe("expand: the model's answer back to the raw spellings", () => {
  const items = itemsOf(keys(dirty), [])!;
  it("a good answer: all raw spellings of Kyiv with Kiev and Київ, named by the code", () => {
    const [g] = expand([["Kiev", "Київ", "Kyiv"]], items, []);
    expect(g!.values.map((v) => v.value).sort()).toEqual(["Kiev", "Kyiv", "Kyiv ", "kyiv", "Київ"].sort());
    expect(g!.values).toHaveLength(5);
    expect(g!.name).toBe("Kyiv");
    expect(g!.rows).toBe(10);
  });
  it("a string that was not sent is no member; a group left with one is no group", () => {
    expect(expand([["Kyiv", "Kyiv, Ukraine"]], items, [])).toEqual([]);
  });
  it("a group that a kept record holds is dropped", () => {
    expect(expand([["Kiev", "Kyiv"]], items, [rec("kept", ["Kyiv", "kyiv", "Kyiv ", "Kiev"])])).toEqual([]);
  });
  it("the group with the most rows comes first", () => {
    const [a, b] = expand([["Kiev", "Lviv"], ["Kyiv", "Київ"]], items, []);
    expect([a!.rows, b!.rows]).toEqual([8, 3]);
  });
  it("a group with a rule's name is an Add to group of the other spellings; two rules in one group are dropped", () => {
    const withRule = itemsOf(keys(dirty), [rec("merge", ["Kyiv", "kyiv", "Kyiv "], "Kyiv city")])!;
    const [g] = expand([["Kyiv city", "Kiev"]], withRule, []);
    expect(g).toMatchObject({ name: "Kyiv city", add: "r1", rows: 2 });
    expect(g!.values.map((v) => v.value)).toEqual(["Kiev"]);
    const two = itemsOf(keys(dirty), [rec("merge", ["Kyiv"], "A", "a"), rec("merge", ["Kiev"], "B", "b")])!;
    expect(expand([["A", "B"]], two, [])).toEqual([]);
  });
});

describe("SynonymCache", () => {
  const key = SynonymCache.key("s1", "t", "city", ["Kyiv", "Kiev"]);
  it("keeps an answer 60 minutes, a failure 60 seconds, an empty answer too", () => {
    const c = new SynonymCache();
    c.set(key, [], 0);
    expect(c.get(key, 59 * 60_000)).toEqual([]);
    expect(c.get(key, 60 * 60_000)).toBeUndefined();
    c.set(key, "failed", 0);
    expect(c.get(key, 59_000)).toBe("failed");
    expect(c.get(key, 60_000)).toBeUndefined();
  });
  it("the key is the sorted values: the same set in another order hits, another set misses", () => {
    expect(SynonymCache.key("s1", "t", "city", ["Kiev", "Kyiv"])).toBe(key);
    expect(SynonymCache.key("s1", "t", "city", ["Kiev", "Kyiv", "Lviv"])).not.toBe(key);
  });
  it("holds at most 200 entries, the oldest dropped; a source and all can be dropped", () => {
    const c = new SynonymCache();
    for (let i = 0; i < 201; i++) c.set(SynonymCache.key("s1", "t", "city", [`a${i}`, "b"]), [], i);
    expect(c.size).toBe(200);
    expect(c.get(SynonymCache.key("s1", "t", "city", ["a0", "b"]), 300)).toBeUndefined();
    c.set(SynonymCache.key("s2", "t", "city", ["a", "b"]), [], 1);
    c.drop("s1");
    expect(c.size).toBe(1);
    c.clear();
    expect(c.size).toBe(0);
  });
});
