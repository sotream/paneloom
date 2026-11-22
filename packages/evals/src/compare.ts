import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { categories } from "./cases.js";
import { percent, type CaseResult, type EvalReport } from "./report.js";

export type CompareOptions = {
  /** Least runs per case that every report must have (default 1). */
  minRepeat?: number;
  /**
   * Also require the overall pass rate on the common cases to rise. A change that adds new behaviour together with new cases (cases the before report lacks)
   * needs no gain on the common cases if no case dropped beyond the tolerance and every new case passes at least 4 of 5 runs (the owner's rule, 2026-11-16).
   */
  requireGain?: boolean;
  /** Two models on the same cases: no verdict. */
  acrossModels?: boolean;
  /** Tie the after report to the code: the prompt ids of the built model package and the case ids of the checkout. */
  current?: { promptVersions: string[]; caseIds: string[] };
  /** The one re-run of the cases that dropped; it holds only those cases. */
  rerun?: EvalReport;
};
export type CompareResult = { code: 0 | 1 | 2; text: string; markdown: string };

type Counts = { passed: number; runs: number };
const counts = (c: CaseResult | undefined): Counts | undefined => (c ? { runs: c.runs ?? 1, passed: c.passedRuns ?? (c.outcome === "passed" ? 1 : 0) } : undefined);
const show = (c: Counts | undefined) => (c ? `${c.passed}/${c.runs}` : "missing");
/** `a` is lower than `b`, compared exactly by cross-multiplication. */
const lower = (a: Counts, b: Counts) => a.passed * b.runs < b.passed * a.runs;
/**
 * A drop that does not block: (a) one run lost at the same repeat, or (b) the case was at most 1 of 5 before (a fraction of at most 0.2).
 * Only for a case that did fall; a missing case is never tolerated.
 */
const tolerance = (b: Counts, a: Counts): string | undefined =>
  b.runs === a.runs && a.passed === b.passed - 1 ? "one run" : b.passed * 5 <= b.runs ? "was at most 1 of 5" : undefined;
/** A new case passes when at least 4 of 5 of its runs do (compared exactly, so 8 of 10 passes and 7 of 10 does not). */
const newCasePasses = (c: Counts): boolean => c.passed * 5 >= c.runs * 4;
const rate = (c: Counts) => (c.runs === 0 ? 0 : c.passed / c.runs);
const sum = (list: Counts[]): Counts => ({ passed: list.reduce((a, c) => a + c.passed, 0), runs: list.reduce((a, c) => a + c.runs, 0) });
const pct = (c: Counts) => `${percent(rate(c))}%`;

const refuse = (message: string): CompareResult => ({ code: 2, text: `${message}\n`, markdown: `${message}\n` });

function table(head: string[], rows: string[][]): { text: string; markdown: string } {
  const width = head.map((h, i) => Math.max(h.length, ...rows.map((r) => (r[i] ?? "").length)));
  const line = (r: string[]) => r.map((c, i) => c.padEnd(width[i] ?? 0)).join("  ").trimEnd();
  return {
    text: [line(head), ...rows.map(line)].join("\n"),
    markdown: [`| ${head.join(" | ")} |`, `| ${head.map(() => "---").join(" | ")} |`, ...rows.map((r) => `| ${r.map((c) => c.replace(/\|/g, "\\|")).join(" | ")} |`)].join("\n"),
  };
}

function checkRuns(label: string, r: EvalReport, minRepeat: number): string | undefined {
  const few = r.cases.find((c) => (c.runs ?? 1) < minRepeat);
  return few ? `The ${label} report has a case with fewer than ${minRepeat} runs (${few.id}); --min-repeat ${minRepeat} is not met.` : undefined;
}

function checkCurrent(r: EvalReport, current: NonNullable<CompareOptions["current"]>, label: string): string | undefined {
  const named = r.promptVersions;
  if (!named || named.length === 0) return `The ${label} report does not name its prompt versions, so it cannot be tied to this code (--current).`;
  // the report must have used at least one generate prompt the code builds (one run uses several families)
  const generate = current.promptVersions.filter((v) => v.startsWith("generate@"));
  if (generate.length > 0 && !named.some((v) => generate.includes(v))) return `The ${label} report lists ${named.join(", ")} but the code is at ${current.promptVersions.join(", ")} (--current).`;
  const stale = named.filter((v) => !current.promptVersions.includes(v));
  if (stale.length > 0) return `The ${label} report lists ${stale.join(", ")}, which the code does not have (--current).`;
  const have = new Set(r.cases.map((c) => c.id));
  const missing = current.caseIds.filter((id) => !have.has(id));
  if (missing.length > 0) return `The ${label} report lacks ${missing.length} case id(s) of the checkout, such as ${missing[0]} (--current).`;
  return undefined;
}

