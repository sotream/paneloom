// The guards of the eval cases (eval-case-fairness): lints, the cited rules, the known answers and the hand-written SQL. Each returns one-line strings; no failure is a throw.
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { MAX_JOIN_DEPTH } from "@paneloom/catalog";
import { buildPrompt, buildSelectionPrompt } from "@paneloom/model";
import { tierOf, type Check, type EvalCase } from "./cases.js";
import { runEvals } from "./runner.js";
import { scriptedProviderFromResponses, type ScriptedResponses } from "./scripted.js";
import { schemaForCase, seedCategoryValues, seedSchemas } from "./schemas.js";
import { loadSeed } from "./seed.js";

const defaultScripted = fileURLToPath(new URL("../scripted", import.meta.url));
const defaultCases = fileURLToPath(new URL("../cases", import.meta.url));

/** Every check of a list, with the checks inside `any_of` alternatives (depth first, in order). */
const flat = (checks: Check[]): Check[] => checks.flatMap((k) => (k.type === "any_of" && Array.isArray(k["of"]) ? [k, ...flat((k["of"] as Check[][]).flat())] : [k]));
/** The result checks that need a number from the seed, in check order (depth first through `any_of`). */
const resultChecks = (checks: Check[]): Check[] => flat(checks).filter((k) => k.type === "result_values" || k.type === "result_scalar" || k.type === "result_series");
const alternativesOf = (k: Check): Check[][] => (Array.isArray(k["of"]) ? (k["of"] as Check[][]) : []);
const asArray = (v: unknown): unknown[] => (Array.isArray(v) ? v : [v]);
const norm = (x: unknown): string => String(x).trim().toLowerCase();

// ---------------------------------------------------------------------------------------------------------------------
// lintCases

export type LintAllow = { case: string; lint: string; reason: string };

/** Can the checks pass with this outcome? `status` and `status_in` are asked of the result status. */
function allowsStatus(checks: Check[], status: string): boolean {
  for (const k of checks) {
    if (k.type === "status" && k["equals"] !== status) return false;
    if (k.type === "status_in" && !asArray(k["values"]).includes(status)) return false;
  }
  return checks.every((k) => k.type !== "any_of" || alternativesOf(k).some((alt) => allowsStatus(alt, status)));
}

/** The tables that the checks, the scripted answer or the starting dashboard (a chat case) of a case name. */
function tablesOf(c: EvalCase, scripted: ScriptedResponses): Set<string> {
  const tables = new Set<string>();
  for (const w of c.chat?.dashboard.widgets ?? []) {
    tables.add(w.query.table);
    for (const j of w.query.joins ?? []) tables.add(j.table);
  }
  for (const k of flat(c.checks)) {
    if (typeof k["table"] === "string") tables.add(k["table"]);
  }
  for (const r of scripted) {
    if (typeof r !== "string") continue;
    let parsed: { widgets?: { query?: { table?: string; joins?: { table?: string }[] } }[]; widget?: { query?: { table?: string; joins?: { table?: string }[] } } };
    try {
      parsed = JSON.parse(r) as typeof parsed;
    } catch {
      continue;
    }
    for (const w of [...(parsed.widgets ?? []), ...(parsed.widget ? [parsed.widget] : [])]) {
      if (w.query?.table) tables.add(w.query.table);
      for (const j of w.query?.joins ?? []) if (j.table) tables.add(j.table);
    }
  }
  return tables;
}

/** The category values of a table's columns: a key without a table name belongs to the one table of its dataset. */
function categoryValuesOf(dataset: EvalCase["dataset"], table: string): string[] {
  const only = seedSchemas[dataset].tables.length === 1 ? seedSchemas[dataset].tables[0]!.name : undefined;
  return Object.entries(seedCategoryValues[dataset]).flatMap(([key, values]) => {
    const [t, ...rest] = key.split(".");
    return rest.length === 0 ? (only === table ? values : []) : t === table ? values : [];
  });
}

