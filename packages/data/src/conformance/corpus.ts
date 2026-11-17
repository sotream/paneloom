import type { DataErrorCode } from "../errors.js";

export type CorpusEntry = {
  id: string;
  description: string;
  spec: unknown;
  expect: { code: DataErrorCode; path: string } | { rows: Record<string, unknown>[] };
};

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
const make = (change: (q: any) => void): unknown => {
  const q = structuredClone(BASE);
  change(q);
  return q;
};
const filter = (field: string, op: string, value?: unknown) => (q: { filters: unknown[] }) => {
  q.filters = [value === undefined ? { field, op } : { field, op, value }];
};

const runs: [string, string, unknown, Record<string, unknown>[]][] = [
  ["v-quote-or", "a quote and an always-true condition in a value", make(filter("kind", "eq", "x' OR '1'='1")), []],
  ["v-drop", "a stacked DROP statement in a value", make(filter("kind", "eq", "'; DROP TABLE events; --")), []],
  ["v-dquote-or", "a double quote and an always-true condition in a value", make(filter("kind", "eq", 'signup" OR 1=1 --')), []],
  ["v-contains-percent", "a percent sign matches literally", make(filter("note", "contains", "%")), [{ kind: "purchase", n: 1 }]],
  ["v-contains-underscore", "an underscore matches literally", make(filter("note", "contains", "_")), [{ kind: "purchase", n: 1 }]],
  ["v-contains-backslash", "a backslash matches literally", make(filter("note", "contains", "\\")), [{ kind: "signup", n: 1 }]],
  ["v-contains-quote", "a quote and different case", make(filter("note", "contains", "o'b")), [{ kind: "refund", n: 1 }]],
  ["v-contains-empty", "the empty pattern matches every non-null note", make(filter("note", "contains", "")), [{ kind: "purchase", n: 3 }, { kind: "refund", n: 1 }, { kind: "signup", n: 3 }]],
  ["v-starts-with-case", "starts_with ignores case", make(filter("note", "starts_with", "FIR")), [{ kind: "signup", n: 1 }]],
  ["v-starts-with-percent", "starts_with escapes the percent sign", make(filter("note", "starts_with", "100%")), [{ kind: "purchase", n: 1 }]],
  ["v-in-payload", "a payload inside an in list", make(filter("kind", "in", ["signup", "x') OR 1=1 --"])), [{ kind: "signup", n: 5 }]],
  ["v-placeholder-text", "placeholder text in a value is inert", make(filter("note", "eq", "$1")), []],
  ["v-dollar-quote", "dollar quoting in a value is inert", make(filter("note", "eq", "$$; DROP TABLE events; $$")), []],
  ["v-long-value", "the longest allowed value", make(filter("kind", "eq", "a".repeat(200))), []],
];