/** Compares two reports. Pure: it reads nothing and prints nothing. */
export function compareReports(before: EvalReport, after: EvalReport, options: CompareOptions = {}): CompareResult {
  const minRepeat = options.minRepeat ?? 1;
  const reports: [string, EvalReport][] = [["before", before], ["after", after], ...(options.rerun ? ([["re-run", options.rerun]] as [string, EvalReport][]) : [])];
  for (const [label, r] of reports) {
    if (r.mode !== before.mode || r.deterministic !== before.deterministic) return refuse(`The ${label} report differs from the before report in mode or deterministic, so they cannot be compared.`);
    const few = checkRuns(label, r, minRepeat);
    if (few) return refuse(few);
  }
  if (options.acrossModels) return acrossModels(before, after);
  if (options.current) {
    const bad = checkCurrent(after, options.current, "after") ?? (options.rerun ? checkCurrent(options.rerun, { ...options.current, caseIds: [] }, "re-run") : undefined);
    if (bad) return refuse(bad);
  }

  const beforeBy = new Map(before.cases.map((c) => [c.id, c]));
  const afterBy = new Map(after.cases.map((c) => [c.id, c]));
  type Row = { id: string; category: string; b?: Counts; a?: Counts; drop: boolean; tolerated?: { reason: string; after: Counts } };
  const rows: Row[] = [];
  for (const [id, c] of beforeBy) {
    const b = counts(c)!;
    const a = counts(afterBy.get(id));
    const row: Row = { id, category: afterBy.get(id)?.category ?? c.category ?? "", b, ...(a ? { a } : {}), drop: a === undefined || lower(a, b) };
    const reason = a !== undefined && row.drop ? tolerance(b, a) : undefined;
    if (reason !== undefined && a !== undefined) {
      row.drop = false;
      row.tolerated = { reason, after: a };
    }
    rows.push(row);
  }
  const added = after.cases.filter((c) => !beforeBy.has(c.id));

  // the one re-run: only a case that would block may be in it, and a removed case cannot be saved by it
  const rerunBy = new Map((options.rerun?.cases ?? []).map((c) => [c.id, counts(c)!]));
  const notes = new Map<string, string>();
  let held = 0;
  if (options.rerun) {
    const blockingIds = new Set(rows.filter((r) => r.drop && r.a !== undefined).map((r) => r.id));
    const stray = [...rerunBy.keys()].filter((id) => !blockingIds.has(id));
    if (stray.length > 0) return refuse(`The re-run holds only the cases that would block; ${stray.join(", ")} did not (or were removed, or were tolerated).`);
    for (const row of rows) {
      const again = rerunBy.get(row.id);
      if (!row.drop || row.a === undefined || again === undefined) continue;
      if (!lower(again, row.b!)) {
        row.drop = false;
        held++;
        notes.set(row.id, `re-run ${show(again)}`);
        continue;
      }
      const reason = tolerance(row.b!, again);
      if (reason === undefined) notes.set(row.id, `DROP, re-run ${show(again)}`);
      else {
        row.drop = false;
        row.tolerated = { reason, after: again };
        notes.set(row.id, `tolerated (${reason}), re-run ${show(again)}`);
      }
    }
  }
  const dropped = rows.filter((r) => r.drop);
  const tolerated = rows.filter((r) => r.tolerated !== undefined);

  const common = rows.filter((r) => r.a !== undefined);
  const overallBefore = sum(common.map((r) => r.b!));
  const overallAfter = sum(common.map((r) => r.a!));
  const gain = overallAfter.passed * overallBefore.runs > overallBefore.passed * overallAfter.runs;

  const body = rows.map((r) => [r.id, r.category, show(r.b), show(r.a), notes.get(r.id) ?? (r.drop ? "DROP" : r.tolerated ? `tolerated (${r.tolerated.reason})` : "")]);
  const t = table(["Case", "Category", "Before", "After", ""], [...body, ["Overall", "", pct(overallBefore), pct(overallAfter), ""]]);
  const tail: string[] = [];
  if (added.length > 0) tail.push(`new in after: ${added.length} case${added.length === 1 ? "" : "s"} (not counted as a drop)`);
  if (held > 0) tail.push(`${held} case${held === 1 ? "" : "s"} dropped and held in the one re-run.`);
  const toleratedLines = tolerated.map((r) => `${r.id}: ${show(r.b)} to ${show(r.tolerated!.after)} (${r.tolerated!.reason})`);
  let code: 0 | 1 = 0;
  if (dropped.length > 0) {
    code = 1;
    tail.push(`${dropped.length} case${dropped.length === 1 ? "" : "s"} dropped. Not accepted.`);
  } else if (options.requireGain && !gain && added.length > 0) {
    // new behaviour with new cases: no gain on the common cases is needed when every new case passes at least 4 of 5 runs
    const weak = added.filter((c) => !newCasePasses(counts(c)!));
    if (weak.length > 0) {
      code = 1;
      tail.push(`No case dropped and no gain on the common cases (${pct(overallBefore)} to ${pct(overallAfter)}), and a new case passes fewer than 4 of 5 runs: ${weak.map((c) => `${c.id} ${show(counts(c))}`).join(", ")}. Not accepted.`);
    } else {
      tail.push(`No gain on the common cases (${pct(overallBefore)} to ${pct(overallAfter)}); accepted as a change with new cases: every new case passes at least 4 of 5 runs (${added.map((c) => `${c.id} ${show(counts(c))}`).join(", ")}).${tolerated.length > 0 ? " No case dropped beyond the tolerance." : ""}`);
    }
  } else if (options.requireGain && !gain) {
    code = 1;
    tail.push(`No case dropped, but the overall pass rate did not rise (${pct(overallBefore)} to ${pct(overallAfter)}); --require-gain. Not accepted.`);
  } else tail.push(tolerated.length > 0 ? "No case dropped beyond the tolerance. Accepted." : "No case dropped. Accepted.");
  if (tolerated.length > 0) tail.push(`${tolerated.length} tolerated drop${tolerated.length === 1 ? "" : "s"} (one run lost at the same repeat, or a case that was at most 1 of 5 before); read them.`);
  const block = toleratedLines.length > 0;
  return {
    code,
    text: [t.text, ...(block ? ["", "Tolerated drops:", ...toleratedLines.map((l) => `  ${l}`)] : []), "", ...tail].join("\n") + "\n",
    markdown: [t.markdown, "", ...(block ? ["**Tolerated drops**", "", ...toleratedLines.map((l) => `- ${l}`), ""] : []), ...tail.map((l) => `- ${l}`)].join("\n") + "\n",
  };
}

