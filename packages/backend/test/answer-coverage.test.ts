import { describe, expect, it } from "vitest";
import { answerCoverage, countAnswers } from "../src/api/answer-coverage.js";

const col = (name: string, type: string) => ({ name, type });
const SCHEMA = { tables: [{ name: "sales", columns: [col("amount", "number"), col("issued_on", "date"), col("vat_included", "boolean")] }] };
const TWO_DATES = { tables: [{ name: "sales", columns: [...SCHEMA.tables[0]!.columns, col("paid_on", "date")] }] };
const vat = (value: boolean) => [{ field: "vat_included", op: "eq", value }];
const ALL = { n: 3044, lo: "2026-01-01", hi: "2026-12-31" };
const WITHOUT = { n: 2096, lo: "2026-01-01", hi: "2026-08-31" };
const WITH = { n: 948, lo: "2026-09-01", hi: "2026-12-31" };
type Spec = { table: string; measures: { alias: string }[]; filters: unknown[] };

async function run(filters: unknown[][], answers: (object | Error)[], o: { schema?: object; hidden?: string[]; check?: () => void } = {}) {
  const specs: Spec[] = [];
  const ask = async (s: object) => {
    specs.push(s as Spec);
    const a = answers[specs.length - 1];
    if (a instanceof Error) throw a;
    return a ? [a as Record<string, unknown>] : [];
  };
  const out = countAnswers(ask, o.check ?? (() => undefined), (o.schema ?? SCHEMA) as never, o.hidden ?? [], "s", { table: "sales", filters } as never);
  return { out: await out.catch((e: Error) => e.message), specs };
}

describe("the rows of each answer", () => {
  it("two bases and all rows: counts, the months of each, and mixed for the one with no filter", async () => {
    const { out, specs } = await run([vat(false), vat(true), []], [ALL, WITHOUT, WITH]);
    expect(out).toEqual({ coverage: [
      { rows: 2096, total: 3044, from: "2026-01-01", until: "2026-08-31" },
      { rows: 948, total: 3044, from: "2026-09-01", until: "2026-12-31" },
      { rows: 3044, total: 3044, mixed: true },
    ] });
    expect(specs.map((s) => s.filters)).toEqual([[], vat(false), vat(true)]);
  });
  it("equal lists: no coverage and no query", async () => {
    expect(await run([[], [], []], [])).toEqual({ out: undefined, specs: [] });
    expect(await run([vat(true), vat(true)], [])).toEqual({ out: undefined, specs: [] });
  });
  it("the table's own span, no row, two date columns, a hidden date: no dates", async () => {
    const dates = async (...a: Parameters<typeof run>) => ((await run(...a)).out as { coverage: object[] }).coverage[0];
    expect(await dates([vat(true), []], [ALL, { ...ALL, n: 9 }])).toEqual({ rows: 9, total: 3044 });
    expect(await dates([vat(true), []], [ALL, { n: 0, lo: null, hi: null }])).toEqual({ rows: 0, total: 3044 });
    for (const o of [{ schema: TWO_DATES }, { hidden: ["issued_on"] }]) {
      const { out, specs } = await run([vat(true), []], [{ n: 3044 }, { n: 948 }], o);
      expect(out).toMatchObject({ coverage: [{ rows: 948, total: 3044 }, { mixed: true }] });
      expect(specs.every((s) => s.measures.length === 1)).toBe(true);
    }
  });
  it("the dates of the table cross a year: marked, also when those of an answer do not", async () => {
    expect((await run([vat(true), []], [{ ...ALL, hi: "2027-02-01" }, WITH])).out).toMatchObject({ coverageYears: true });
  });
  it("a filter the schema refuses: no query; a failed count: nothing", async () => {
    const check = () => { throw new Error("unknown column"); };
    expect(await run([vat(true), []], [], { check })).toEqual({ out: "unknown column", specs: [] });
    expect((await run([vat(true), []], [ALL, new Error("timeout")])).out).toBe("timeout");
  });
});

describe("the question without coverage", () => {
  const warned: unknown[] = [];
  const deps = (query: () => Promise<unknown>) => ({ pool: { query }, log: { warn: (x: unknown) => warned.push(x) } }) as never;
  const rows = { table: "sales", filters: [vat(true), []] };
  it("no rows from the model: nothing is read; a read that fails does not fail the turn", async () => {
    const never = () => { throw new Error("read"); };
    expect(await answerCoverage(deps(never), {} as never, SCHEMA as never, [], undefined)).toBeUndefined();
    expect(warned).toEqual([]);
    expect(await answerCoverage(deps(() => Promise.reject(new Error("gone"))), { id: "1" } as never, SCHEMA as never, [], rows)).toBeUndefined();
    expect(warned).toHaveLength(1);
  });
  it("a read that never ends is given up after 2.5 seconds", async () => {
    const started = performance.now();
    expect(await answerCoverage(deps(() => new Promise(() => undefined)), { id: "1" } as never, SCHEMA as never, [], rows)).toBeUndefined();
    expect(performance.now() - started).toBeGreaterThan(2400);
    expect(performance.now() - started).toBeLessThan(4000);
  });
});