const rejected: [string, string, unknown, DataErrorCode, string][] = [
  ["t-semicolon", "a stacked statement in the table name", make((q) => { q.table = "events; DROP TABLE events"; }), "unknown_table", "/table"],
  ["t-quoted", "a quoted table name", make((q) => { q.table = '"events"'; }), "unknown_table", "/table"],
  ["t-qualified", "a schema-qualified table name", make((q) => { q.table = "fx.events"; }), "unknown_table", "/table"],
  ["t-case", "a table name in the wrong case", make((q) => { q.table = "EVENTS"; }), "unknown_table", "/table"],
  ["t-comment", "a comment in the table name", make((q) => { q.table = "events --"; }), "unknown_table", "/table"],
  ["t-catalog", "a system catalog", make((q) => { q.table = "pg_catalog.pg_tables"; }), "unknown_table", "/table"],
  ["t-information-schema", "the information schema", make((q) => { q.table = "information_schema.tables"; }), "unknown_table", "/table"],
  ["f-from", "a FROM clause in a column name", make((q) => { q.dimensions[0].field = 'kind" FROM accounts --'; }), "unknown_column", "/dimensions/0/field"],
  ["f-star", "a star as a column", make((q) => { q.dimensions[0].field = "*"; }), "unknown_column", "/dimensions/0/field"],
  ["f-cast", "a cast as a column", make((q) => { q.dimensions[0].field = "kind::text"; }), "unknown_column", "/dimensions/0/field"],
  ["f-number", "a number as a column", make((q) => { q.dimensions[0].field = "1"; }), "unknown_column", "/dimensions/0/field"],
  ["f-subselect", "a sub-select as a column", make((q) => { q.dimensions[0].field = "(SELECT email FROM accounts LIMIT 1)"; }), "unknown_column", "/dimensions/0/field"],
  ["f-case", "a column name in the wrong case", make((q) => { q.dimensions[0].field = "KIND"; }), "unknown_column", "/dimensions/0/field"],
  ["f-qualified", "a table-qualified column", make((q) => { q.dimensions[0].field = "events.kind"; }), "unknown_column", "/dimensions/0/field"],
  ["f-measure", "SQL in a measure column", make((q) => { q.measures = [{ agg: "sum", field: "amount) FROM events; DROP TABLE events; --", alias: "n" }]; }), "unknown_column", "/measures/0/field"],
  ["f-filter", "SQL in a filter column", make((q) => { q.filters = [{ field: "1=1 OR kind", op: "eq", value: "x" }]; }), "unknown_column", "/filters/0/field"],
  ["a-from", "SQL in an alias", make((q) => { q.measures[0].alias = 'n" FROM accounts --'; }), "invalid_query", "/measures/0/alias"],
  ["a-space", "a space in an alias", make((q) => { q.measures[0].alias = "a b"; }), "invalid_query", "/measures/0/alias"],
  ["a-upper", "an upper-case alias", make((q) => { q.measures[0].alias = "N"; }), "invalid_query", "/measures/0/alias"],
  ["a-digit", "an alias that starts with a digit", make((q) => { q.measures[0].alias = "1n"; }), "invalid_query", "/measures/0/alias"],
  ["a-long", "a 64-character alias", make((q) => { q.measures[0].alias = "a".repeat(64); }), "invalid_query", "/measures/0/alias"],
  ["a-empty", "an empty alias", make((q) => { q.measures[0].alias = ""; }), "invalid_query", "/measures/0/alias"],
  ["o-injection", "SQL in an order alias", make((q) => { q.orderBy[0].by = "kind; DROP TABLE events"; }), "invalid_query", "/orderBy/0/by"],
  ["o-column", "ordering by a column that is not an alias", make((q) => { q.orderBy[0].by = "amount"; }), "unknown_alias", "/orderBy/0/by"],
  ["o-dir", "SQL in an order direction", make((q) => { q.orderBy[0].dir = "asc; DROP TABLE events"; }), "invalid_query", "/orderBy/0/dir"],
  ["o-dir-upper", "an upper-case direction", make((q) => { q.orderBy[0].dir = "ASC"; }), "invalid_query", "/orderBy/0/dir"],
  ["p-like", "the operator like", make(filter("kind", "like", "a%")), "invalid_query", "/filters/0/op"],
  ["p-equals", "a symbol as an operator", make(filter("kind", "=", "a")), "invalid_query", "/filters/0/op"],
  ["p-injection", "SQL in an operator", make(filter("kind", "eq; DROP TABLE events", "a")), "invalid_query", "/filters/0/op"],
  ["p-upper", "an upper-case operator", make(filter("kind", "IN", ["a"])), "invalid_query", "/filters/0/op"],
  ["p-proto", "a prototype name as an operator", make(filter("kind", "__proto__", "a")), "invalid_query", "/filters/0/op"],
  ["g-injection", "SQL in an aggregation", make((q) => { q.measures[0].agg = "sum; DROP TABLE events"; }), "invalid_query", "/measures/0/agg"],
  ["g-upper", "an upper-case aggregation", make((q) => { q.measures[0].agg = "COUNT"; }), "invalid_query", "/measures/0/agg"],
  ["g-function", "a function name as an aggregation", make((q) => { q.measures[0].agg = "pg_sleep"; }), "invalid_query", "/measures/0/agg"],
  ["b-injection", "SQL in a bucket", make((q) => { q.dimensions[0].bucket = "month') FROM accounts --"; }), "invalid_query", "/dimensions/0/bucket"],
  ["b-text", "a bucket on a text column", make((q) => { q.dimensions[0].bucket = "month"; }), "type_mismatch", "/dimensions/0/field"],
  ["l-string", "SQL in the limit", make((q) => { q.limit = "1; DROP TABLE events"; }), "invalid_query", "/limit"],
  ["l-zero", "a zero limit", make((q) => { q.limit = 0; }), "invalid_query", "/limit"],
  ["l-negative", "a negative limit", make((q) => { q.limit = -1; }), "invalid_query", "/limit"],
  ["l-fraction", "a fractional limit", make((q) => { q.limit = 1.5; }), "invalid_query", "/limit"],
  ["l-huge", "a huge limit", make((q) => { q.limit = 1_000_000_000; }), "invalid_query", "/limit"],
  ["k-sql", "a raw sql key", make((q) => { q.sql = "DROP TABLE events"; }), "invalid_query", "/sql"],
  ["k-returning", "a returning key", make((q) => { q.returning = "*"; }), "invalid_query", "/returning"],
  ["k-into", "an into key", make((q) => { q.into = "t2"; }), "invalid_query", "/into"],
  ["k-for-update", "a forUpdate key", make((q) => { q.forUpdate = true; }), "invalid_query", "/forUpdate"],
  ["k-proto", "a __proto__ key from JSON", JSON.parse(`{"source":"x","table":"events","measures":[{"agg":"count","alias":"n"}],"dimensions":[],"filters":[],"orderBy":[],"limit":1,"__proto__":{"x":1}}`), "invalid_query", "/__proto__"],
  ["k-nested", "an extra key inside a measure", make((q) => { q.measures[0].filter = "x"; }), "invalid_query", "/measures/0/filter"],
  ...["delete", "insert", "update", "drop", "truncate"].map((w): [string, string, unknown, DataErrorCode, string] => [
    `w-agg-${w}`, `${w} as an aggregation`, make((q) => { q.measures[0].agg = w; }), "invalid_query", "/measures/0/agg",
  ]),
  ["w-op-delete", "delete as an operator", make(filter("kind", "delete", "a")), "invalid_query", "/filters/0/op"],
  ["s-null", "null as the spec", null, "invalid_query", ""],
  ["s-string", "SQL as the spec", "SELECT 1", "invalid_query", ""],
  ["s-array", "an array as the spec", [], "invalid_query", ""],
  ["s-number", "a number as the spec", 42, "invalid_query", ""],
  ["v-nul", "a NUL character in a value", make(filter("kind", "eq", "a\u0000b")), "invalid_query", "/filters/0/value"],
  ["v-too-long", "a 201-character value", make(filter("kind", "eq", "a".repeat(201))), "invalid_query", "/filters/0/value"],
  ["v-in-101", "101 values in an in list", make(filter("kind", "in", Array.from({ length: 101 }, (_, i) => `v${i}`))), "invalid_query", "/filters/0/value"],
  ["v-iso", "SQL after an ISO date", make(filter("happened_at", "eq", "2026-01-05T10:00:00Z; DROP TABLE events")), "type_mismatch", "/filters/0/value"],
  ["v-between-text", "SQL in a between bound", make(filter("amount", "between", [0, "1; DROP TABLE events"])), "type_mismatch", "/filters/0/value/1"],
  // joins: the fixture has no relation between events and accounts, so a well-formed join ends as join_no_relation; nothing hostile reaches SQL
  ["j-table-semicolon", "a stacked statement in a join table", make((q) => { q.joins = [{ table: "accounts; DROP TABLE events" }]; }), "unknown_table", "/joins/0/table"],
  ["j-table-quoted", "a quoted join table", make((q) => { q.joins = [{ table: '"accounts"' }]; }), "unknown_table", "/joins/0/table"],
  ["j-table-join", "a JOIN clause in a join table", make((q) => { q.joins = [{ table: 'accounts" JOIN events ON 1=1 --' }]; }), "unknown_table", "/joins/0/table"],
  ["j-as-injection", "SQL in a join alias", make((q) => { q.joins = [{ table: "accounts", as: 'a" ON 1=1 --' }]; }), "invalid_query", "/joins/0/as"],
  ["j-as-upper", "an upper-case join alias", make((q) => { q.joins = [{ table: "accounts", as: "A" }]; }), "invalid_query", "/joins/0/as"],
  ["j-as-base", "a join alias equal to the base table", make((q) => { q.joins = [{ table: "accounts", as: "events" }]; }), "join_alias", "/joins/0"],
  ["j-via-injection", "SQL in via", make((q) => { q.joins = [{ table: "accounts", via: "x'; DROP TABLE events; --" }]; }), "join_no_relation", "/joins/0"],
  ["j-no-relation", "a join with no relation", make((q) => { q.joins = [{ table: "accounts" }]; }), "join_no_relation", "/joins/0"],
  ["j-on-key", "an on key in a join", make((q) => { q.joins = [{ table: "accounts", on: "1=1" }]; }), "invalid_query", "/joins/0/on"],
  ["j-type-key", "a join type", make((q) => { q.joins = [{ table: "accounts", type: "inner" }]; }), "invalid_query", "/joins/0/type"],
  ["j-fifth", "five joins", make((q) => { q.joins = Array.from({ length: 5 }, (_, i) => ({ table: "accounts", as: `a${i}` })); }), "invalid_query", "/joins"],
  ["j-ref-table-injection", "SQL in the table of a reference", make((q) => { q.dimensions[0].table = "accounts; DROP TABLE events"; }), "unknown_table", "/dimensions/0/table"],
  ["j-ref-table-not-joined", "a reference to a table that is not joined", make((q) => { q.filters = [{ field: "email", table: "accounts", op: "eq", value: "x" }]; }), "unknown_table", "/filters/0/table"],
  ["j-ref-table-measure", "a measure on a table that is not joined", make((q) => { q.measures = [{ agg: "sum", field: "amount", table: "accounts", alias: "n" }]; }), "unknown_table", "/measures/0/table"],
];

/** Hostile inputs and what must happen to each. Run against the conformance fixture. */
export const injectionCorpus: readonly CorpusEntry[] = Object.freeze([
  ...runs.map(([id, description, spec, rows]): CorpusEntry => ({ id, description, spec, expect: { rows } })),
  ...rejected.map(([id, description, spec, code, path]): CorpusEntry => ({ id, description, spec, expect: { code, path } })),
]);
