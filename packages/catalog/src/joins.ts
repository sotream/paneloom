import { MAX_JOINS, MAX_JOIN_DEPTH, type Join, type Relation } from "./schema.js";

export type ResolvedJoin = {
  /** `as`, else the table. */
  name: string;
  table: string;
  /** The name of the instance this join hangs on (the base table's name for depth 1). */
  parent: string;
  relation: Relation;
  /** 1 for a join to the base table. */
  depth: number;
};

export type JoinIssue = {
  code: "join_no_relation" | "join_ambiguous" | "join_fan_out" | "join_limit" | "join_alias" | "join_disabled" | "unknown_table";
  /** Relative to the query: `/joins`, `/joins/<k>`, `/measures/<k>/table`. */
  path: string;
  message: string;
  allowed?: string[];
};

export type ResolveJoinsResult = { ok: true; joins: ResolvedJoin[] } | { ok: false; issue: JoinIssue };

type Ref = { table?: string | undefined };
type Instance = { name: string; table: string; depth: number };

const byte = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const sorted = (xs: Iterable<string>) => [...new Set(xs)].sort(byte).slice(0, 50);

/**
 * Builds the join tree of a query from the many-to-one `relations` it may use. Pure; the validator and the compiler both call it.
 * Entries attach in rounds against the instances attached when the round began, so the order they are listed in does not change the result
 * (except which instance of a table gets which name). Only the first problem is returned.
 */
export function resolveJoins(
  spec: { table: string; joins?: readonly Join[] | undefined; measures?: readonly Ref[]; dimensions?: readonly Ref[]; filters?: readonly Ref[] },
  relations: readonly Relation[],
  options: { maxJoins?: number } = {},
): ResolveJoinsResult {
  const entries = spec.joins ?? [];
  const max = Math.min(options.maxJoins ?? MAX_JOINS, MAX_JOINS);
  const fail = (code: JoinIssue["code"], path: string, message: string, allowed?: string[]): ResolveJoinsResult => ({
    ok: false,
    issue: allowed === undefined ? { code, path, message } : { code, path, message, allowed },
  });

  // 1. count and names
  if (entries.length > 0 && max <= 0) return fail("join_disabled", "/joins", "Joins are turned off here: query one table.");
  if (entries.length > max) return fail("join_limit", "/joins", `A query can join at most ${max} tables: remove joins.`);
  const names = new Set([spec.table]);
  for (const [k, e] of entries.entries()) {
    const n = e.as ?? e.table;
    if (names.has(n))
      return fail("join_alias", `/joins/${k}`, `The name "${n}" is already used by the base table or another join: give this join another name with as.`);
    names.add(n);
  }
  for (const key of ["measures", "dimensions", "filters"] as const)
    for (const [k, r] of (spec[key] ?? []).entries())
      if (r.table !== undefined && !names.has(r.table))
        return fail("unknown_table", `/${key}/${k}/table`, `Unknown table "${r.table}": use the base table or the name of a join.`, sorted(names));

  // 2. attachment, in rounds
  const attached: Instance[] = [{ name: spec.table, table: spec.table, depth: 0 }];
  const out: ResolvedJoin[] = [];
  let pending = entries.map((e, k) => ({ e, k }));
  while (pending.length > 0) {
    const snapshot = [...attached];
    const rest: typeof pending = [];
    for (const p of pending) {
      const cands = snapshot.flatMap((parent) =>
        relations.filter((r) => r.from === parent.table && r.to === p.e.table && (p.e.via === undefined || r.name === p.e.via)).map((relation) => ({ parent, relation })),
      );
      if (cands.length === 0) rest.push(p);
      else if (cands.length > 1) {
        const from = new Set(cands.map((c) => c.relation.from));
        const where = from.size === 1 ? ` from ${[...from][0]}` : "";
        return fail("join_ambiguous", `/joins/${p.k}`, `There are ${cands.length} relations${where} to ${p.e.table}: say which with via.`, sorted(cands.map((c) => c.relation.name)));
      } else {
        const { parent, relation } = cands[0]!;
        const name = p.e.as ?? p.e.table;
        const inst = { name, table: p.e.table, depth: parent.depth + 1 };
        attached.push(inst);
        out.push({ name, table: p.e.table, parent: parent.name, relation, depth: inst.depth });
      }
    }
    // 3. no progress
    if (rest.length === pending.length) {
      const p = rest[0]!;
      const to = new Set(attached.map((a) => a.table));
      const many = relations.find((r) => r.from === p.e.table && to.has(r.to));
      if (many) return fail("join_fan_out", `/joins/${p.k}`, `${many.to} has many ${p.e.table}: start from ${p.e.table} and join ${many.to}.`, sorted(relations.filter((r) => to.has(r.from)).map((r) => r.to)));
      return fail(
        "join_no_relation",
        `/joins/${p.k}`,
        `"${p.e.table}" cannot be joined here: no relation connects it to the tables so far. Join through a related table or leave it out.`,
        sorted(relations.filter((r) => to.has(r.from)).map((r) => r.to)),
      );
    }
    pending = rest;
  }

  // 4. depth
  const byName = new Map(entries.map((e, k) => [e.as ?? e.table, k]));
  for (const j of out)
    if (j.depth > MAX_JOIN_DEPTH) return fail("join_limit", `/joins/${byName.get(j.name)}`, `A joined table can be at most ${MAX_JOIN_DEPTH} steps from the base table: leave "${j.table}" out.`);
  return { ok: true, joins: out };
}
