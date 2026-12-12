import { createHash } from "node:crypto";
import { readCityKeys, suggestName, synonymColumn, SYNONYM_MAX_CHARS, SYNONYM_MAX_KEYS, type CityKey, type Schema } from "@paneloom/data";
import { suggestSynonyms, synonymPromptVersions } from "@paneloom/model";
import { withSource } from "./access.js";
import { reserveModelTokens } from "./budgets.js";
import { adapterFor, type ApiDeps, type SourceRow } from "./context.js";
import type { FindingDetail, FindingGroup } from "./findings.js";
import { RULE_LIMITS, type RuleRecord } from "./value-rules.js";
import type { SettingsRow } from "./context.js";
import type { Actor } from "../auth/roles.js";

/** `value-synonyms`: the answers are kept in memory only, 60 minutes (60 seconds for a failure), at most 200 entries. */
const TTL_MS = 3_600_000;
const FAIL_MS = 60_000;
const MAX_ENTRIES = 200;

type Entry = { at: number; groups: string[][] | "failed" };
export class SynonymCache {
  // a Map keeps insertion order: the first key is the oldest
  private readonly entries = new Map<string, Entry>();
  static key(sourceId: string, table: string, column: string, sent: readonly string[]): string {
    return `${sourceId}\0${createHash("sha256").update(JSON.stringify([table, column, [...sent].sort(), `synonyms@${synonymPromptVersions.synonyms}`])).digest("hex")}`;
  }
  get(key: string, now = Date.now()): Entry["groups"] | undefined {
    const e = this.entries.get(key);
    if (!e) return undefined;
    if (now - e.at >= (e.groups === "failed" ? FAIL_MS : TTL_MS)) return void this.entries.delete(key);
    return e.groups;
  }
  set(key: string, groups: Entry["groups"], now = Date.now()): void {
    this.entries.delete(key);
    this.entries.set(key, { at: now, groups });
    while (this.entries.size > MAX_ENTRIES) this.entries.delete(this.entries.keys().next().value!);
  }
  /** Replace file, a deleted source. */
  drop(sourceId: string): void {
    for (const k of [...this.entries.keys()]) if (k.startsWith(`${sourceId}\0`)) this.entries.delete(k);
  }
  /** A change of the hidden columns or of the category-values setting. */
  clear(): void {
    this.entries.clear();
  }
  get size(): number {
    return this.entries.size;
  }
}
export const synonymCache = new SynonymCache();

/** `fresh`: for a rule's item, the spellings of a key whose representative is the rule's name and that the rule does not hold yet (offered in `Add to`). */
export type Item = { sent: string; raws: { value: string; rows: number }[]; rule?: RuleRecord; fresh?: { value: string; rows: number }[] };
const bytes = (a: string, b: string): number => Buffer.compare(Buffer.from(a), Buffer.from(b));
const sum = (xs: readonly { rows: number }[]): number => xs.reduce((n, x) => n + x.rows, 0);

/** The things that are sent: the representative of each key, or the name of the rule that holds its values (all spellings of a rule are one item). Undefined over the cap. */
export function itemsOf(keys: readonly CityKey[], rules: readonly RuleRecord[]): Item[] | undefined {
  const all = keys.flatMap((k) => k.values);
  const items: Item[] = [];
  const held = new Set<string>();
  for (const rule of rules) {
    const raws = all.filter((r) => rule.values.includes(r.value));
    if (raws.length === 0 || items.some((i) => i.sent === rule.name)) continue;
    raws.forEach((r) => held.add(r.value));
    items.push({ sent: rule.name!, raws, rule });
  }
  for (const k of keys) {
    const left = k.values.filter((r) => !held.has(r.value));
    if (left.length === 0) continue;
    const sent = suggestName(left);
    const at = items.find((i) => i.sent === sent);
    if (at) (at.rule ? (at.fresh ??= []) : at.raws).push(...left);
    else items.push({ sent, raws: left });
  }
  if (items.length > SYNONYM_MAX_KEYS || items.some((i) => [...i.sent].length > SYNONYM_MAX_CHARS)) return undefined;
  return items;
}

