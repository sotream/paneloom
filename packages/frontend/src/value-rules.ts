import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { isAbort } from "./api.js";
import type { Widget } from "@paneloom/catalog";
import { spellingText, type MergedMarkerProps, type Spelling } from "@paneloom/design-system";
import type { Me, ValueRuleView } from "./types.js";

/**
 * The value rules of the dashboard's source (`value-rules`): what the widgets need to mark a merged value, what the chat and the Choices rows need to change them.
 * `changed(table, column)` is called after a rule of that column was made or removed: the widgets that read the column run again (the server applies the current rules).
 */
export type ValueRulesState = {
  sourceId: string | undefined;
  /** The signed-in person, for a marker's "by you". */
  me?: Me | undefined;
  rules: readonly ValueRuleView[];
  /** The list has been read (or failed, or took too long): results may paint, so a marker is never added to a value that was already on screen. */
  ready: boolean;
  /** The rules are read again, and the widgets that read `column` of `table` run again. */
  changed(table: string, column: string): void;
  /** How many times a rule of this column changed since the page opened: part of what a run depends on. */
  revision(table: string, column: string): number;
};

export const NO_RULES: ValueRulesState = { sourceId: undefined, rules: [], ready: true, changed: () => undefined, revision: () => 0 };
export const ValueRulesContext = createContext<ValueRulesState>(NO_RULES);
export const useValueRules = () => useContext(ValueRulesContext);

/** A column of a table of the source, as one key. */
export const columnKey = (table: string, column: string) => `${table}\0${column}`;

/** The active rules of one column. */
export const rulesOf = (rules: readonly ValueRuleView[], table: string, column: string): ValueRuleView[] =>
  rules.filter((r) => r.active && r.table === table && r.column === column);

/** The page of a source's Value rules list at a column; `edit` opens the name field of its first rule. */
export const rulesHref = (sourceId: string, c: { table: string; column: string }, edit = false): string =>
  `#/sources/${encodeURIComponent(sourceId)}?table=${encodeURIComponent(c.table)}&column=${encodeURIComponent(c.column)}${edit ? "&edit=1" : ""}`;

/** Who sees a marker: the signed-in person (for "by you") and the dashboard's source (for the link to the list). */
export type MarkerViewer = { me?: Me | undefined; sourceId?: string | undefined };

/** The marker's data for a rule, or undefined when the server lists no spelling (a column that Settings hide). */
export function markerOf(rule: ValueRuleView | undefined, { me, sourceId }: MarkerViewer = {}): MergedMarkerProps | undefined {
  if (!rule || rule.values.length === 0) return undefined;
  const who = rule.renamed ? rule.renamedBy : rule.actor;
  const verb = rule.renamed ? "Renamed" : "Merged";
  return {
    spellings: rule.values as Spelling[],
    count: rule.values.length,
    ...(rule.renamed && { title: `Renamed from ${spellingText(rule.values.reduce((a, b) => (b.rows > a.rows ? b : a)).value)}` }),
    byline: !who ? `${verb} manually` : mine({ actor: who }, me) ? `${verb} by you` : `${verb} by ${who.label}`,
    ...(sourceId && { listHref: rulesHref(sourceId, rule) }),
  };
}

/** The rule of the column whose name is `label` (the label a widget shows for a value that the rule made). */
export const ruleNamed = (rules: readonly ValueRuleView[], table: string, column: string, label: string): ValueRuleView | undefined => rulesOf(rules, table, column).find((r) => r.name === label);

type Query = Widget["query"];
type Ref = { table?: string | undefined };
const ownTable = (q: Query, ref: Ref) => ref.table === undefined || ref.table === q.table;

/** The text columns of the base table that a widget reads as a dimension (no bucket) or a filter field, as the server reads them (a joined table's column is not one). */
export function columnsRead(q: Query): { table: string; column: string }[] {
  const out = new Map<string, { table: string; column: string }>();
  for (const d of q.dimensions) if (d.bucket === undefined && ownTable(q, d)) out.set(columnKey(q.table, d.field), { table: q.table, column: d.field });
  for (const f of q.filters) if (ownTable(q, f)) out.set(columnKey(q.table, f.field), { table: q.table, column: f.field });
  return [...out.values()];
}

/** The base-table column that a dimension alias of the widget reads, or undefined for a bucketed or joined one. */
export function dimensionColumn(q: Query, alias: string | undefined): { table: string; column: string } | undefined {
  const d = q.dimensions.find((x) => x.alias === alias);
  return d && d.bucket === undefined && ownTable(q, d) ? { table: q.table, column: d.field } : undefined;
}

/** The rule that a KPI's query filters on: a filter on a column with a rule whose value (or one of the values) is the rule's name. */
export function filteredRule(q: Query, rules: readonly ValueRuleView[]): ValueRuleView | undefined {
  for (const f of q.filters) {
    if (!ownTable(q, f) || (f.op !== "eq" && f.op !== "in")) continue;
    const wanted = Array.isArray(f.value) ? f.value : [f.value];
    const rule = rulesOf(rules, q.table, f.field).find((r) => wanted.includes(r.name));
    if (rule) return rule;
  }
  return undefined;
}

