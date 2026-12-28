import type { FastifyInstance } from "fastify";
import type pg from "pg";
import type { Dashboard } from "@paneloom/catalog";
import { suggestName, variantKey, type Schema, type VariantsOfColumn } from "@paneloom/data";
import { inTransaction, insertAudit, introspect, introspectWithVariants, withSource } from "./access.js";
import { append, COLUMNS, view, type Pending, type Row } from "./chat-messages.js";
import { adapterFor, type ApiDeps, type SourceRow } from "./context.js";
import type { Route } from "./sources.js";
import { addVersion, findDashboard, getSettings, readDocument, sourceOfAuthorized } from "./store.js";
import { synonymFinding } from "./synonyms.js";
import { addRecords, auditRule, loadRecords, namedValues, nameTaken, nameTakenError, ruleAudit, ruleName, validValues, RECORD_COLUMNS, RULE_LIMITS, type Move, type RuleRecord } from "./value-rules.js";
import { ApiError, actorOf, bodyObject, invalid, isRecord, isUuid, type Issue } from "./util.js";
import type { Actor } from "../auth/roles.js";

/** The 20-group step and the top 5 of `value-merge-chat`: constants of the code, not settings. The frontend draws from them too. */
export const VALUE_FINDING_COMPACT_MAX = 20;
export const VALUE_FINDING_REVIEW_TOP = 5;

/** The fixed answer of a request to merge that no rule came of (the guard of "A reply about merging is composed from what was applied"; for review by the designer). */
export const MERGE_NOT_SUPPORTED = "I can’t merge values like that yet. I can merge spellings that differ only in case or spaces when I find them, or you can write “treat Kiev and Київ as Kyiv”.";
const NOT_FOUND = "I couldn’t find those values in a text column of this source.";

export type FindingGroup = {
  name: string;
  /** The rows of the listed values (the group's, or of the new spellings only for an `add` group). */
  rows: number;
  values: { value: string; rows: number }[];
  more?: true;
  /** The rows whose spelling is not the proposed name: what a merge changes. */
  changeRows: number;
  status: "pending" | "merged" | "kept";
  /** A new-spelling group: the rule the values join. */
  add?: string;
  ruleId?: string;
  /** Decided together with other groups by one pick: the finding draws no line for it. */
  bulk?: true;
  /** Added at read time: merged by a rule that another dashboard made. */
  elsewhere?: true;
};
export type FindingDetail = {
  codeMade: true;
  kind: "merge" | "add";
  table: string;
  column: string;
  /** The non-null rows read of the column: the denominator of every share. */
  rows: number;
  more?: true;
  partial?: true;
  /** A merge by hand: the person asked for it. */
  requested?: true;
  /** A group that a model suggested (`value-synonyms`): the card says so and the Activity text ends with "(suggested by AI)". */
  origin?: "ai";
  groups: FindingGroup[];
  /** Added at read time, never stored: the finding takes picks, and the other dashboards a merge would change. */
  open?: boolean;
  others?: number;
};

const bytes = (a: string, b: string): number => Buffer.compare(Buffer.from(a), Buffer.from(b));
const plural = (n: number, one: string, many: string): string => (n === 1 ? one : many);
const spellings = (n: number): string => `${n} ${plural(n, "spelling", "spellings")}`;
const sum = (xs: readonly { rows: number }[]): number => xs.reduce((n, x) => n + x.rows, 0);

function groupOf(name: string, values: { value: string; rows: number }[], extra: Partial<FindingGroup> = {}): FindingGroup {
  const total = sum(values);
  return { name, rows: total, values, changeRows: total - (values.find((v) => v.value === name)?.rows ?? 0), status: "pending", ...extra };
}

/** The text columns the widgets read as a dimension or a filter field, in widget order, of the base table of each query (a join's column is not one). */
export function columnsRead(doc: Dashboard): { table: string; column: string }[] {
  const out = new Map<string, { table: string; column: string }>();
  for (const w of doc.widgets) {
    const q = w.query;
    const own = (ref: { table?: string | undefined }) => ref.table === undefined || ref.table === q.table;
    for (const d of q.dimensions) if (d.bucket === undefined && own(d)) out.set(`${q.table}\0${d.field}`, { table: q.table, column: d.field });
    for (const f of q.filters) if (own(f)) out.set(`${q.table}\0${f.field}`, { table: q.table, column: f.field });
  }
  return [...out.values()];
}

/** The groups of one column that no rule or kept record has decided, as a finding detail; undefined when there is none. A new spelling of a rule comes first. */
export function undecidedOf(table: string, column: string, v: VariantsOfColumn, records: readonly RuleRecord[]): FindingDetail | undefined {
  const mine = records.filter((r) => r.table_name === table && r.column_name === column);
  const rules = mine.filter((r) => r.kind === "merge");
  const held = new Set(mine.flatMap((r) => r.values));
  const adds: FindingGroup[] = [];
  const fresh: FindingGroup[] = [];
  for (const g of v.groups) {
    const vals = g.values.map((x) => x.value);
    if (mine.some((r) => vals.every((x) => r.values.includes(x)))) continue;
    const rule = rules.find((r) => vals.some((x) => r.values.includes(x)));
    if (rule) {
      const news = g.values.filter((x) => !held.has(x.value));
      if (news.length > 0) adds.push(groupOf(rule.name!, news, { add: rule.id, changeRows: sum(news) }));
    } else fresh.push(groupOf(g.name, g.values, { ...(g.more && { more: true as const }) }));
  }
  const head = { codeMade: true as const, table, column, rows: v.rows, ...(v.more && { more: true as const }), ...(v.partial && { partial: true as const }) };
  if (adds.length > 0) return { ...head, kind: "add", groups: [adds.sort((a, b) => b.rows - a.rows || bytes(a.name, b.name))[0]!] };
  if (fresh.length === 0) return undefined;
  return { ...head, kind: "merge", groups: fresh.sort((a, b) => b.changeRows - a.changeRows || b.rows - a.rows || bytes(a.name, b.name)) };
}