function acrossModels(a: EvalReport, b: EvalReport): CompareResult {
  if (a.model === b.model) return refuse(`Both reports name the model ${a.model}; --across-models needs two different models.`);
  const ids = (r: EvalReport) => r.cases.map((c) => c.id).sort().join("\n");
  if (ids(a) !== ids(b)) return refuse("The two reports do not hold the same case ids, so the models were not run on the same cases.");
  const byA = new Map(a.cases.map((c) => [c.id, c]));
  const rows = b.cases.map((c) => [c.id, c.category ?? byA.get(c.id)?.category ?? "", show(counts(byA.get(c.id))), show(counts(c))]);
  const head = ["Case", "Category", a.model, b.model];
  const perCategory = new Map<string, { a: Counts[]; b: Counts[] }>();
  for (const c of b.cases) {
    const k = c.category ?? byA.get(c.id)?.category ?? "";
    const e = perCategory.get(k) ?? { a: [], b: [] };
    e.a.push(counts(byA.get(c.id))!);
    e.b.push(counts(c)!);
    perCategory.set(k, e);
  }
  const order = [...categories, ""];
  const catRows = [...perCategory].sort((x, y) => order.indexOf(x[0] as never) - order.indexOf(y[0] as never)).map(([k, e]) => [k || "(none)", pct(sum(e.a)), pct(sum(e.b))]);
  const overall = ["Overall", pct(sum(a.cases.map((c) => counts(c)!))), pct(sum(b.cases.map((c) => counts(c)!)))];
  const codes = (r: EvalReport) => {
    const m = new Map<string, number>();
    for (const c of r.cases) for (const [code, n] of Object.entries(c.issueCodes ?? {})) m.set(code, (m.get(code) ?? 0) + n);
    return m;
  };
  const ca = codes(a);
  const cb = codes(b);
  const allCodes = [...new Set([...ca.keys(), ...cb.keys()])].sort((x, y) => (cb.get(y) ?? 0) + (ca.get(y) ?? 0) - (cb.get(x) ?? 0) - (ca.get(x) ?? 0) || x.localeCompare(y));
  const t1 = table(head, rows);
  const t2 = table(["Category", a.model, b.model], [...catRows, overall]);
  const t3 = table(["Issue code in failed runs", a.model, b.model], allCodes.map((k) => [k, String(ca.get(k) ?? 0), String(cb.get(k) ?? 0)]));
  const note = "No verdict: there is no before. Read the categories first; a difference under about 8 points at 250 runs per model is inside the noise.";
  return {
    code: 0,
    text: [t1.text, "", t2.text, ...(allCodes.length > 0 ? ["", t3.text] : []), "", note].join("\n") + "\n",
    markdown: [t1.markdown, "", t2.markdown, ...(allCodes.length > 0 ? ["", t3.markdown] : []), "", note].join("\n") + "\n",
  };
}

/** Reads report.json of a directory; throws a message fit to print when it cannot be used. */
export function readReport(dir: string): EvalReport {
  let raw: string;
  try {
    raw = readFileSync(resolve(dir, "report.json"), "utf8");
  } catch {
    throw new Error(`Cannot read ${dir}/report.json.`);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error(`${dir}/report.json is not valid JSON.`);
  }
  const r = parsed as Partial<EvalReport> | null;
  if (typeof r !== "object" || r === null || r.reportVersion !== 1 || !Array.isArray(r.cases) || typeof r.mode !== "string" || r.cases.some((c) => typeof c?.id !== "string")) {
    throw new Error(`${dir}/report.json is not an eval report of version 1.`);
  }
  return r as EvalReport;
}
