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
    expect(report.results).toHaveLength(18);
    expect(calls).toEqual({ setup: 1, teardown: 1 });
    for (const r of report.results.filter((x) => x.status === "failed")) expect(r.error).toMatch(/^[^\n]{1,300}$/);
  });
  it("a connect that throws a plain Error still gives a report and a teardown", async () => {
    const { s, calls } = subject(stub({ connect: async () => { throw new Error("boom"); } }));
    const report = await runConformance(s);
    expect(report.failed).toBe(18);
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
    expect(report.results).toHaveLength(18);
  });
  it("exports the fixture and the corpus", () => {
    expect(conformanceFixture.tables[0]!.rows).toHaveLength(12);
    expect(conformanceFixture.tables[1]!.rows).toHaveLength(2);
    expect(Object.isFrozen(conformanceFixture)).toBe(true);
    expect(injectionCorpus.length).toBeGreaterThan(60);
  });
  it("the fixture aggregates", () => {
    const events = conformanceFixture.tables[0]!.rows;
    expect(events.reduce((a, r) => a + (r[2] as number), 0)).toBeCloseTo(689.24, 9);
    expect(new Set(events.map((r) => r[1])).size).toBe(3);
    expect(events.filter((r) => r[4] === false).map((r) => r[0])).toEqual([4, 6, 9]);
    expect(events.filter((r) => r[5] === null).map((r) => r[0])).toEqual([2, 5, 8, 10, 12]);
  });
});