/** The text of a finding message. `replaced`: the file was replaced after the rule was made. */
export function findingText(d: FindingDetail, replaced = false): string {
  if (d.kind === "add") {
    const g = d.groups[0]!;
    const list = g.values.map((x) => `“${x.value}” (${x.rows} ${plural(x.rows, "row", "rows")})`).join(", ");
    return `${replaced ? "You replaced the file. " : ""}Your rule for “${d.column}” still applies. ${g.values.length} new ${plural(g.values.length, "spelling", "spellings")} appeared: ${list}`;
  }
  if (d.groups.length === 1) return `In “${d.column}” I found ${d.groups[0]!.values.length} spellings of one value. Merge them?`;
  return `In “${d.column}” I found ${d.groups.length} groups of spellings of one value. Merge them?`;
}

// ---- what is open, read at the time of the read ---------------------------------------------------------------------------------------

const pendingValues = (d: FindingDetail): string[] => d.groups.flatMap((g) => (g.status === "pending" ? g.values.map((v) => v.value) : []));

/**
 * The finding rows with each pending group resolved from the records (`merged`, `kept`, `elsewhere`) and `detail.open` set ("A finding stays open until its groups are decided").
 * `rows` are in conversation order and hold every finding of the dashboard (a newer one closes an older one); other messages pass as they are.
 */
export function resolveFindings(rows: Row[], records: readonly RuleRecord[], dashboardId: string, fromSeq: number): Row[] {
  const out = rows.map((r) => {
    if (r.outcome !== "propose_merge" || !isRecord(r.detail) || !Array.isArray(r.detail["groups"])) return r;
    const d = structuredClone(r.detail) as unknown as FindingDetail;
    const mine = records.filter((x) => x.table_name === d.table && x.column_name === d.column);
    for (const g of d.groups) {
      if (g.status !== "pending") continue;
      const held = mine.find((x) => g.values.every((v) => x.values.includes(v.value)));
      if (held?.kind === "kept") g.status = "kept";
      // a merge by hand under another name is still to do: the pick renames and regroups
      else if (held && !(d.requested && variantKey(g.name) !== variantKey(held.name!))) Object.assign(g, { status: "merged", ruleId: held.id, name: held.name!, ...(held.dashboard_id !== dashboardId && { elsewhere: true }) });
    }
    return { ...r, detail: d };
  });
  const newer: FindingDetail[] = [];
  for (let i = out.length - 1; i >= 0; i--) {
    const r = out[i]!;
    if (r.outcome !== "propose_merge" || !isRecord(r.detail) || !Array.isArray(r.detail["groups"])) continue;
    const d = r.detail as unknown as FindingDetail;
    const left = pendingValues(d);
    const closed = newer.some((n) => n.table === d.table && n.column === d.column && (!n.requested || d.requested) && left.every((v) => n.groups.some((g) => g.values.some((x) => x.value === v))));
    d.open = left.length > 0 && Number(r.seq) > fromSeq && !closed;
    newer.push(d);
  }
  return out;
}

type Db = Pick<pg.PoolClient, "query">;
const chatFromSeq = async (db: Db, dashboardId: string): Promise<number> => Number((await db.query<{ n: string | null }>("SELECT chat_from_seq AS n FROM dashboards WHERE id = $1", [dashboardId])).rows[0]?.n ?? 0);

/** Every finding of the dashboard, resolved. */
async function findingsOf(db: Db, sourceId: string, dashboardId: string): Promise<Row[]> {
  const rows = (await db.query<Row>(`SELECT ${COLUMNS} FROM dashboard_messages WHERE dashboard_id = $1 AND outcome = 'propose_merge' ORDER BY seq`, [dashboardId])).rows;
  if (rows.length === 0) return rows;
  return resolveFindings(rows, await loadRecords(db, sourceId), dashboardId, await chatFromSeq(db, dashboardId));
}

const openFindings = async (db: Db, sourceId: string, dashboardId: string): Promise<FindingDetail[]> =>
  (await findingsOf(db, sourceId, dashboardId)).map((r) => r.detail as unknown as FindingDetail).filter((d) => d?.open === true);

/** Whether every value of the finding is already pending on open findings of its column: it is not stored again. */
function alreadyOpen(d: FindingDetail, open: readonly FindingDetail[]): boolean {
  const shown = new Set(open.filter((o) => o.table === d.table && o.column === d.column).flatMap(pendingValues));
  return pendingValues(d).every((v) => shown.has(v));
}

/** How many dashboards of the source, without `exceptId`, have a current version with a widget whose query reads the column (dimension, filter or measure, joined tables included). */
export async function dashboardsReading(db: Db, sourceId: string, table: string, column: string, exceptId?: string): Promise<number> {
  const { rows } = await db.query<{ document: unknown }>(
    "SELECT v.document FROM dashboards d JOIN dashboard_versions v ON v.dashboard_id = d.id AND v.version = d.current_version WHERE d.source_id = $1 AND ($2::uuid IS NULL OR d.id <> $2)",
    [sourceId, exceptId ?? null],
  );
  return rows.filter((r) => {
    let doc: Dashboard;
    try {
      doc = readDocument(r.document);
    } catch {
      return false; // a document that cannot be read is not counted, never a failed GET
    }
    return doc.widgets.some(({ query: q }) => {
      const reads = (field: string | undefined, ref: string | undefined) =>
        field === column && (ref === undefined || ref === q.table ? q.table : q.joins?.find((j) => (j.as ?? j.table) === ref)?.table) === table;
      return q.dimensions.some((x) => reads(x.field, x.table)) || q.filters.some((x) => reads(x.field, x.table))
        || q.measures.some((x) => reads(x.field, x.table) || (x.agg === "sum_last" && reads(x.dateField, x.table)));
    });
  }).length;
}

