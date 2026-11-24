import { afterEach, describe, expect, it, vi } from "vitest";
import { DataError, postgresCapabilities, type DataSourceAdapter } from "../src/index.js";
import { runConformance, conformanceFixture, injectionCorpus } from "../src/conformance/index.js";

const stub = (over: Partial<DataSourceAdapter<never>> = {}): DataSourceAdapter<never> => ({
  type: "stub",
  capabilities: postgresCapabilities,
  connect: async () => ({ adapterType: "stub", close: async () => undefined }),
  introspect: async () => ({ namespace: "n", tables: [], truncated: false }),
  compile: () => {
    throw new Error("not implemented");
  },
  execute: async () => {
    throw new Error("not implemented");
  },
  ...over,
});
const subject = (adapter: DataSourceAdapter<never>) => {
  const calls = { setup: 0, teardown: 0 };
  return {
    calls,
    s: { name: "stub", adapter, setup: async () => { calls.setup++; return { config: {}, teardown: async () => void calls.teardown++ }; } },
  };
};

afterEach(() => vi.useRealTimers());

describe("runConformance without a database", () => {
  it("rejects an invalid subject", async () => {
    await expect(runConformance({} as never)).rejects.toMatchObject({ code: "invalid_config" });
    await expect(runConformance(null as never)).rejects.toBeInstanceOf(DataError);
  });
  it("setup and teardown once, failing checks do not throw", async () => {
    const { s, calls } = subject(stub());
    const report = await runConformance(s);
    expect(report.ok).toBe(false);
    expect(report.results).toHaveLength(28);
    expect(calls).toEqual({ setup: 1, teardown: 1 });
    for (const r of report.results.filter((x) => x.status === "failed")) expect(r.error).toMatch(/^[^\n]{1,300}$/);
  });
  it("a connect that throws a plain Error still gives a report and a teardown", async () => {
    const { s, calls } = subject(stub({ connect: async () => { throw new Error("boom"); } }));
    const report = await runConformance(s);
    expect(report.failed).toBe(28);
    expect(calls.teardown).toBe(1);
  });
  it("a check that hangs fails after 30 seconds and the others still report", async () => {
    vi.useFakeTimers();
    const { s } = subject(stub({ introspect: () => new Promise(() => undefined) }));
    let finished = false;
    const done = runConformance(s).finally(() => { finished = true; });
    for (let i = 0; i < 100 && !finished; i++) await vi.advanceTimersByTimeAsync(1_000);
    const report = await done;
    const shape = report.results.find((r) => r.id === "introspect.shape")!;
    expect(shape.status).toBe("failed");
    expect(shape.error).toContain("30 seconds");
    expect(report.results).toHaveLength(28);
  });
  it("docs/data-sources.md lists exactly the checks of the suite and the count it states", async () => {
    const { readFileSync } = await import("node:fs");
    const doc = readFileSync(new URL("../../../docs/data-sources.md", import.meta.url), "utf8");
    const { s } = subject(stub());
    const ids = (await runConformance(s)).results.map((r) => r.id);
    const line = /The (\d+) checks, in order: (.*?)\. A check that/.exec(doc.replace(/\n/g, " "));
    expect(line, "the checks sentence").not.toBeNull();
    expect(Number(line![1])).toBe(ids.length);
    expect(line![2]!.split(", ").map((x) => x.replace(/`/g, ""))).toEqual(ids);
  });
  it("exports the fixture and the corpus", () => {
    expect(conformanceFixture.tables[0]!.rows).toHaveLength(12);
    expect(conformanceFixture.tables[1]!.rows).toHaveLength(2);
    expect(Object.isFrozen(conformanceFixture)).toBe(true);
    expect(injectionCorpus.length).toBeGreaterThan(60);
  });
  it("the fixture has the 12 and 2 rows of the spec, with their columns and nullability", () => {
    const events: unknown[][] = [
      [1, "signup", 10.5, "2026-01-05T10:00:00Z", true, "first"], [2, "signup", 20, "2026-01-20T12:30:00Z", true, null],
      [3, "purchase", 99.99, "2026-01-21T09:15:00Z", true, "100% sure"], [4, "purchase", 150, "2026-02-02T16:45:00Z", false, "a_b"],
      [5, "purchase", 75.25, "2026-02-14T08:00:00Z", true, null], [6, "refund", -20, "2026-02-15T11:11:00Z", false, "O'Brien"],
      [7, "signup", 0, "2026-02-28T23:59:59Z", true, "back\\slash"], [8, "purchase", 300, "2026-03-01T00:00:00Z", true, null],
      [9, "signup", 5, "2026-03-10T10:10:10Z", false, "x"], [10, "refund", -5.5, "2026-03-11T13:00:00Z", true, null],
      [11, "purchase", 42, "2026-03-31T22:00:00Z", true, "late"], [12, "signup", 12, "2026-04-01T00:00:00Z", true, null],
    ];
    const [ev, acc] = conformanceFixture.tables;
    expect(ev!.rows).toEqual(events);
    expect(acc!.rows).toEqual([[1, "a@example.com"], [2, "b@example.com"]]);
    expect(ev!.columns.map((c) => [c.name, c.type, c.nullable])).toEqual([
      ["id", "number", false], ["kind", "text", false], ["amount", "number", false], ["happened_at", "timestamp", false], ["ok", "boolean", false], ["note", "text", true],
    ]);
    expect(acc!.columns.map((c) => [c.name, c.type, c.nullable])).toEqual([["id", "number", false], ["email", "text", false]]);
  });
  it("the fixture is frozen down to the rows", () => {
    expect(Object.isFrozen(conformanceFixture.tables)).toBe(true);
    for (const t of conformanceFixture.tables) for (const o of [t, t.rows, t.rows[0]]) expect(Object.isFrozen(o), t.name).toBe(true);
  });
  it("a check that throws a non-Error value is failed and the others still run", async () => {
    const { s } = subject(stub({ introspect: async () => { throw 42; } }));
    const report = await runConformance(s);
    expect(report.results.find((r) => r.id === "introspect.shape")?.status).toBe("failed");
    expect(report.results).toHaveLength(28);
  });
  it("the report survives JSON, its counts add up and it holds no secret", async () => {
    const { s } = subject(stub());
    const report = await runConformance({ ...s, badConfigs: [{ config: { url: "postgres://u:pw-canary-3@127.0.0.1:1/db" }, secret: "pw-canary-3" }] });
    expect(JSON.parse(JSON.stringify(report))).toEqual(report);
    expect(report.passed + report.failed + report.skipped).toBe(report.results.length);
    expect(JSON.stringify(report)).not.toContain("pw-canary-3");
  });
  it("the conformance entry does not load the pg driver", async () => {
    const { readFileSync, readdirSync } = await import("node:fs");
    const dir = new URL("../src/conformance/", import.meta.url);
    for (const f of readdirSync(dir)) {
      const text = readFileSync(new URL(f, dir), "utf8");
      expect(text, f).not.toMatch(new RegExp(`from "${["p", "g"].join("")}"|from "\\.\\./postgres|from "node:`));
    }
  });
  it("the fixture aggregates", () => {
    const events = conformanceFixture.tables[0]!.rows;
    expect(events.reduce((a, r) => a + (r[2] as number), 0)).toBeCloseTo(689.24, 9);
    expect(new Set(events.map((r) => r[1])).size).toBe(3);
    expect(events.filter((r) => r[4] === false).map((r) => r[0])).toEqual([4, 6, 9]);
    expect(events.filter((r) => r[5] === null).map((r) => r[0])).toEqual([2, 5, 8, 10, 12]);
  });
});
