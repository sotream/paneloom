/** What each answer of a clarifying question covers (`answer-coverage`): counted by code from the filters the model wrote, before the question is stored. */
import { isDeepStrictEqual } from "node:util";
import type { Widget } from "@paneloom/catalog";
import type { Schema } from "@paneloom/data";
import type { ClarificationRows } from "@paneloom/model";
import { adapterFor, type ApiDeps, type SourceRow } from "./context.js";
import { withAsk } from "./row-rules.js";
import { countRows } from "./run-extras.js";
import { onlyDateColumn, type Ask } from "./unusual.js";
import { withValueRules } from "./value-rules.js";

type Query = Widget["query"];

const DEADLINE_MS = 2500;

/** One option: its rows of the table's, and its first and last day when they are not the table's own. `mixed`: no filter, so it holds the rows of the other options together. */
export type AnswerCoverage = { rows: number; total: number; mixed?: true; from?: string; until?: string };
/** `coverageYears`: the table's dates cross a calendar year, so a month needs its year. */
export type Coverage = { coverage: AnswerCoverage[]; coverageYears?: true };

/** Undefined when every option keeps the same rows by its filters. `check` throws for a filter the schema does not allow, before any query. */
export async function countAnswers(ask: Ask, check: (spec: object) => unknown, schema: Schema, hidden: readonly string[], source: string, rows: ClarificationRows): Promise<Coverage | undefined> {
  const { table } = rows;
  const filters = rows.filters as Query["filters"][];
  if (filters.every((f) => isDeepStrictEqual(f, filters[0]))) return undefined;
  for (const f of filters) check({ source, table, measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: f, orderBy: [], limit: 1 });
  const date = onlyDateColumn(schema, table, hidden);
  const all = await countRows(ask, { source, table }, [], date);
  const coverage: AnswerCoverage[] = [];
  for (const f of filters) {
    if (f.length === 0) {
      coverage.push({ rows: all.rows, total: all.rows, mixed: true });
      continue;
    }
    const one = await countRows(ask, { source, table }, f, date);
    const dated = one.first !== null && one.last !== null && all.first !== null && all.last !== null && (one.first > all.first || one.last < all.last);
    coverage.push({ rows: one.rows, total: all.rows, ...(dated && { from: one.first!, until: one.last! }) });
  }
  const years = coverage.some((c) => c.from !== undefined) && all.first!.slice(0, 4) !== all.last!.slice(0, 4);
  return { coverage, ...(years && { coverageYears: true as const }) };
}

/** `schema`: the one the turn used. All answers are counted or none: a wrong filter, a failed count or 2.5 seconds leave the plain question. */
export async function answerCoverage(deps: ApiDeps, source: SourceRow, schema: Schema, hidden: readonly string[], rows: ClarificationRows | undefined): Promise<Coverage | undefined> {
  if (!rows) return undefined;
  let timer: NodeJS.Timeout | undefined;
  try {
    const reading = withValueRules(deps, source, schema).then((s) =>
      withAsk(deps, source, s, DEADLINE_MS, (ask) => countAnswers(ask, (spec) => adapterFor(deps, source).compile(spec, s), s, hidden, source.key, rows)));
    reading.catch(() => undefined);
    return await Promise.race([reading, new Promise<undefined>((resolve) => { timer = setTimeout(() => resolve(undefined), DEADLINE_MS); })]);
  } catch (err) {
    deps.log.warn({ err: { name: (err as Error).name } }, "answers not counted");
    return undefined;
  } finally {
    clearTimeout(timer);
  }
}