/** The messages as a reader gets them: every finding resolved, and `others` on an open one. */
export async function readFindings(db: Db, sourceId: string, dashboardId: string, rows: Row[]): Promise<Row[]> {
  if (!rows.some((r) => r.outcome === "propose_merge")) return rows;
  const found = new Map((await findingsOf(db, sourceId, dashboardId)).map((r) => [r.id, r]));
  const counts = new Map<string, number>();
  const out: Row[] = [];
  for (const row of rows) {
    const r = found.get(row.id) ?? row;
    const d = r.detail as unknown as FindingDetail | null;
    if (r.outcome !== "propose_merge" || d?.open !== true) {
      out.push(r);
      continue;
    }
    const key = `${d.table}\0${d.column}`;
    if (!counts.has(key)) counts.set(key, await dashboardsReading(db, sourceId, d.table, d.column, dashboardId));
    out.push({ ...r, detail: { ...d, others: counts.get(key)! } });
  }
  return out;
}

/** An `add` finding says so when the source's file was replaced after the rule was made. */
async function replacedSince(deps: ApiDeps, source: SourceRow, detail: FindingDetail, records: readonly RuleRecord[]): Promise<boolean> {
  if (detail.kind !== "add") return false;
  const rule = records.find((r) => r.id === detail.groups[0]!.add);
  const at = (await deps.pool.query<{ at: Date | null }>("SELECT max(at) AS at FROM audit WHERE kind = 'replace' AND source_id = $1 AND status = 'ok'", [source.id])).rows[0]?.at;
  return !!(rule && at && at > rule.created_at);
}

/**
 * A finding after a chat turn (`value-merge-chat`, "A finding is a chat message made by code"): the first text column that the widgets read and that has an undecided group.
 * Stored as an assistant message of outcome `propose_merge`; undefined (and no error) for a source that cannot be read, a column with no group, or when the values are all pending
 * on open findings (it is not repeated).
 */
export const FINDING_DEADLINE_MS = 2500;

export async function findingAfterTurn(deps: ApiDeps, d: { id: string }, doc: Dashboard, source: SourceRow, deadlineMs = FINDING_DEADLINE_MS, ctx: { traceId?: string; actor?: Actor | null } = {}): Promise<Row | undefined> {
  try {
    const wanted = columnsRead(doc);
    if (wanted.length === 0) return undefined;
    const settings = await getSettings(deps.pool);
    // a cold cache reads every text column (up to 10 s): past the deadline the turn answers with no finding and the read goes on filling the cache for the next one
    const reading = introspectWithVariants(deps, source, { redactColumns: settings.redactColumns });
    reading.catch(() => undefined);
    let timer: NodeJS.Timeout | undefined;
    const schema = await Promise.race([reading, new Promise<undefined>((resolve) => { timer = setTimeout(() => resolve(undefined), deadlineMs); })]).finally(() => clearTimeout(timer));
    if (!schema) return undefined;
    const records = await loadRecords(deps.pool, source.id);
    for (const w of wanted) {
      const col = schema.tables.find((t) => t.name === w.table)?.columns.find((c) => c.name === w.column);
      if (!col || col.type !== "text" || col.redacted === true || !col.variants) continue;
      const detail = undecidedOf(w.table, w.column, col.variants, records);
      if (!detail) continue;
      if (alreadyOpen(detail, await openFindings(deps.pool, source.id, d.id))) return undefined;
      const replaced = await replacedSince(deps, source, detail, records);
      return await inTransaction(deps.pool, async (c) => (await append(c, d.id, [{ role: "assistant", text: findingText(detail, replaced), outcome: "propose_merge", detail }]))[0]!);
    }
    // the code found nothing to decide: a model's suggestion of synonyms for a city column, one group (`value-synonyms`); a failure is no finding
    const open = await openFindings(deps.pool, source.id, d.id);
    // an open suggestion of the column: no second request
    const shown = async (table: string, column: string): Promise<boolean> => open.some((o) => o.origin === "ai" && o.table === table && o.column === column);
    const ai = await synonymFinding(deps, source, schema, wanted, settings, records, { dashboardId: d.id, actor: ctx.actor ?? null, skip: shown, ...(ctx.traceId !== undefined && { traceId: ctx.traceId }) });
    if (ai && !alreadyOpen(ai, open)) return await inTransaction(deps.pool, async (c) => (await append(c, d.id, [{ role: "assistant", text: findingText(ai), outcome: "propose_merge", detail: ai }]))[0]!);
  } catch (err) {
    deps.log.warn({ err: { name: (err as Error).name } }, "finding not made");
  }
  return undefined;
}

// ---- the guard of "A reply about merging is composed from what was applied" ----------------------------------------------------------

const MERGE_WORDS = /\b(?:merg|combin|unif|dedup|duplicat|typo|misspell|spelling|same value|normali[sz])\w*/i;
/** Whether a person's message asks to merge, combine, deduplicate or fix the spelling of values (a heuristic: the words of the requirement, with their endings). */
export const asksToMerge = (message: string): boolean => MERGE_WORDS.test(message);

// ---- part 3: a merge by hand ---------------------------------------------------------------------------------------------------------

const VERBS = /^(?:please\s+)?(?:treat|merge|combine|unify|count|join)\s+/i;
const OPEN: Record<string, string> = { '"': '"', "“": "”", "'": "'", "‘": "’" };
const isSpace = (c: string | undefined) => c === undefined || /\s/.test(c);

/**
 * `<verb> <values> [as|into|to <name>]`: two or more values separated by commas, `and`, `&` or `+`, each a bare phrase or in straight or curly quotes; the name a bare phrase or quoted.
 * Undefined for any other phrasing (it goes to the model). English only.
 */
