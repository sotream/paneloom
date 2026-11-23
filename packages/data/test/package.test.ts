import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as main from "../src/index.js";
import * as conformance from "../src/conformance/index.js";
import * as testing from "../src/testing/index.js";
import { DataError, createAdapterRegistry, createPostgresAdapter, dataErrorCodes, defaultLimits, postgresCapabilities } from "../src/index.js";

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), "utf8");
const pkg = JSON.parse(read("../package.json"));
const frozen = (v: unknown): boolean => typeof v !== "object" || v === null || (Object.isFrozen(v) && Object.values(v).every(frozen));

describe("package", () => {
  it("dependencies and exports", () => {
    expect(Object.keys(pkg.dependencies).sort()).toEqual(["@paneloom/catalog", "mysql2", "pg"]);
    expect(pkg.dependencies["@paneloom/catalog"]).toBe("workspace:*");
    expect(pkg.dependencies.pg).toMatch(/^\d+\.\d+\.\d+$/);
    expect(pkg.dependencies.mysql2).toMatch(/^\d+\.\d+\.\d+$/); // one exact version, no range
    expect(Object.keys(pkg.exports)).toEqual([".", "./conformance", "./testing"]);
    // the test-only helpers are exported for the workspace but never published, so they are not in the image
    expect(pkg.files).toEqual(["dist", "!dist/testing", "!dist/conformance"]);
    for (const s of ["lint", "typecheck", "test", "test:integration", "build"]) expect(pkg.scripts[s]).toBeTruthy();
  });
  it("@types/pg is a dev dependency with an exact version", () => {
    expect(pkg.devDependencies["@types/pg"]).toMatch(/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/);
  });
  it("workspace edges and package list", () => {
    expect(JSON.parse(read("../../catalog/package.json")).dependencies?.["@paneloom/data"]).toBeUndefined();
    expect(pkg.name).toBe("@paneloom/data");
    expect(pkg.private).toBe(true);
    expect(pkg.type).toBe("module");
  });
});

describe("public API", () => {
  it("values exist", () => {
    for (const n of ["createPostgresAdapter", "postgresCapabilities", "createAdapterRegistry", "DataError", "dataErrorCodes", "defaultLimits", "assertSingleSelect", "toSourceSchema", "analyzeCsv", "scanCsv", "loadCsv", "dropDataset", "sanitizeIdentifier", "csvDefaultLimits"])
      expect(main, n).toHaveProperty(n);
    for (const n of ["runConformance", "conformanceFixture", "injectionCorpus"]) expect(conformance, n).toHaveProperty(n);
    expect(testing).toHaveProperty("unsafeExecuteForTests");
    expect(Object.keys(testing)).toEqual(["unsafeExecuteForTests"]);
  });
  it("no raw SQL in the main entry", () => {
    expect(main).not.toHaveProperty("unsafeExecuteForTests");
    expect(main).not.toHaveProperty("withTransaction");
    const conn = Object.getOwnPropertyNames((main as Record<string, unknown>)["PostgresConnection"] ?? {});
    expect(conn).toEqual([]);
  });
  it("adapter shape and capabilities", () => {
    const a = createPostgresAdapter();
    expect(a.type).toBe("postgres");
    expect(a.capabilities).toEqual(postgresCapabilities);
    for (const m of ["connect", "introspect", "compile", "execute"] as const) expect(typeof a[m]).toBe("function");
    expect(postgresCapabilities).toEqual({
      aggregations: ["count", "count_distinct", "sum", "avg", "min", "max"],
      operators: ["eq", "neq", "gt", "gte", "lt", "lte", "contains", "starts_with", "in", "not_in", "between", "is_null", "is_not_null"],
      buckets: ["hour", "day", "week", "month", "quarter", "year"],
      features: { ilike: true, percentile: true, windowFunctions: true },
    });
    expect(frozen(postgresCapabilities)).toBe(true);
  });
  it("default limits", () => {
    expect(defaultLimits).toEqual({ timeoutMs: 15000, maxRows: 10000 });
  });
});

describe("DataError", () => {
  it("shape", () => {
    const e = new DataError("unknown_table", "line1\nline2 " + "x".repeat(400), { path: "/table", sqlState: "42P01" });
    expect(e).toBeInstanceOf(Error);
    expect(e.name).toBe("DataError");
    expect(e.message).toMatch(/^[^\n]{1,300}$/);
    expect(JSON.parse(JSON.stringify(e))).toEqual({ code: "unknown_table", message: e.message, path: "/table", sqlState: "42P01" });
    expect(JSON.parse(JSON.stringify(new DataError("timeout", "x")))).toEqual({ code: "timeout", message: "x" });
  });
  it("code list", () => {
    expect(dataErrorCodes).toHaveLength(39);
    expect(new Set(dataErrorCodes).size).toBe(39);
  });
});