const heldByKept = (values: readonly string[], kept: readonly RuleRecord[]): boolean => kept.some((k) => values.every((v) => k.values.includes(v)));

/** Whether there is anything to ask: two things to compare, and one that is not decided (not a rule, not wholly in a kept record). */
export function due(items: readonly Item[], kept: readonly RuleRecord[]): boolean {
  return items.length >= 2 && items.some((i) => i.rule === undefined && !heldByKept(i.raws.map((r) => r.value), kept));
}

/**
 * The model's groups of sent strings expanded to the raw spellings of the column (`value-synonyms`): a name the model wrote is never used, only the strings that were sent. A group with a
 * rule's name becomes an `Add to` group of the other spellings (never two rules); a group that a `kept` record holds is dropped. Largest first, one group at a time is the caller's.
 */
export function expand(groups: readonly (readonly string[])[], items: readonly Item[], kept: readonly RuleRecord[]): FindingGroup[] {
  const by = new Map(items.map((i) => [i.sent, i]));
  const out: FindingGroup[] = [];
  for (const g of groups) {
    const members = g.map((s) => by.get(s)).filter((i): i is Item => i !== undefined);
    const rules = members.filter((m) => m.rule !== undefined);
    if (members.length < 2 || rules.length > 1) continue;
    const fresh = members.flatMap((m) => (m.rule === undefined ? m.raws : (m.fresh ?? [])));
    const values = [...fresh].sort((a, b) => b.rows - a.rows || bytes(a.value, b.value));
    if (values.length === 0 || values.length > RULE_LIMITS.values || heldByKept(values.map((v) => v.value), kept)) continue;
    const rule = rules[0]?.rule;
    const total = sum(values);
    if (rule) out.push({ name: rule.name!, rows: total, values, changeRows: total, status: "pending", add: rule.id });
    else {
      if (values.length < 2) continue;
      const name = suggestName(values);
      out.push({ name, rows: total, values, changeRows: total - (values.find((v) => v.value === name)?.rows ?? 0), status: "pending" });
    }
  }
  return out.sort((a, b) => b.rows - a.rows || bytes(a.name, b.name));
}

/** A column that the dashboard's widgets read and that may be sent: a city column of a table, not hidden, not unique (see `synonymColumn`). */
export const cityColumnsRead = (schema: Schema, wanted: readonly { table: string; column: string }[]): { table: string; column: string }[] =>
  wanted.filter((w) => {
    const t = schema.tables.find((x) => x.name === w.table);
    const c = t?.columns.find((x) => x.name === w.column);
    return t !== undefined && c !== undefined && synonymColumn(t, c);
  });

/**
 * The suggestion finding of a turn that found nothing to decide (`value-merge-chat`, "A suggestion is a finding that a person confirms"): for the first city column that the
 * widgets read and that passes the cap, at most one model request, or the cached answer. A failure of any kind is undefined (no finding, no message). `skip` says that the column's
 * latest finding is still undecided (it is not repeated).
 */
export const SYNONYM_STEP_MS = 8000;
type Ctx = { dashboardId?: string; traceId?: string; actor?: Actor | null; skip?: (table: string, column: string) => Promise<boolean>; deadlineMs?: number };

/** The whole step (reads, the call, the latest-finding read) has one total deadline of 8 s (`SYNONYM_STEP_MS`): past it the turn gets no finding, nothing is cached as failed, and the turn's answer is unaffected. */
export async function synonymFinding(
  deps: ApiDeps, source: SourceRow, schema: Schema, wanted: readonly { table: string; column: string }[], settings: SettingsRow, records: readonly RuleRecord[], ctx: Ctx = {},
): Promise<FindingDetail | undefined> {
  const ctl = new AbortController();
  let timer: NodeJS.Timeout | undefined;
  const limit = new Promise<undefined>((resolve) => {
    timer = setTimeout(() => {
      ctl.abort();
      resolve(undefined);
    }, ctx.deadlineMs ?? SYNONYM_STEP_MS);
  });
  const run = step(deps, source, schema, wanted, settings, records, ctx, ctl.signal);
  run.catch(() => undefined);
  try {
    return await Promise.race([run, limit]);
  } finally {
    clearTimeout(timer);
  }
}