export function parseMerge(message: string): { values: string[]; name?: string } | undefined {
  const text = message.trim().replace(/[.!?]+$/, "");
  const head = VERBS.exec(text);
  if (!head) return undefined;
  const values: string[] = [];
  let bare = false; // a value that was not in quotes
  let name: string | undefined;
  let item: { from: number; to: number } | undefined;
  const flush = () => {
    if (item) {
      values.push(text.slice(item.from, item.to));
      bare = true;
    }
    item = undefined;
  };
  let i = head[0].length;
  while (i < text.length) {
    const c = text[i]!;
    if (isSpace(c)) {
      i++;
      continue;
    }
    const close = OPEN[c];
    const end = close === undefined ? -1 : text.indexOf(close, i + 1);
    // a quote opens a token only at its start and closes before a separator or the end
    if (end > i + 1 && (isSpace(text[end + 1]) || ",&+".includes(text[end + 1]!))) {
      flush();
      values.push(text.slice(i + 1, end));
      i = end + 1;
      continue;
    }
    if (c === "," || c === "&" || c === "+") {
      flush();
      i++;
      continue;
    }
    let j = i;
    while (j < text.length && !isSpace(text[j]) && !",&+".includes(text[j]!)) j++;
    const word = text.slice(i, j);
    if (/^(?:as|into|to)$/i.test(word) && (item || values.length > 0)) {
      flush();
      const rest = text.slice(j).trim();
      const q = OPEN[rest[0] ?? ""];
      name = q !== undefined && rest.length > 2 && rest.endsWith(q) ? rest.slice(1, -1) : rest;
      break;
    }
    if (/^and$/i.test(word)) flush();
    else item = { from: item?.from ?? i, to: j };
    i = j;
  }
  flush();
  // `count` and `join` are everyday words ("count orders by status and region"): they start a merge only when every value is quoted
  if (/^(?:please\s+)?(?:count|join)\s/i.test(text) && bare) return undefined;
  const distinct = [...new Set(values.filter((v) => v !== ""))];
  if (distinct.length < 2 || distinct.some((v) => [...v].length > RULE_LIMITS.chars)) return undefined;
  if (name !== undefined) {
    const n = ruleName(name);
    if ("issue" in n) return undefined;
    return { values: distinct, name: n.name };
  }
  return { values: distinct };
}

type Candidate = { label: string; table: string; column: string; values: { value: string; rows: number }[]; name: string };
type Hand = { items: string[]; name?: string; candidates: Candidate[] };
export type CodeAnswer = { role: "assistant"; text: string; outcome: "propose_merge" | "clarify" | "message"; detail: unknown };

const cardOf = (c: Candidate): FindingDetail => ({ codeMade: true, kind: "merge", table: c.table, column: c.column, rows: sum(c.values), requested: true, groups: [groupOf(c.name, c.values)] });

/** The lookup of a merge by hand in the text columns of the source (the bounds of the variants read: 40 tables, 20 columns each, 2 s per statement, 10 s in all). */
async function lookup(deps: ApiDeps, source: SourceRow, items: string[], name: string | undefined): Promise<CodeAnswer | undefined> {
  const settings = await getSettings(deps.pool);
  const schema: Schema = await introspect(deps, source, { redactColumns: settings.redactColumns });
  const read = adapterFor(deps, source).readValues;
  const adapter = adapterFor(deps, source);
  const plan = schema.tables.filter((t) => t.kind !== "view").slice(0, 40).flatMap((t) => t.columns.filter((c) => c.type === "text" && c.redacted !== true).slice(0, 20).map((c) => ({ table: t.name, column: c.name })));
  const found = new Map<string, { table: string; column: string; rows: { value: string; rows: number }[] }>();
  if (read) {
    const started = Date.now();
    await withSource(deps, source, async (conn) => {
      for (const p of plan) {
        const left = 10_000 - (Date.now() - started);
        if (left <= 0) return;
        const rows = await read.call(adapter, conn, p.table, p.column, { timeoutMs: Math.min(2000, left) });
        if (rows) found.set(`${p.table}\0${p.column}`, { ...p, rows });
      }
    });
  }
  // per typed value: the raw values of each column that match it exactly, else (in no column) by the normalized key
  const matches = items.map((item) => {
    const exact = [...found.values()].map((f) => ({ f, hit: f.rows.filter((r) => r.value === item) })).filter((x) => x.hit.length > 0);
    if (exact.length > 0) return exact;
    const key = variantKey(item);
    return key === "" ? [] : [...found.values()].map((f) => ({ f, hit: f.rows.filter((r) => variantKey(r.value) === key) })).filter((x) => x.hit.length > 0);
  });
  const missing = items.filter((_, i) => matches[i]!.length === 0);
  const say = (text: string): CodeAnswer => ({ role: "assistant", text, outcome: "message", detail: { codeMade: true } });
  // none of the values is in a text column: it was not a merge, the model answers (and the guard covers its words)
  if (missing.length === items.length) return undefined;
  if (missing.length > 0) return say(missing.map((v) => `I couldn’t find “${v}”.`).join(" "));
  const rules = (await loadRecords(deps.pool, source.id)).filter((r) => r.kind === "merge");
  const candidates: Candidate[] = [];
  for (const f of found.values()) {
    const per = matches.map((m) => m.find((x) => x.f === f)?.hit ?? []);
    if (per.some((h) => h.length === 0)) continue;
    const hits = new Map(per.flat().map((r) => [r.value, r]));
    if (hits.size < 2) continue;
    // a typed value that a rule holds is the whole merged value: all the rule's spellings (value-merge-chat)
    for (const rule of rules)
      if (rule.table_name === f.table && rule.column_name === f.column && rule.values.some((v) => hits.has(v)))
        for (const v of rule.values) hits.set(v, f.rows.find((r) => r.value === v) ?? { value: v, rows: 0 });
    const values = [...hits.values()];
    candidates.push({ label: f.column, table: f.table, column: f.column, values, name: name ?? suggestName(values) });
  }
  const dup = (l: string) => candidates.filter((c) => c.label === l).length > 1;
  for (const c of candidates) if (dup(c.label)) c.label = `${c.table}.${c.column}`;
  if (candidates.length === 0) return say(NOT_FOUND);
  if (candidates.length === 1) {
    const d = cardOf(candidates[0]!);
    return { role: "assistant", text: findingText(d), outcome: "propose_merge", detail: d };
  }
  const hand: Hand = { items, ...(name !== undefined && { name }), candidates };
  return { role: "assistant", text: "Those values are in more than one column. Which column do you mean?", outcome: "clarify", detail: { codeMade: true, options: candidates.map((c) => c.label), hand } };
}