describe("registry", () => {
  const fake = (type: string) => ({ type, capabilities: postgresCapabilities, connect: async () => ({ adapterType: type, close: async () => undefined }), introspect: async () => ({ namespace: "n", tables: [], truncated: false }), compile: () => ({ sql: "", params: [], columns: [] }), execute: async () => ({ columns: [], rows: [], rowCount: 0, truncated: false, durationMs: 0 }) });
  it("default and third party", () => {
    const r = createAdapterRegistry();
    expect(r.types()).toEqual(["postgres", "mysql"]);
    expect(r.get("postgres")?.type).toBe("postgres");
    expect(r.get("nope")).toBeUndefined();
    const f = fake("fake");
    r.register(f as never);
    expect(r.types()).toEqual(["postgres", "mysql", "fake"]);
    expect(r.get("fake")).toBe(f);
  });
  it("registries are independent of each other", () => {
    createAdapterRegistry().register(fake("fake") as never);
    expect(createAdapterRegistry().types()).toEqual(["postgres", "mysql"]);
  });
  it("rejections", () => {
    const r = createAdapterRegistry();
    const { execute: _e, ...noExecute } = fake("noexec");
    void _e;
    for (const a of [fake("postgres"), fake("Bad Type"), noExecute])
      expect(() => r.register(a as never)).toThrowError(expect.objectContaining({ code: "invalid_config" }));
    expect(r.types()).toEqual(["postgres", "mysql"]);
  });
});

describe("documentation", () => {
  const doc = read("../../../docs/data-sources.md");
  it("has every code and the key words", () => {
    for (const c of dataErrorCodes) expect(doc, c).toContain(c);
    expect(doc).toContain("runConformance");
    expect(doc).toContain("CREATE ROLE");
    expect(doc).toMatch(/read-only enforcement/i);
    expect(doc).toContain("unsafeExecuteForTests");
  });
  it("documents the limits, their defaults, the value mapping and roleWritable", () => {
    const compact = doc.replace(/[ ,_]/g, "");
    for (const w of ["timeoutMs", "maxRows", "15000", "10000"]) expect(compact, w).toContain(w);
    expect(doc).toMatch(/bigint/i);
    expect(doc).toMatch(/numeric/i);
    expect(doc).toMatch(/timestamp/i);
    expect(doc).toContain("roleWritable");
  });
  it("has a read-only section that names the layers and calls unsafeExecuteForTests tests-only", () => {
    const parts = doc.split(/^(?=#{1,6} )/m);
    const at = parts.findIndex((p) => /^#{1,6} .*read.?only/im.test(p.split("\n")[0] ?? ""));
    expect(at, "no heading about read-only enforcement").toBeGreaterThanOrEqual(0);
    const all = parts.slice(at).join("");
    expect(all).toMatch(/unsafeExecuteForTests/);
    expect(all).toMatch(/tests? only|only (for|in) tests/i);
    expect(all).toMatch(/assertSingleSelect/);
    expect(all).toMatch(/role/i);
    expect(all).toMatch(/READ ONLY|read-only transaction|default_transaction_read_only/i);
    expect(all).toMatch(/compile/i);
  });
  it("lists the 18 check ids", () => {
    const ids = ["introspect.shape", "introspect.samples", "compile.shape", "compile.rejects-unknown", "compile.unsupported-capability", "compile.parameters-only", "compile.injection-corpus", "execute.results", "execute.types", "execute.row-cap", "execute.timeout", "execute.cancel", "execute.reusable", "readonly.forged-compiled", "readonly.write-forms", "readonly.attempt-write", "connect.invalid", "close.idempotent"];
    for (const id of ids) expect(doc, id).toContain(id);
  });
  it("role script statements", () => {
    const script = /```sql\n([\s\S]*?)```/.exec(doc)?.[1] ?? "";
    for (const s of ["NOSUPERUSER", "GRANT SELECT ON ALL TABLES IN SCHEMA", "ALTER DEFAULT PRIVILEGES", "default_transaction_read_only", "statement_timeout"]) expect(script).toContain(s);
    expect(script).not.toMatch(/\b(INSERT|UPDATE|DELETE|TRUNCATE|ALL PRIVILEGES|CREATE ON)\b/);
    expect(script).not.toMatch(/GRANT[^;]*\bCREATE\b/);
  });
});

describe("workflow and compose", () => {
  const wf = read("../../../.github/workflows/ci.yaml");
  it("has the data job", () => {
    expect(wf).toMatch(/^ {2}data:/m);
    expect(wf).toContain("pnpm --filter @paneloom/data test:integration");
    const jobs = [...wf.matchAll(/^ {2}([a-z]+):/gm)].map((m) => m[1]);
    for (const j of ["check", "integration", "audit", "image", "manifests", "data"]) expect(jobs).toContain(j);
  });
  it("keeps the rules", () => {
    const section = wf.slice(wf.search(/^ {2}data:/m));
    expect(section).not.toMatch(/continue-on-error|\|\| true|docker login|login-action|--push|push: true/);
    expect(wf).not.toMatch(/(?<![-\w])secrets\.(?!GITHUB_TOKEN)/);
  });
  it("test image is the compose image", () => {
    const compose = read("../../../deploy/compose.yaml");
    const image = /image:\s*(postgres:\S+@sha256:[0-9a-f]{64})/.exec(compose)?.[1];
    expect(image).toBeTruthy();
    expect(read("../test/global-setup.ts")).toContain("deploy/compose.yaml");
  });
});
