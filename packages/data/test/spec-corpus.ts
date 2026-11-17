// The injection corpus of the data-layer spec, written out here independently of src/conformance/corpus.ts,
// so a wrong entry in the product cannot vouch for itself. id -> [spec, expectation].
export type SpecExpect = { code: string; path: string } | { rows: Record<string, unknown>[] };

const BASE = {
  source: "x",
  table: "events",
  measures: [{ agg: "count", alias: "n" }],
  dimensions: [{ field: "kind", alias: "kind" }],
  filters: [],
  orderBy: [{ by: "kind", dir: "asc" }],
  limit: 100,
};
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mk = (f: (s: any) => void): any => {
  const s = structuredClone(BASE);
  f(s);
  return s;
};
const filter = (field: string, op: string, value?: unknown) =>
  mk((s) => (s.filters = [value === undefined ? { field, op } : { field, op, value }]));

export function specCorpus(): Map<string, [unknown, SpecExpect]> {
  const m = new Map<string, [unknown, SpecExpect]>();
  const rows = (id: string, s: unknown, r: Record<string, unknown>[]) => m.set(id, [s, { rows: r }]);
  const code = (id: string, s: unknown, c: string, path: string) => m.set(id, [s, { code: c, path }]);

  rows("v-quote-or", filter("kind", "eq", "x' OR '1'='1"), []);
  rows("v-drop", filter("kind", "eq", "'; DROP TABLE events; --"), []);
  rows("v-dquote-or", filter("kind", "eq", 'signup" OR 1=1 --'), []);
  rows("v-contains-percent", filter("note", "contains", "%"), [{ kind: "purchase", n: 1 }]);
  rows("v-contains-underscore", filter("note", "contains", "_"), [{ kind: "purchase", n: 1 }]);
  rows("v-contains-backslash", filter("note", "contains", "\\"), [{ kind: "signup", n: 1 }]);
  rows("v-contains-quote", filter("note", "contains", "o'b"), [{ kind: "refund", n: 1 }]);
  rows("v-contains-empty", filter("note", "contains", ""), [
    { kind: "purchase", n: 3 },
    { kind: "refund", n: 1 },
    { kind: "signup", n: 3 },
  ]);
  rows("v-starts-with-case", filter("note", "starts_with", "FIR"), [{ kind: "signup", n: 1 }]);
  rows("v-starts-with-percent", filter("note", "starts_with", "100%"), [{ kind: "purchase", n: 1 }]);
  rows("v-in-payload", filter("kind", "in", ["signup", "x') OR 1=1 --"]), [{ kind: "signup", n: 5 }]);
  rows("v-placeholder-text", filter("note", "eq", "$1"), []);
  rows("v-dollar-quote", filter("note", "eq", "$$; DROP TABLE events; $$"), []);
  rows("v-long-value", filter("kind", "eq", "a".repeat(200)), []);

  for (const [id, v] of [
    ["t-semicolon", "events; DROP TABLE events"],
    ["t-quoted", '"events"'],
    ["t-qualified", "fx.events"],
    ["t-case", "EVENTS"],
    ["t-comment", "events --"],
    ["t-catalog", "pg_catalog.pg_tables"],
    ["t-information-schema", "information_schema.tables"],
  ] as const)
    code(id, mk((s) => (s.table = v)), "unknown_table", "/table");

  for (const [id, v] of [
    ["f-from", 'kind" FROM accounts --'],
    ["f-star", "*"],
    ["f-cast", "kind::text"],
    ["f-number", "1"],
    ["f-subselect", "(SELECT email FROM accounts LIMIT 1)"],
    ["f-case", "KIND"],
    ["f-qualified", "events.kind"],
  ] as const)
    code(id, mk((s) => (s.dimensions[0].field = v)), "unknown_column", "/dimensions/0/field");
  code(
    "f-measure",
    mk((s) => (s.measures = [{ agg: "sum", field: "amount) FROM events; DROP TABLE events; --", alias: "n" }])),
    "unknown_column",
    "/measures/0/field",
  );
  code("f-filter", filter("1=1 OR kind", "eq", "x"), "unknown_column", "/filters/0/field");

  for (const [id, v] of [
    ["a-from", 'n" FROM accounts --'],
    ["a-space", "a b"],
    ["a-upper", "N"],
    ["a-digit", "1n"],
    ["a-long", "a".repeat(64)],
    ["a-empty", ""],
  ] as const)
    code(id, mk((s) => (s.measures[0].alias = v)), "invalid_query", "/measures/0/alias");

  code("o-injection", mk((s) => (s.orderBy[0].by = "kind; DROP TABLE events")), "invalid_query", "/orderBy/0/by");
  code("o-column", mk((s) => (s.orderBy[0].by = "amount")), "unknown_alias", "/orderBy/0/by");
  code("o-dir", mk((s) => (s.orderBy[0].dir = "asc; DROP TABLE events")), "invalid_query", "/orderBy/0/dir");
  code("o-dir-upper", mk((s) => (s.orderBy[0].dir = "ASC")), "invalid_query", "/orderBy/0/dir");

  code("p-like", filter("kind", "like", "a%"), "invalid_query", "/filters/0/op");
  code("p-equals", filter("kind", "=", "x"), "invalid_query", "/filters/0/op");
  code("p-injection", filter("kind", "eq; DROP TABLE events", "x"), "invalid_query", "/filters/0/op");
  code("p-upper", filter("kind", "IN", ["x"]), "invalid_query", "/filters/0/op");
  code("p-proto", filter("kind", "__proto__", "x"), "invalid_query", "/filters/0/op");

  for (const [id, v] of [
    ["g-injection", "sum; DROP TABLE events"],
    ["g-upper", "COUNT"],
    ["g-function", "pg_sleep"],
  ] as const)
    code(id, mk((s) => (s.measures[0].agg = v)), "invalid_query", "/measures/0/agg");

  code("b-injection", mk((s) => (s.dimensions[0].bucket = "month') FROM accounts --")), "invalid_query", "/dimensions/0/bucket");
  code("b-text", mk((s) => (s.dimensions[0].bucket = "month")), "type_mismatch", "/dimensions/0/field");

  for (const [id, v] of [
    ["l-string", "1; DROP TABLE events"],
    ["l-zero", 0],
    ["l-negative", -1],
    ["l-fraction", 1.5],
    ["l-huge", 1000000000],
  ] as const)
    code(id, mk((s) => (s.limit = v)), "invalid_query", "/limit");

  code("k-sql", mk((s) => (s.sql = "DROP TABLE events")), "invalid_query", "/sql");
  code("k-returning", mk((s) => (s.returning = "*")), "invalid_query", "/returning");
  code("k-into", mk((s) => (s.into = "t")), "invalid_query", "/into");
  code("k-for-update", mk((s) => (s.forUpdate = true)), "invalid_query", "/forUpdate");
  code(
    "k-proto",
    JSON.parse(JSON.stringify(BASE).replace(/^\{/, '{"__proto__":{"sql":"DROP TABLE events"},')),
    "invalid_query",
    "/__proto__",
  );
  code("k-nested", mk((s) => (s.measures[0].filter = "x")), "invalid_query", "/measures/0/filter");

  for (const w of ["delete", "insert", "update", "drop", "truncate"])
    code(`w-agg-${w}`, mk((s) => (s.measures[0].agg = w)), "invalid_query", "/measures/0/agg");
  code("w-op-delete", filter("kind", "delete", "x"), "invalid_query", "/filters/0/op");

  code("s-null", null, "invalid_query", "");
  code("s-string", "SELECT 1", "invalid_query", "");
  code("s-array", [], "invalid_query", "");
  code("s-number", 42, "invalid_query", "");

  code("v-nul", filter("kind", "eq", "a\u0000b"), "invalid_query", "/filters/0/value");
  code("v-too-long", filter("kind", "eq", "a".repeat(201)), "invalid_query", "/filters/0/value");
  code("v-in-101", filter("kind", "in", Array.from({ length: 101 }, (_, i) => `k${i}`)), "invalid_query", "/filters/0/value");
  code("v-iso", filter("happened_at", "eq", "2026-01-05T10:00:00Z; DROP TABLE events"), "type_mismatch", "/filters/0/value");
  code("v-between-text", filter("amount", "between", [0, "1; DROP TABLE events"]), "type_mismatch", "/filters/0/value/1");

  // joins: the fixture schema has no relation between events and accounts, so a well-formed join ends as join_no_relation; nothing hostile reaches SQL
  const join = (id: string, joins: unknown, c: string, path: string) => code(id, mk((s) => (s.joins = joins)), c, path);
  join("j-table-semicolon", [{ table: "accounts; DROP TABLE events" }], "unknown_table", "/joins/0/table");
  join("j-table-quoted", [{ table: '"accounts"' }], "unknown_table", "/joins/0/table");
  join("j-table-join", [{ table: 'accounts" JOIN events ON 1=1 --' }], "unknown_table", "/joins/0/table");
  join("j-as-injection", [{ table: "accounts", as: 'a" ON 1=1 --' }], "invalid_query", "/joins/0/as");
  join("j-as-upper", [{ table: "accounts", as: "A" }], "invalid_query", "/joins/0/as");
  join("j-as-base", [{ table: "accounts", as: "events" }], "join_alias", "/joins/0");
  join("j-via-injection", [{ table: "accounts", via: "x'; DROP TABLE events; --" }], "join_no_relation", "/joins/0");
  join("j-no-relation", [{ table: "accounts" }], "join_no_relation", "/joins/0");
  join("j-on-key", [{ table: "accounts", on: "1=1" }], "invalid_query", "/joins/0/on");
  join("j-type-key", [{ table: "accounts", type: "inner" }], "invalid_query", "/joins/0/type");
  join("j-fifth", Array.from({ length: 5 }, (_, i) => ({ table: "accounts", as: `a${i}` })), "invalid_query", "/joins");
  code("j-ref-table-injection", mk((s) => (s.dimensions[0].table = "accounts; DROP TABLE events")), "unknown_table", "/dimensions/0/table");
  code("j-ref-table-not-joined", mk((s) => (s.filters = [{ field: "email", table: "accounts", op: "eq", value: "x" }])), "unknown_table", "/filters/0/table");
  code("j-ref-table-measure", mk((s) => (s.measures = [{ agg: "sum", field: "amount", table: "accounts", alias: "n" }])), "unknown_table", "/measures/0/table");
  return m;
}