/** The answer of the code to a person's message, when it is a merge by hand or the pick of a column after its question; undefined when the model must answer. */
export async function handMerge(deps: ApiDeps, source: SourceRow, message: string, last: { outcome: string | null; detail: unknown } | undefined): Promise<CodeAnswer | undefined> {
  const hand = isRecord(last?.detail) && last?.outcome === "clarify" && isRecord(last.detail["hand"]) ? (last.detail["hand"] as unknown as Hand) : undefined;
  if (hand) {
    const c = hand.candidates.find((x) => x.label.toLowerCase() === message.trim().toLowerCase());
    if (c) {
      const d = cardOf(c);
      return { role: "assistant", text: findingText(d), outcome: "propose_merge", detail: d };
    }
  }
  const parsed = parseMerge(message);
  if (!parsed) return undefined;
  try {
    return await lookup(deps, source, parsed.values, parsed.name);
  } catch {
    return undefined;
  }
}

// ---- a request to see a pending finding again ----------------------------------------------------------------------------------------

/** `<merge verb> [the] [<column>] spellings|values|duplicates|typos [in <column>]`: narrow, so that "merge these two widgets" stays with the model. */
const REQUEST = /^(?:(?:please|can you|could you)\s+)*(?:merge|combine|unify|dedupe|deduplicate|normali[sz]e)\s+(?:(?:all|the|these|those|my|duplicate|similar)\s+)*(?:(.+?)\s+)??(?:spellings?|values|duplicates|typos)(?:\s+(?:in|of)\s+(?:the\s+)?(.+?))?(?:\s+column)?(?:\s+please)?\s*[.!?]*$/i;
export function parseMergeRequest(message: string): { column?: string } | undefined {
  const m = REQUEST.exec(message.trim());
  if (!m) return undefined;
  const column = m[1] ?? m[2];
  return column === undefined ? {} : { column: column.replace(/\s+column$/i, "") };
}

const spaced = (s: string): string => s.toLowerCase().replace(/_/g, " ").replace(/\s+/g, " ");

/**
 * "Which finding a request means": the pending finding of the column the person names (or of the only column that has one) as a new message, a question when several columns have one,
 * undefined when none does or the source cannot be read. `named`: the column of the request grammar; without it a column whose name the message holds is taken as named.
 */
export async function pendingAnswer(deps: ApiDeps, source: SourceRow, d: { id: string; document: Dashboard }, message: string, named?: string): Promise<CodeAnswer | undefined> {
  try {
    const open = await openFindings(deps.pool, source.id, d.id);
    const all = [...new Map([...columnsRead(d.document), ...open].map((c) => [`${c.table}\0${c.column}`, { table: c.table, column: c.column }])).values()];
    const is = (c: { table: string; column: string }, name: string) => spaced(c.column) === spaced(name) || spaced(`${c.table}.${c.column}`) === spaced(name);
    let wanted = named !== undefined ? all.filter((c) => is(c, named)) : all.filter((c) => ` ${spaced(message).replace(/[^\p{L}\p{N}.]+/gu, " ")} `.includes(` ${spaced(c.column)} `));
    if (wanted.length === 0) {
      if (named !== undefined) return undefined;
      wanted = all;
    }
    if (wanted.length === 0) return undefined;
    const settings = await getSettings(deps.pool);
    // no deadline: the person asked for it
    const schema = await introspectWithVariants(deps, source, { redactColumns: settings.redactColumns });
    const records = await loadRecords(deps.pool, source.id);
    const found = wanted.flatMap((w) => {
      const col = schema.tables.find((t) => t.name === w.table)?.columns.find((c) => c.name === w.column);
      if (!col || col.type !== "text" || col.redacted === true) return [];
      const read = col.variants && undecidedOf(w.table, w.column, col.variants, records);
      if (read) return [read];
      // a suggestion of a model or a merge by hand cannot be read again from the source alone: the open one is copied, its undecided groups only
      const card = open.findLast((o) => (o.origin === "ai" || o.requested) && o.table === w.table && o.column === w.column);
      if (!card) return [];
      const { open: _open, ...copy } = card;
      void _open;
      return [{ ...copy, groups: card.groups.filter((g) => g.status === "pending") }];
    });
    if (found.length === 0) return undefined;
    if (found.length === 1) {
      const detail = found[0]!;
      return { role: "assistant", text: findingText(detail, await replacedSince(deps, source, detail, records)), outcome: "propose_merge", detail };
    }
    const label = (x: FindingDetail) => (found.filter((o) => o.column === x.column).length > 1 ? `${x.table}.${x.column}` : x.column);
    return { role: "assistant", text: "Which column do you mean?", outcome: "clarify", detail: { codeMade: true, options: found.map((x) => `Merge the ${label(x)} spellings`) } };
  } catch (err) {
    deps.log.warn({ err: { name: (err as Error).name } }, "pending finding not read");
    return undefined;
  }
}