/** Every string that a check holds as a value: `value`, `anyOf` values, `options_among` values and `pattern` (a pattern holds what it matches). */
function heldBy(checks: Check[], word: string): boolean {
  return flat(checks).some((k) => {
    const values: unknown[] = [...asArray(k["value"]), ...asArray(k["name"]), ...(Array.isArray(k["anyOf"]) ? (k["anyOf"] as { value?: unknown }[]).flatMap((a) => asArray(a.value)) : []), ...(k.type === "options_among" ? asArray(k["values"]) : [])];
    if (values.some((v) => typeof v === "string" && norm(v) === word)) return true;
    return typeof k["pattern"] === "string" && new RegExp(k["pattern"], "i").test(word);
  });
}

const relationsOf = (c: EvalCase): { from: string; to: string }[] => seedSchemas[c.dataset].relations ?? [];
/** The relation steps from `base` to every table it reaches (a relation `{ from, to }` leads from `from` to `to`, as a join does). */
function distances(c: EvalCase, base: string): Map<string, number> {
  const dist = new Map([[base, 0]]);
  const queue = [base];
  while (queue.length > 0) {
    const t = queue.shift()!;
    for (const r of relationsOf(c)) {
      if (r.from !== t || dist.has(r.to)) continue;
      dist.set(r.to, dist.get(t)! + 1);
      queue.push(r.to);
    }
  }
  return dist;
}

const rowKey = (row: unknown[]): string => JSON.stringify(row);
const nullInside = (row: unknown[]): boolean => row.slice(0, -1).some((v) => v === null);
const sameRows = (a: unknown[][], b: unknown[][]): boolean => JSON.stringify(a.map(rowKey).sort()) === JSON.stringify(b.map(rowKey).sort());
const rowsOf = (k: Check): unknown[][] => (Array.isArray(k["values"]) ? (k["values"] as unknown[][]) : []);

/** The scripted answer of a case, read from the committed folder (a lint reads the tables it names). */
function scriptedOf(id: string, dir: string): ScriptedResponses {
  const file = `${dir}/${id}.json`;
  return existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as { responses: ScriptedResponses }).responses : [];
}

type Where = { alts: Check[][]; index: number }[];
/** Every check of a list with the `any_of` alternatives it sits in (outermost first). */
function withContext(checks: Check[], where: Where = []): { check: Check; where: Where; scope: Check[] }[] {
  return checks.flatMap((k) =>
    k.type === "any_of"
      ? alternativesOf(k).flatMap((alt, index) => withContext(alt, [...where, { alts: alternativesOf(k), index }]))
      : [{ check: k, where, scope: checks }],
  );
}

/**
 * The five lints over every case that is not `offlineOnly`: `filter-value`, `no-failed`, `null-group`, `category-word` and `join-depth`.
 * An allowlist entry silences one lint for one case; an entry that silences nothing is a finding itself.
 */
