import { describe, expect, it } from "vitest";
import { type Compiled, type DataSourceAdapter } from "../src/index.js";
import { runConformance } from "../src/conformance/index.js";
import { unsafeExecuteForTests } from "../src/testing/index.js";
import { adapter, postgresSubject } from "./subject.js";

const lit = (v: unknown): string =>
  Array.isArray(v) ? `ARRAY[${v.map(lit).join(", ")}]` : typeof v === "string" ? `'${v.replace(/'/g, "''")}'` : String(v);

// A broken adapter: compile writes the values into the SQL text (params []), execute runs that text through the
// unsafe helper and ignores the time limit and the signal.
const inlining: DataSourceAdapter<never> = {
  type: adapter.type,
  capabilities: adapter.capabilities,
  connect: (c) => adapter.connect(c as never),
  introspect: (c, o) => adapter.introspect(c, o),
  compile(spec, schema) {
    const c = adapter.compile(spec, schema);
    const sql = c.sql.replace(/\$(\d+)/g, (_, n: string) => lit(c.params[Number(n) - 1]));
    return { sql, params: [], columns: c.columns } as Compiled;
  },
  async execute(conn, compiled, limits) {
    const started = Date.now();
    const { rows } = await unsafeExecuteForTests(conn, compiled.sql, []);
    const out = rows.slice(0, limits.maxRows).map((r) => Object.fromEntries(compiled.columns.map((c) => [c.alias, (r[c.alias] ?? null) as never])));
    return { columns: [...compiled.columns], rows: out as never, rowCount: out.length, truncated: rows.length > limits.maxRows, durationMs: Date.now() - started };
  },
};

describe("a conformance run against an adapter that inlines values", () => {
  it("finishes and reports the right checks as failed", async () => {
    const t0 = Date.now();
    const report = await runConformance(postgresSubject({ adapter: inlining as never }));
    const failed = report.results.filter((r) => r.status === "failed").map((r) => r.id);
    console.log(`took ${Date.now() - t0} ms; failed: ${failed.join(", ")}`);
    expect(report.ok).toBe(false);
    expect(failed).toEqual(expect.arrayContaining(["compile.parameters-only", "compile.injection-corpus"]));
    expect(report.results).toHaveLength(18);
    expect(Date.now() - t0).toBeLessThan(150_000);
  }, 170_000);
});