/** Adds spellings to a rule inside the caller's transaction; a string that another rule of the column holds moves here. */
async function extendRule(c: pg.PoolClient, sourceId: string, table: string, column: string, ruleId: string | undefined, values: readonly string[]): Promise<{ fresh: string[]; moves: Move[] }> {
  await c.query("SELECT 1 FROM sources WHERE id = $1 FOR UPDATE", [sourceId]);
  const rule = (await c.query<{ id: string; values: string[] }>('SELECT id, "values" FROM value_rules WHERE id = $1 AND source_id = $2 AND kind = \'merge\' FOR UPDATE', [ruleId, sourceId])).rows[0];
  if (!rule) throw decided();
  const fresh = values.filter((v) => !rule.values.includes(v));
  const all = [...rule.values, ...fresh];
  if (!validValues(all)) throw new ApiError(422, "limit_reached", "The limit of value rules is reached.");
  const moves: Move[] = [];
  for (const o of (await c.query<RuleRecord>(`SELECT ${RECORD_COLUMNS} FROM value_rules WHERE source_id = $1 AND kind = 'merge' AND table_name = $2 AND column_name = $3 AND id <> $4`, [sourceId, table, column, rule.id])).rows) {
    const left = o.values.filter((v) => !fresh.includes(v));
    if (left.length === o.values.length) continue;
    const { values: _all, previous: _undo, ...row } = o;
    void _all;
    void _undo;
    moves.push({ ruleId: o.id, values: o.values.filter((v) => fresh.includes(v)), ...(left.length === 0 && { deleted: row }) });
    if (left.length === 0) await c.query("DELETE FROM value_rules WHERE id = $1", [o.id]);
    else await c.query('UPDATE value_rules SET "values" = $2, previous = NULL WHERE id = $1', [o.id, JSON.stringify(left)]);
  }
  await c.query('UPDATE value_rules SET "values" = $2, previous = NULL WHERE id = $1', [rule.id, JSON.stringify(all)]);
  return { fresh, moves };
}

// ---- the pick -------------------------------------------------------------------------------------------------------------------------

const ACTIONS = ["merge", "keep", "add"] as const;
type Action = (typeof ACTIONS)[number];
const decided = (): ApiError => new ApiError(409, "finding_decided", "This finding is already decided.");

function readPick(body: unknown): { messageId: string; action: Action; groups?: number[]; names: Map<number, string> } {
  const b = bodyObject(body, ["messageId", "action", "groups", "names"], ["messageId", "action"]);
  const issues: Issue[] = [];
  if (!isUuid(b["messageId"])) issues.push({ path: "/messageId", message: "Must be a message id." });
  if (typeof b["action"] !== "string" || !(ACTIONS as readonly string[]).includes(b["action"])) issues.push({ path: "/action", message: "Must be merge, keep or add." });
  let groups: number[] | undefined;
  if (b["groups"] !== undefined) {
    const g = b["groups"];
    if (!Array.isArray(g) || g.length < 1 || g.length > 50 || g.some((x) => !Number.isInteger(x) || x < 0 || x > 49) || new Set(g).size !== g.length) issues.push({ path: "/groups", message: "Must be 1 to 50 distinct group indexes." });
    else groups = g as number[];
  }
  const names = new Map<number, string>();
  if (b["names"] !== undefined) {
    if (!isRecord(b["names"])) issues.push({ path: "/names", message: "Must be an object of names by group index." });
    else
      for (const [k, v] of Object.entries(b["names"])) {
        const n = ruleName(v, `/names/${k}`);
        if (!/^[0-9]{1,2}$/.test(k)) issues.push({ path: `/names/${k}`, message: "Must be a group index." });
        else if ("issue" in n) issues.push(n.issue);
        else names.set(Number(k), n.name);
      }
  }
  if (issues.length > 0) throw invalid(issues);
  return { messageId: b["messageId"] as string, action: b["action"] as Action, ...(groups && { groups }), names };
}