async function step(
  deps: ApiDeps, source: SourceRow, schema: Schema, wanted: readonly { table: string; column: string }[], settings: SettingsRow, records: readonly RuleRecord[], ctx: Ctx, signal: AbortSignal,
): Promise<FindingDetail | undefined> {
  if (!settings.categoryValues || wanted.length === 0) return undefined;
  // `schema` was read with the hidden columns marked (`redactColumns`, the default pattern); the unique keys are asked of the catalog by `readCityKeys`
  const adapter = adapterFor(deps, source);
  for (const w of cityColumnsRead(schema, wanted)) {
    const table = schema.tables.find((t) => t.name === w.table)!;
    const keys = await withSource(deps, source, (conn) => readCityKeys(adapter, conn, table, w.column));
    if (!keys) continue;
    const mine = records.filter((r) => r.table_name === w.table && r.column_name === w.column);
    const items = itemsOf(keys, mine.filter((r) => r.kind === "merge"));
    const kept = mine.filter((r) => r.kind === "kept");
    if (!items || !due(items, kept)) continue;
    if (ctx.skip && (await ctx.skip(w.table, w.column))) return undefined;
    const sent = items.map((i) => i.sent);
    const key = SynonymCache.key(source.id, w.table, w.column, sent);
    let groups = synonymCache.get(key);
    if (groups === undefined) {
      groups = await ask(deps, source, sent, ctx.dashboardId ?? null, ctx.traceId, ctx.actor ?? null, signal);
      // not cached: a refused budget, a remote provider not allowed, or a step that ran out of time
      if (groups === undefined || signal.aborted) return undefined;
      synonymCache.set(key, groups);
    }
    if (groups === "failed") return undefined;
    const found = expand(groups, items, kept)[0];
    if (!found) return undefined;
    return { codeMade: true, origin: "ai", kind: found.add ? "add" : "merge", table: w.table, column: w.column, rows: sum(keys.flatMap((k) => k.values)), groups: [found] };
  }
  return undefined;
}

/** What is no failure of the call and is never cached as one: the request was not made, or was cut off by the caller. */
const NOT_A_CALL_FAILURE = new Set(["remote_not_allowed", "cancelled", "invalid_input", "prompt_too_large"]);

/**
 * The one request: reserved against the token budget, bounded by the model package (512 tokens, 8 s, no repair), settled with what the provider reports. Never throws. Undefined: no
 * answer and nothing to cache (a refused budget, a remote provider not allowed, a cut-off); `"failed"`: the provider or the call failed (cached for 60 seconds).
 */
async function ask(deps: ApiDeps, source: SourceRow, sent: string[], dashboardId: string | null, traceId: string | undefined, actor: Actor | null, signal: AbortSignal): Promise<string[][] | "failed" | undefined> {
  let reservation: Awaited<ReturnType<typeof reserveModelTokens>> | undefined;
  try {
    reservation = await reserveModelTokens(deps, { kind: "chat", sourceId: source.id, dashboardId, text: "suggest synonyms", ...(traceId !== undefined && { traceId }), actor });
    const r = await suggestSynonyms(deps.provider, sent, { allowRemote: deps.config.model.allowRemote, signal });
    const used = r.usage;
    await deps.limits.budgets.record("model_tokens", reservation.actorId, (used?.inputTokens ?? 0) + (used?.outputTokens ?? 0) - reservation.amount);
    reservation = undefined;
    deps.metrics.modelTokens(used?.inputTokens ?? 0, used?.outputTokens ?? 0);
    if (r.type === "groups") return r.groups;
    deps.log.warn({ traceId, code: r.code }, "synonym request failed");
    if (NOT_A_CALL_FAILURE.has(r.code)) return undefined;
    return "failed";
  } catch (err) {
    // a refused budget or a failed count: no finding. Counts and codes only, never a value
    deps.log.warn({ traceId, code: (err as { code?: string }).code ?? "error" }, "synonym request failed");
  }
  if (reservation) await deps.limits.budgets.record("model_tokens", reservation.actorId, -reservation.amount).catch(() => undefined);
  return undefined;
}