/** Whether the person who is signed in made a rule (the list gives the actor's kind and public label, no flag). */
export function mine(rule: Pick<ValueRuleView, "actor">, me: Me | undefined): boolean {
  if (!rule.actor || !me) return false;
  const at = me.label.indexOf("@");
  const pub = at < 0 ? me.label : me.label.slice(0, at) || "user";
  return rule.actor.kind === me.kind && rule.actor.label === pub;
}

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);
export const spellingsText = (n: number) => `${n} ${plural(n, "spelling", "spellings")}`;

/** The Choices line of a column: one rule, or two or more groups (the `value-rules` wording). */
export function ruleLine(column: string, rules: readonly ValueRuleView[]): string {
  if (rules.length === 1) return `“${column}”: ${spellingsText(rules[0]!.values.length)} merged as “${rules[0]!.name}”.`;
  const renamed = rules.filter((r) => r.renamed).length;
  if (renamed > 0) return `“${column}”: ${rules.length} groups merged, ${renamed} renamed`;
  const n = rules.reduce((sum, r) => sum + r.values.length, 0);
  return `“${column}”: ${rules.length} groups merged, ${n} spellings in all.`;
}

/** The lookup a widget's models use: the marker of a text that a rule made, for a dimension alias of the widget's query. Undefined while the source has no rule. */
export function mergedLookup(q: Query, rules: readonly ValueRuleView[], viewer: MarkerViewer = {}): ((alias: string, text: string) => MergedMarkerProps | undefined) | undefined {
  if (rules.length === 0) return undefined;
  return (alias, text) => {
    const c = dimensionColumn(q, alias);
    return c ? markerOf(ruleNamed(rules, c.table, c.column, text), viewer) : undefined;
  };
}

/** How long the results wait for the rules before they paint without them. */
export const RULES_WAIT_MS = 2500;

/**
 * The state the Dashboard provides: the source's rules (the last good list stays on screen while it is read again, an error reads as no rules) and the revision counters.
 * The read starts with the page, before any widget has an answer, so a marker is there when the values are.
 */
export function useValueRulesState(sourceId: string | undefined, read: (sourceId: string, signal: AbortSignal) => Promise<{ rules: ValueRuleView[] }>, me?: Me): ValueRulesState {
  const [rules, setRules] = useState<{ sourceId: string; list: readonly ValueRuleView[] }>();
  const [again, setAgain] = useState(0);
  // a read that does not answer in time does not hold the results: they paint without markers
  const [late, setLate] = useState<string>();
  useEffect(() => {
    if (!sourceId) return;
    const t = window.setTimeout(() => setLate(sourceId), RULES_WAIT_MS);
    return () => window.clearTimeout(t);
  }, [sourceId]);
  // the revision of a column counts a change that the re-read list already has: the widgets run again after it, so the result and the markers change in one paint
  // (a re-read that fails, or takes longer than RULES_WAIT_MS, does not hold them)
  const revisions = useRef(new Map<string, number>());
  const waiting = useRef<string[]>([]);
  const [tick, setTick] = useState(0);
  const flush = useCallback(() => {
    if (waiting.current.length === 0) return;
    for (const k of waiting.current) revisions.current.set(k, (revisions.current.get(k) ?? 0) + 1);
    waiting.current = [];
    setTick((n) => n + 1);
  }, []);
  const fn = useRef(read);
  fn.current = read;
  useEffect(() => {
    if (!sourceId) return;
    const ctl = new AbortController();
    fn.current(sourceId, ctl.signal).then(
      (r) => {
        if (ctl.signal.aborted) return;
        setRules({ sourceId, list: r.rules });
        flush();
      },
      (e: unknown) => {
        if (ctl.signal.aborted || isAbort(e)) return;
        // the last good list stays; with none, there are no rules
        setRules((prev) => (prev?.sourceId === sourceId ? prev : { sourceId, list: [] }));
        flush();
      },
    );
    return () => ctl.abort();
  }, [sourceId, again]);
  const changed = useCallback((table: string, column: string) => {
    waiting.current.push(columnKey(table, column));
    window.setTimeout(flush, RULES_WAIT_MS);
    setAgain((n) => n + 1);
  }, [flush]);
  const list = rules && rules.sourceId === sourceId ? rules.list : NO_RULES.rules;
  const ready = !sourceId || (rules !== undefined && rules.sourceId === sourceId) || late === sourceId;
  return useMemo(() => ({ sourceId, me, rules: list, ready, changed, revision: (t: string, c: string) => revisions.current.get(columnKey(t, c)) ?? 0 }), [sourceId, me, list, ready, changed, tick]);
}