export function findingRoutes(_app: FastifyInstance, deps: ApiDeps, route: Route): void {
  const pool = deps.pool;
  route("/api/v1/dashboards/:id/chat/finding", {
    POST: async (req) => {
      const pick = readPick(req.body);
      const id = (req.params as { id: string }).id;
      const actor = actorOf(req);
      for (let attempt = 0; attempt < 3; attempt++) {
        const d = await findDashboard(pool, id, { actor: req.actor, need: "edit" });
        const source = await sourceOfAuthorized(pool, d, "use", req.actor);
        const msg = (await pool.query<Row>(`SELECT ${COLUMNS} FROM dashboard_messages WHERE id = $1 AND dashboard_id = $2 AND outcome = 'propose_merge'`, [pick.messageId, d.id])).rows[0];
        if (!msg || !isRecord(msg.detail)) throw invalid([{ path: "/messageId", message: "Must be a finding of this dashboard." }]);
        // the groups as they are now: one that a rule or a kept record holds is decided, and so is every group of a finding from before a source change
        const read = (await readFindings(pool, source.id, d.id, [msg]))[0]!;
        const detail = read.detail as unknown as FindingDetail;
        if (Number(read.seq) <= (await chatFromSeq(pool, d.id))) throw decided();
        const targets = pick.groups ?? detail.groups.flatMap((g, i) => (g.status === "pending" ? [i] : []));
        if (targets.some((i) => detail.groups[i] === undefined)) throw invalid([{ path: "/groups", message: "Unknown group." }]);
        if (targets.length === 0 || targets.some((i) => detail.groups[i]!.status !== "pending")) throw decided();
        if ((pick.action === "add") !== (detail.kind === "add") && pick.action !== "keep") throw invalid([{ path: "/action", message: detail.kind === "add" ? "A new spelling is added or kept." : "A group is merged or kept." }]);
        for (const i of pick.names.keys()) if (!targets.includes(i)) throw invalid([{ path: `/names/${i}`, message: "Not a group of this pick." }]);

        // a column hidden since the finding was made is not merged (its spellings are not to be stored); an unreadable source does not block a pick
        const hiddenNow = await introspect(deps, source, { redactColumns: (await getSettings(pool)).redactColumns }).then((sc) => sc.tables.find((t) => t.name === detail.table)?.columns.find((c) => c.name === detail.column)?.redacted === true, () => false);
        if (hiddenNow) throw new ApiError(422, "column_hidden", "The column is hidden, so its values cannot be merged.");

        const picked = targets.map((i) => ({ i, g: detail.groups[i]!, name: pick.names.get(i) ?? detail.groups[i]!.name }));
        const n = sum(picked.map((p) => ({ rows: p.g.values.length })));
        const label =
          pick.action === "keep" ? "Keep separate"
          : pick.action === "add" ? `Add to “${picked[0]!.g.name}”`
          : picked.length > 1 ? `Merge all ${picked.length}` : "Merge";
        // a name the person changed is checked as a rename (`value-rules`); the values are read before the transaction
        const renamed = pick.action === "merge" ? picked.filter((p) => p.name !== p.g.name) : [];
        for (const p of renamed) if (picked.some((o) => o !== p && variantKey(o.name) === variantKey(p.name))) throw nameTakenError(p.name, `/names/${p.i}`);
        const raw = renamed.length > 0 ? await namedValues(deps, source, detail.table, detail.column) : [];
        let text =
          pick.action === "keep" ? `Kept ${picked.length} ${plural(picked.length, "group", "groups")} in “${detail.column}” separate.`
          : pick.action === "add" ? `Added ${spellings(n)} to “${picked[0]!.g.name}”.`
          : picked.length > 1 ? `Merged ${picked.length} groups in “${detail.column}”, ${n} spellings in all.`
          : `Merged ${spellings(n)} of “${detail.column}” as “${picked[0]!.name}”.`;
        let row = pick.action === "keep" ? undefined : picked.length > 1 ? `${detail.column} · ${picked.length} groups — merged` : `${detail.column} · ${spellings(n)} — ${pick.action === "add" ? "added" : "merged"}`;
        const user: Pending = { role: "user", text: label, detail: { codeMade: true }, ...(actor && { actor }) };

        // one transaction: re-check the finding under its lock, store the rules or kept records, mark the groups, store the messages and the audit rows
        const work = async (c: pg.PoolClient, version: number | null): Promise<{ finding: Row; user: Row; assistant: Row }> => {
          const locked = (await c.query<{ detail: FindingDetail }>("SELECT detail FROM dashboard_messages WHERE id = $1 FOR UPDATE", [msg.id])).rows[0];
          if (!locked || targets.some((i) => locked.detail.groups[i]?.status !== "pending")) throw decided();
          // again under the source's lock: another dashboard may have made the rule meanwhile, or the source may have changed
          await c.query("SELECT 1 FROM sources WHERE id = $1 FOR UPDATE", [source.id]);
          const now = resolveFindings([{ ...msg, detail: locked.detail }], await loadRecords(c, source.id), d.id, await chatFromSeq(c, d.id))[0]!.detail as unknown as FindingDetail;
          if (Number(msg.seq) <= (await chatFromSeq(c, d.id)) || targets.some((i) => now.groups[i]?.status !== "pending")) throw decided();
          const by = { actor: req.actor, dashboardId: d.id, version };
          const next = structuredClone(locked.detail);
          const added: { ruleId: string; values: string[] }[] = [];
          let moves: Move[] = [];
          let count = n;
          if (pick.action === "keep") {
            const { ids } = await addRecords(c, source.id, picked.map((p) => ({ kind: "kept" as const, table: detail.table, column: detail.column, values: p.g.values.map((v) => v.value) })), by);
            picked.forEach((p, k) => { next.groups[p.i]!.status = "kept"; next.groups[p.i]!.ruleId = ids[k]!; });
            await auditRule(c, source, req.actor, req.traceId, d.id, ruleAudit.kept(detail.column, source.name, picked.length));
          } else if (pick.action === "add") {
            const g = picked[0]!.g;
            const { fresh, moves: taken } = await extendRule(c, source.id, detail.table, detail.column, g.add, g.values.map((v) => v.value));
            moves = taken;
            next.groups[picked[0]!.i]!.status = "merged";
            next.groups[picked[0]!.i]!.ruleId = g.add!;
            added.push({ ruleId: g.add!, values: fresh });
            await auditRule(c, source, req.actor, req.traceId, d.id, ruleAudit.added(detail.column, source.name, fresh.length, 1, detail.origin === "ai"));
          } else {
            const rules = (await loadRecords(c, source.id)).filter((r) => r.kind === "merge" && r.table_name === detail.table && r.column_name === detail.column);
            for (const p of renamed) {
              const own = p.g.values.map((v) => v.value);
              // a rule that holds a value of the group may give its name: the group then joins it
              const others = rules.filter((r) => !r.values.some((v) => own.includes(v)));
              if (nameTaken(p.name, { currentName: p.g.name, own, otherNames: others.map((r) => r.name), raw: [...raw.filter((v) => !own.includes(v)), ...others.flatMap((r) => r.values)] })) throw nameTakenError(p.name, `/names/${p.i}`);
            }
            // a group whose name a rule has joins that rule (first, so the new rules below cannot empty it)
            const targets = picked.map((p) => ({ p, rule: rules.find((r) => variantKey(r.name!) === variantKey(p.name)) }));
            for (const { p, rule } of targets) {
              if (!rule) continue;
              const joined = await extendRule(c, source.id, detail.table, detail.column, rule.id, p.g.values.map((v) => v.value));
              if (joined.fresh.length === 0) throw decided();
              added.push({ ruleId: rule.id, values: joined.fresh });
              moves.push(...joined.moves);
              Object.assign(next.groups[p.i]!, { status: "merged", ruleId: rule.id, name: rule.name! });
              if (picked.length === 1) {
                count = joined.fresh.length;
                text = `Added ${spellings(count)} to “${rule.name}”.`;
                row = `${detail.column} · ${spellings(count)} — added`;
              }
            }
            const fresh = targets.filter((t) => !t.rule).map((t) => t.p);
            const made = await addRecords(c, source.id, fresh.map((p) => ({ kind: "merge" as const, table: detail.table, column: detail.column, name: p.name, values: p.g.values.map((v) => v.value) })), by);
            moves.push(...made.moves);
            fresh.forEach((p, k) => { next.groups[p.i]!.status = "merged"; next.groups[p.i]!.ruleId = made.ids[k]!; if (p.name !== p.g.name) next.groups[p.i]!.name = p.name; });
            await auditRule(c, source, req.actor, req.traceId, d.id, ruleAudit.added(detail.column, source.name, count, picked.length, detail.origin === "ai"));
          }
          if (picked.length > 1) for (const p of picked) next.groups[p.i]!.bulk = true;
          await c.query("UPDATE dashboard_messages SET detail = $2 WHERE id = $1", [msg.id, JSON.stringify(next)]);
          const stored = await append(c, d.id, [user, {
            role: "assistant", text, outcome: "merged", ...(version !== null && { version }),
            detail: { codeMade: true, finding: msg.id, action: pick.action, table: detail.table, column: detail.column, groups: picked.length, spellings: count, rows: row === undefined ? [] : [row], ...(added.length > 0 && { added }), ...(moves.length > 0 && { moves }) },
          }]);
          const finding = (await c.query<Row>(`SELECT ${COLUMNS} FROM dashboard_messages WHERE id = $1`, [msg.id])).rows[0]!;
          return { finding: (await readFindings(c, source.id, d.id, [finding]))[0]!, user: stored[0]!, assistant: stored[1]! };
        };

        let out: Awaited<ReturnType<typeof work>> | undefined;
        if (pick.action === "keep") out = await inTransaction(pool, (c) => work(c, null));
        else {
          // the version of reason `merge`: the document as it is, the actor the caller (Version N and Undo as for any change)
          const ok = await addVersion(pool, d.id, d.current_version, d.document, "merge", d.document.title, undefined, undefined, actor, async (c) => { out = await work(c, d.current_version + 1); });
          if (!ok) continue;
        }
        return {
          status: "ok", version: pick.action === "keep" ? d.current_version : d.current_version + 1, user: view(out!.user, req.actor?.id), assistant: view(out!.assistant, req.actor?.id), finding: view(out!.finding, req.actor?.id),
        };
      }
      throw new ApiError(409, "version_changed", "The dashboard changed since this message was written.");
    },
  });
}