export function lintCases(cases: EvalCase[], allowlist: LintAllow[], options: { scriptedDir?: string } = {}): string[] {
  const dir = options.scriptedDir ?? defaultScripted;
  const found: { id: string; lint: string; text: string }[] = [];
  const add = (id: string, lint: string, text: string) => found.push({ id, lint, text });
  for (const c of cases.filter((x) => !x.offlineOnly)) {
    const all = flat(c.checks);
    // filter-value
    for (const k of all)
      if (k.type === "filter_on") {
        const op = k["op"];
        if (op === undefined) add(c.id, "filter-value", `filter_on ${String(k["field"])} has no op`);
        else if (op !== "is_null" && op !== "is_not_null" && k["value"] === undefined) add(c.id, "filter-value", `filter_on ${String(k["field"])} has no value for ${String(op)}`);
      }
    // no-failed
    for (const k of all) {
      if (k.type === "status" && k["equals"] === "failed") add(c.id, "no-failed", "status failed");
      if (k.type === "status_in" && asArray(k["values"]).includes("failed")) add(c.id, "no-failed", "status_in holds failed");
    }
    // null-group: a row with an empty key needs a sibling alternative with the same rows without it
    for (const { check, where } of withContext(c.checks))
      if (check.type === "result_values" && rowsOf(check).some(nullInside)) {
        const kept = rowsOf(check).filter((r) => !nullInside(r));
        const siblings = where.flatMap(({ alts, index }) => alts.filter((_, i) => i !== index).flatMap((alt) => resultChecks(alt)));
        if (!siblings.some((s) => s.type === "result_values" && sameRows(rowsOf(s), kept))) add(c.id, "null-group", "a result_values row has an empty key and no alternative leaves it out");
      }
    // category-word: a prompt word that is a category value of a table the case uses, and that no check holds
    if (allowsStatus(c.checks, "ok")) {
      const tables = tablesOf(c, scriptedOf(c.id, dir));
      const words = new Set((c.prompt.match(/[\p{L}\p{N}_]+/gu) ?? []).map(norm));
      for (const t of tables)
        for (const v of categoryValuesOf(c.dataset, t)) {
          const word = norm(v);
          if (words.has(word) && !heldBy(c.checks, word)) add(c.id, "category-word", `the word "${word}" is a value of ${t} and no check holds it`);
        }
    }
    // join-depth: a uses_join with no uses_table in its scope (the alternative, its enclosing alternatives or the top level) has no base to measure from and is skipped.
    // A relation { from, to } leads from `from` to `to`, as a join does, so the steps follow that direction only.
    // join-depth: a joined table must be reachable from the base table of its path within MAX_JOIN_DEPTH steps
    for (const { check, where, scope } of withContext(c.checks))
      if (check.type === "uses_join" && typeof check["table"] === "string") {
        const scopes = [...where.map(({ alts, index }) => alts[index]!), c.checks];
        const base = [scope, ...scopes].flatMap((s) => s.filter((k) => k.type === "uses_table")).find((k) => typeof k["table"] === "string");
        if (!base) continue;
        const d = distances(c, String(base["table"])).get(check["table"]);
        if (check["table"] !== base["table"] && (d === undefined || d > MAX_JOIN_DEPTH)) add(c.id, "join-depth", `${String(check["table"])} is ${d === undefined ? "not reachable" : `${d} steps`} from ${String(base["table"])}, the limit is ${MAX_JOIN_DEPTH}`);
      }
  }
  const out: string[] = [];
  const silenced = new Set<string>();
  const entries = new Set(allowlist.map((a) => `${a.case}\u0000${a.lint}`));
  for (const f of found) {
    if (entries.has(`${f.id}\u0000${f.lint}`)) silenced.add(`${f.id}\u0000${f.lint}`);
    else out.push(`${f.id}: ${f.lint}: ${f.text}`);
  }
  for (const a of allowlist) if (!silenced.has(`${a.case}\u0000${a.lint}`)) out.push(`${a.case}: ${a.lint}: the allowlist entry silences nothing (stale)`);
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------
// checkRules

/** Can the case pass with a question or words: `status` clarification, or `chat_outcome` clarify or message? */
function asks(checks: Check[]): boolean {
  const local = checks.filter((k) => k.type !== "any_of");
  const status = local.filter((k) => k.type === "status" || k.type === "status_in");
  const outcome = local.filter((k) => k.type === "chat_outcome");
  if (status.length > 0 && allowsStatus(status, "clarification")) return true;
  if (outcome.length > 0 && outcome.every((k) => asArray(k["equals"]).some((v) => v === "clarify" || v === "message"))) return true;
  return checks.some((k) => k.type === "any_of" && alternativesOf(k).some(asks));
}

/** The system texts of the prompts that a case gets: generate or chat, and the selection prompt for a tier that selects. */
function promptsOf(c: EvalCase): string[] {
  const schema = schemaForCase(c);
  const systems = (messages: { role: string; content: string }[]) => messages.filter((m) => m.role === "system").map((m) => m.content);
  const texts: string[] = [];
  const tryBuild = (build: () => { messages: { role: string; content: string }[] }) => {
    try {
      texts.push(...systems(build().messages));
    } catch {
      // a schema that does not fit: only the other prompts count
    }
  };
  if (c.chat) {
    const target = c.chat.widgetId ? c.chat.dashboard.widgets.find((w) => w.id === c.chat!.widgetId) : undefined;
    tryBuild(() =>
      buildPrompt({
        kind: "chat", request: c.prompt, history: c.chat!.history ?? [], schema, source: c.dataset, ...(c.includeSamples ? { includeSamples: true } : {}),
        ...(target
          ? { widget: target, others: c.chat!.dashboard.widgets.filter((w) => w !== target).map((w) => ({ id: w.id, component: w.component, layout: w.layout })) }
          : { dashboardTitle: c.chat!.dashboard.title, widgets: c.chat!.dashboard.widgets }),
      }),
    );
  } else tryBuild(() => buildPrompt({ kind: "generate", request: c.prompt, schema, source: c.dataset, ...(c.includeSamples ? { includeSamples: true } : {}) }));
  if (tierOf(c.dataset) !== "simple") tryBuild(() => buildSelectionPrompt({ request: c.prompt, schema, source: c.dataset }));
  return texts;
}

/**
 * The rule of every case that can pass with a question or words: it exists, its quote is in the prompt the case gets, its names are in the static schema
 * (a table, `table.column` or a relation) and no table or column name holds an absent word.
 */
export function checkRules(cases: EvalCase[]): string[] {
  const out: string[] = [];
  for (const c of cases) {
    const rule = c.rule;
    if (!rule) {
      if (asks(c.checks)) out.push(`${c.id}: rule: the case can pass with a question or words but has no rule`);
      continue;
    }
    if (!promptsOf(c).some((t) => t.includes(rule.quote))) out.push(`${c.id}: rule: the quote "${rule.quote}" is not in the prompt`);
    const schema = seedSchemas[c.dataset];
    const known = new Set([...schema.tables.flatMap((t) => [t.name, ...t.columns.map((col) => `${t.name}.${col.name}`)]), ...(schema.relations ?? []).map((r) => r.name)]);
    for (const n of rule.names ?? []) if (!known.has(n)) out.push(`${c.id}: rule: the name ${n} is not in the schema`);
    const names = schema.tables.flatMap((t) => [t.name, ...t.columns.map((col) => col.name)]);
    for (const w of rule.absent ?? []) {
      const hit = names.find((n) => n.toLowerCase().includes(w.toLowerCase()));
      if (hit) out.push(`${c.id}: rule: the schema has the name ${hit}, which holds the absent word "${w}"`);
    }
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------
// checkKnownAnswers

type Known = { what: string; responses: ScriptedResponses };
type Run = { id: string; copy: EvalCase; responses: ScriptedResponses; expect: "passed" | "failed"; what: string; cover?: { any: number; alt: number } };

function readKnown(file: string, id: string, kind: string, out: string[]): Known[] {
  if (!existsSync(file)) return [];
  try {
    const v = JSON.parse(readFileSync(file, "utf8")) as unknown;
    if (Array.isArray(v) && v.every((e) => typeof e === "object" && e !== null && typeof (e as Known).what === "string" && Array.isArray((e as Known).responses))) return v as Known[];
  } catch {
    // reported below
  }
  out.push(`${id}: the ${kind} file is not an array of { what, responses }`);
  return [];
}

/**
 * Runs the known answers of every case in execute mode: each `<id>.alternatives.json` entry must make the case pass, each `<id>.wrong.json` entry must make it fail,
 * and each alternative of each top-level `any_of` must be taken by some passing answer (the scripted answer or an alternative), shown on a copy of the case whose
 * `any_of` holds only that alternative. Failures name the case and the entry's `what`, or the alternative's index.
 */
export async function checkKnownAnswers(input: { cases: EvalCase[]; scriptedDir?: string; databaseUrl: string }): Promise<string[]> {
  const dir = input.scriptedDir ?? defaultScripted;
  const out: string[] = [];
  const runs: Run[] = [];
  for (const c of input.cases) {
    const scripted = scriptedOf(c.id, dir);
    const passing: Known[] = [{ what: "the scripted answer", responses: scripted }, ...readKnown(`${dir}/${c.id}.alternatives.json`, c.id, "alternatives", out)];
    const wrong = readKnown(`${dir}/${c.id}.wrong.json`, c.id, "wrong", out);
    for (const k of passing) runs.push({ id: c.id, copy: structuredClone(c), responses: k.responses, expect: "passed", what: k.what });
    for (const k of wrong) runs.push({ id: c.id, copy: structuredClone(c), responses: k.responses, expect: "failed", what: k.what });
    c.checks.forEach((k, any) => {
      if (k.type !== "any_of") return;
      alternativesOf(k).forEach((alt, altIndex) => {
        for (const p of passing) {
          const copy = structuredClone(c);
          copy.checks[any] = { type: "any_of", of: [alt] };
          runs.push({ id: c.id, copy, responses: p.responses, expect: "passed", what: p.what, cover: { any, alt: altIndex } });
        }
      });
    });
  }
  if (runs.length === 0) return out;
  const byCopy = new Map(runs.map((r) => [r.copy, r]));
  const report = await runEvals({ cases: runs.map((r) => r.copy), provider: (c) => scriptedProviderFromResponses(byCopy.get(c)!.responses), mode: "execute", databaseUrl: input.databaseUrl });
  const taken = new Set<string>();
  runs.forEach((r, i) => {
    const res = report.cases[i]!;
    const failing = res.checks.filter((k) => k.status === "failed").map((k) => `${k.type}${k.detail ? ` (${k.detail})` : ""}`).join("; ") || res.error?.message || res.outcome;
    const skipped = res.checks.some((k) => k.status === "skipped");
    if (r.cover) {
      if (res.outcome === "passed" && !skipped) taken.add(`${r.id}\u0000${r.cover.any}\u0000${r.cover.alt}`);
      return;
    }
    if (r.expect === "passed" && (res.outcome !== "passed" || skipped)) out.push(`${r.id}: the answer "${r.what}" must pass and does not: ${failing}`);
    if (r.expect === "failed" && res.outcome === "passed") out.push(`${r.id}: the wrong answer "${r.what}" passes`);
  });
  for (const c of input.cases)
    c.checks.forEach((k, any) => {
      if (k.type === "any_of") alternativesOf(k).forEach((_, alt) => taken.has(`${c.id}\u0000${any}\u0000${alt}`) || out.push(`${c.id}: no known answer takes alternative ${alt} of the any_of at check ${any}`));
    });
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------
// checkExpectedSql

/** The statements of a `cases/<id>.sql`: `;` at a line end ends one; whole-line `--` comments are dropped. */
export function sqlStatements(text: string): string[] {
  return text.split(/;[ \t]*$/m).map((s) => s.replace(/^[ \t]*--.*$/gm, "").trim()).filter((s) => s !== "");
}

const quoteIdent = (name: string) => `"${name.replace(/"/g, '""')}"`;

function cellMatches(actual: unknown, expected: unknown, tolerance: number): boolean {
  if (expected === null || actual === null) return expected === actual;
  if (typeof expected === "number") return Math.abs(Number(actual) - expected) <= tolerance;
  if (actual instanceof Date) return actual.toISOString() === expected;
  return actual === expected;
}

function rowsMatch(actual: unknown[][], check: Check): boolean {
  const expected = rowsOf(check);
  if (actual.length !== expected.length) return false;
  const tolerance = (check["tolerance"] as number | undefined) ?? 1e-6;
  const anyOrder = check["anyColumnOrder"] === true;
  const left = [...expected];
  for (const row of actual) {
    const i = left.findIndex((e) => {
      if (e.length !== row.length) return false;
      if (!anyOrder) return e.every((v, k) => cellMatches(row[k], v, tolerance));
      const rest = [...row];
      return e.every((v) => {
        const at = rest.findIndex((x) => cellMatches(x, v, tolerance));
        if (at >= 0) rest.splice(at, 1);
        return at >= 0;
      });
    });
    if (i < 0) return false;
    left.splice(i, 1);
  }
  return true;
}

const show = (v: unknown): string => JSON.stringify(v instanceof Date ? v.toISOString() : v, (_k, x: unknown) => (x instanceof Date ? x.toISOString() : x)).slice(0, 120);

/**
 * Runs the hand-written `cases/<id>.sql` of every case with a `result_values` or `result_scalar` check, one statement per such check in check order,
 * each in a read-only transaction on the seed, and compares its result with the check's values as the check would.
 */
export async function checkExpectedSql(input: { cases: EvalCase[]; caseDir?: string; databaseUrl: string }): Promise<string[]> {
  const dir = input.caseDir ?? defaultCases;
  const out: string[] = [];
  const withChecks = input.cases.filter((c) => resultChecks(c.checks).length > 0);
  for (const ds of new Set(withChecks.map((c) => c.dataset))) await loadSeed(input.databaseUrl, ds);
  const client = new pg.Client({
    connectionString: input.databaseUrl, application_name: "paneloom-eval-sql",
    // a timestamp without a time zone is read as UTC, as the harness reads it
    types: { getTypeParser: ((oid: number, format?: "text" | "binary") => (oid === 1114 ? (v: string) => new Date(`${v.replace(" ", "T")}Z`) : pg.types.getTypeParser(oid, format as "text"))) as never },
  });
  client.on("error", () => undefined);
  await client.connect();
  try {
    for (const c of withChecks) {
      const checks = resultChecks(c.checks);
      const file = `${dir}/${c.id}.sql`;
      if (!existsSync(file)) {
        out.push(`${c.id}: sql: no ${c.id}.sql for its ${checks.length} result checks`);
        continue;
      }
      const statements = sqlStatements(readFileSync(file, "utf8"));
      if (statements.length !== checks.length) {
        out.push(`${c.id}: sql: ${checks.length} result checks and ${statements.length} statements`);
        continue;
      }
      for (const [n, check] of checks.entries()) {
        const sql = statements[n]!;
        if (!/^(select|with)\b/i.test(sql)) {
          out.push(`${c.id}: sql: statement ${n + 1} is not a SELECT`);
          continue;
        }
        try {
          await client.query("BEGIN READ ONLY");
          await client.query(`SET LOCAL search_path = ${quoteIdent(`eval_${c.dataset}`)}`);
          await client.query("SET LOCAL TIME ZONE 'UTC'");
          const res = await client.query({ text: sql, rowMode: "array" });
          const rows = res.rows as unknown[][];
          if (check.type === "result_scalar") {
            const tolerance = (check["tolerance"] as number | undefined) ?? 1e-6;
            if (!cellMatches(rows[0]?.[0], check["value"], tolerance)) out.push(`${c.id}: sql: result check ${n + 1} (result_scalar): the SQL gives ${show(rows[0]?.[0])}, the case has ${show(check["value"])}`);
          } else if (check.type === "result_series") {
            // one column, in order: the numbers of the series
            const tolerance = (check["tolerance"] as number | undefined) ?? 1e-6;
            const want = check["values"] as unknown[];
            if (rows.length !== want.length || !want.every((v, k) => cellMatches(rows[k]?.[0], v, tolerance))) out.push(`${c.id}: sql: result check ${n + 1} (result_series): the SQL gives ${show(rows.map((r) => r[0]))}, the case has ${show(want)}`);
          } else if (!rowsMatch(rows, check)) out.push(`${c.id}: sql: result check ${n + 1} (result_values): the SQL gives ${show(rows)}, the case has ${show(check["values"])}`);
        } catch (err) {
          out.push(`${c.id}: sql: statement ${n + 1} failed: ${err instanceof Error ? err.message.slice(0, 120) : "error"}`);
        } finally {
          await client.query("ROLLBACK").catch(() => undefined);
        }
      }
    }
  } finally {
    await client.end().catch(() => undefined);
  }
  return out;
}