/** The Undo of a version of reason `merge` (`undoTurn`): in the revert's transaction, deletes the rules the version made, takes back what it added to a rule and writes the audit row. */
export async function undoMerge(c: pg.PoolClient, source: Pick<SourceRow, "id" | "name">, dashboardId: string, version: number, actor: Actor | null, traceId?: string): Promise<void> {
  const rules = (await c.query<{ id: string; column_name: string }>("DELETE FROM value_rules WHERE source_id = $1 AND dashboard_id = $2 AND version = $3 RETURNING id, column_name", [source.id, dashboardId, version])).rows;
  // `added` is a list; a message stored before it was holds one object
  type Added = { ruleId: string; values: string[] };
  type Made = { added?: Added | Added[]; moves?: Move[]; column: string; table: string };
  const made = (await c.query<{ detail: Made }>("SELECT detail FROM dashboard_messages WHERE dashboard_id = $1 AND version = $2 AND outcome = 'merged'", [dashboardId, version])).rows;
  const columns = new Set(rules.map((r) => r.column_name));
  for (const m of made) {
    const d = m.detail;
    for (const a of [d?.added ?? []].flat()) {
      const r = (await c.query<{ values: string[] }>('SELECT "values" FROM value_rules WHERE id = $1 FOR UPDATE', [a.ruleId])).rows[0];
      if (r) await c.query('UPDATE value_rules SET "values" = $2, previous = NULL WHERE id = $1', [a.ruleId, JSON.stringify(r.values.filter((v) => !a.values.includes(v)))]);
      columns.add(d.column);
    }
    // what the pick took from other rules goes back: to the rule, or to the rule as it was when it was left empty and deleted; never a value another rule holds now
    for (const mv of d?.moves ?? []) {
      const held = new Set((await c.query<{ values: string[] }>("SELECT \"values\" FROM value_rules WHERE source_id = $1 AND kind = 'merge' AND table_name = $2 AND column_name = $3", [source.id, d.table, d.column])).rows.flatMap((x) => x.values));
      const back = mv.values.filter((v) => !held.has(v));
      if (back.length === 0) continue;
      const r = (await c.query<{ values: string[] }>('SELECT "values" FROM value_rules WHERE id = $1 FOR UPDATE', [mv.ruleId])).rows[0];
      if (r) await c.query('UPDATE value_rules SET "values" = $2, previous = NULL WHERE id = $1', [mv.ruleId, JSON.stringify([...r.values, ...back])]);
      else if (mv.deleted) {
        const o = mv.deleted;
        await c.query(
          'INSERT INTO value_rules (id, source_id, kind, table_name, column_name, name, "values", actor_id, actor_kind, actor_label, dashboard_id, version, created_at, renamed_by_id, renamed_by_kind, renamed_by_label) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)',
          [mv.ruleId, source.id, o.kind, o.table_name, o.column_name, o.name, JSON.stringify(back), o.actor_id, o.actor_kind, o.actor_label, o.dashboard_id, o.version, o.created_at, o.renamed_by_id, o.renamed_by_kind, o.renamed_by_label],
        );
      }
      columns.add(d.column);
    }
  }
  for (const column of columns) await insertAudit(c, { kind: "settings", status: "ok", durationMs: 0, sourceId: source.id, dashboardId, text: ruleAudit.undone(column, source.name), ...(traceId !== undefined && { traceId }), actor });
}
