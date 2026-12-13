import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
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

type Named = { report: EvalReport; name: string };
type Entry = { c: CaseResult; r: EvalReport };
type Row = { id: string; category: string; b?: Counts; a?: Counts; drop: boolean; tolerated?: { reason: string; after: Counts } };
export type RecordOptions = CompareOptions & { names?: { before?: string[]; after?: string[]; rerun?: string[] } };

/** The names of the reports of one side: the directories if given, else the side (numbered when there are several). */
const nameAll = (side: string, reports: EvalReport[], names: string[] | undefined): Named[] =>
  reports.map((report, i) => ({ report, name: names?.[i] ? `${side} ${names[i]}` : reports.length > 1 ? `${side} #${i + 1}` : side }));

const byModel = (list: Named[]): Map<string, Named[]> => {
  const m = new Map<string, Named[]>();
  for (const n of list) m.set(n.report.model, [...(m.get(n.report.model) ?? []), n]);
  return m;
};

/** The cases of one side and model by id; a duplicate id is a refusal message. */
function union(model: string, side: string, list: Named[]): Map<string, Entry> | string {
  const m = new Map<string, Entry>();
  for (const { report: r } of list)
    for (const c of r.cases) {
      if (m.has(c.id)) return `The ${side} reports of ${model} hold the case ${c.id} twice, so the comparison is ambiguous.`;
      m.set(c.id, { c, r });
    }
  return m;
}

function checkCurrent(model: string, after: Named[], current: NonNullable<CompareOptions["current"]>): string | undefined {
  for (const { report: r, name } of after) {
    const named = r.promptVersions;
    if (!named || named.length === 0) return `The ${name} report (${model}) does not name its prompt versions, so it cannot be tied to this code (--current).`;
    const stale = named.filter((v) => !current.promptVersions.includes(v));
    if (stale.length > 0) return `The ${name} report (${model}) lists ${stale.join(", ")}, which the code does not have (--current).`;
  }
  // the reports of a model together must have used at least one generate prompt the code builds (one run uses several families; a tier group may have none of its own)
  const generate = current.promptVersions.filter((v) => v.startsWith("generate@"));
  const all = after.flatMap((n) => n.report.promptVersions ?? []);
  if (generate.length > 0 && !all.some((v) => generate.includes(v))) return `The after reports of ${model} list ${all.join(", ")} but the code is at ${current.promptVersions.join(", ")} (--current).`;
  const have = new Set(after.flatMap((n) => n.report.cases.map((c) => c.id)));
  const missing = current.caseIds.filter((id) => !have.has(id));
  if (missing.length > 0) return `The after reports of ${model} lack ${missing.length} case id(s) of the checkout, such as ${missing[0]} (--current).`;
  return undefined;
}

/** Compares two reports (the one-report case of compareRecord). Pure: it reads nothing and prints nothing. */
export function compareReports(before: EvalReport, after: EvalReport, options: CompareOptions = {}): CompareResult {
  return compareRecord([before], [after], options.rerun ? [options.rerun] : [], options);
}

type ModelOut = { text: string[]; markdown: string[]; rows: Row[]; added: CaseResult[]; dropped: number; tolerated: number };

/** One model: the cases of its before union against those of its after union (the rules of two reports). A string is a refusal. */
function judgeModel(model: string, beforeBy: Map<string, Entry>, afterBy: Map<string, Entry>, rerunBy: Map<string, Entry>, hasRerun: boolean): ModelOut | string {
  const rows: Row[] = [];
  for (const [id, { c }] of beforeBy) {
    const b = counts(c)!;
    const af = afterBy.get(id);
    const a = counts(af?.c);
    const row: Row = { id, category: af?.c.category ?? c.category ?? "", b, ...(a ? { a } : {}), drop: a === undefined || lower(a, b) };
    const reason = a !== undefined && row.drop ? tolerance(b, a) : undefined;
    if (reason !== undefined && a !== undefined) {
      row.drop = false;
      row.tolerated = { reason, after: a };
    }
    rows.push(row);
  }
  const added = [...afterBy].filter(([id]) => !beforeBy.has(id)).map(([, e]) => e.c);

  // the one re-run: only a case that would block may be in it, and a removed case cannot be saved by it
  const notes = new Map<string, string>();
  let held = 0;
  if (hasRerun) {
    const blockingIds = new Set(rows.filter((r) => r.drop && r.a !== undefined).map((r) => r.id));
    const stray = [...rerunBy.keys()].filter((id) => !blockingIds.has(id));
    if (stray.length > 0) return `The re-run of ${model} holds only the cases that would block; ${stray.join(", ")} did not (or were removed, or were tolerated).`;
    for (const row of rows) {
      const again = counts(rerunBy.get(row.id)?.c);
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
  const dropped = rows.filter((r) => r.drop).length;
  const tolerated = rows.filter((r) => r.tolerated !== undefined);
  const common = rows.filter((r) => r.a !== undefined);
  const body = rows.map((r) => [r.id, r.category, show(r.b), show(r.a), notes.get(r.id) ?? (r.drop ? "DROP" : r.tolerated ? `tolerated (${r.tolerated.reason})` : "")]);
  const t = table(["Case", "Category", "Before", "After", ""], [...body, ["Overall", "", pct(sum(common.map((r) => r.b!))), pct(sum(common.map((r) => r.a!))), ""]]);
  const tail: string[] = [];
  if (added.length > 0) tail.push(`new in after: ${added.length} case${added.length === 1 ? "" : "s"} (not counted as a drop)`);
  if (held > 0) tail.push(`${held} case${held === 1 ? "" : "s"} dropped and held in the one re-run.`);
  if (dropped > 0) tail.push(`${dropped} case${dropped === 1 ? "" : "s"} dropped. Not accepted.`);
  if (tolerated.length > 0) tail.push(`${tolerated.length} tolerated drop${tolerated.length === 1 ? "" : "s"} (one run lost at the same repeat, or a case that was at most 1 of 5 before); read them.`);
  const lines = tolerated.map((r) => `${r.id}: ${show(r.b)} to ${show(r.tolerated!.after)} (${r.tolerated!.reason})`);
  return {
    rows, added, dropped, tolerated: tolerated.length,
    text: [model, t.text, ...(lines.length > 0 ? ["", "Tolerated drops:", ...lines.map((l) => `  ${l}`)] : []), "", ...tail, ""],
    markdown: [`## ${model}`, "", t.markdown, "", ...(lines.length > 0 ? ["**Tolerated drops**", "", ...lines.map((l) => `- ${l}`), ""] : []), ...tail.map((l) => `- ${l}`), ""],
  };
}

/**
 * Compares split reports: the reports of each side are grouped by model, the cases of a model are the union over its reports (by case id), each model is judged on its own
 * (the rules of two reports) and the verdict is combined: 2 if a check refuses, else 1 if any model blocks (or there is no gain over all models together), else 0.
 */
export function compareRecord(before: EvalReport[], after: EvalReport[], rerun: EvalReport[], options: RecordOptions = {}): CompareResult {
  const minRepeat = options.minRepeat ?? 1;
  const b = nameAll("before", before, options.names?.before);
  const a = nameAll("after", after, options.names?.after);
  const rr = nameAll("re-run", rerun, options.names?.rerun);
  if (options.acrossModels) {
    if (b.length !== 1 || a.length !== 1 || rr.length > 0) return refuse("--across-models compares exactly two reports.");
    const x = b[0]!.report;
    for (const n of [b[0]!, a[0]!]) {
      if (n.report.mode !== x.mode || n.report.deterministic !== x.deterministic) return refuse(`The ${n.name} report differs from the before report in mode or deterministic, so they cannot be compared.`);
      const few = checkRuns(n.name, n.report, minRepeat);
      if (few) return refuse(few);
    }
    return acrossModels(x, a[0]!.report);
  }
  for (const n of [...b, ...a, ...rr]) {
    const few = checkRuns(n.name, n.report, minRepeat);
    if (few) return refuse(few);
  }
  const [bm, am, rm] = [byModel(b), byModel(a), byModel(rr)];
  for (const m of am.keys()) if (!bm.has(m)) return refuse(`The model ${m} is in the after reports but in no before report.`);
  for (const m of bm.keys()) if (!am.has(m)) return refuse(`The model ${m} is in the before reports but in no after report.`);
  for (const m of rm.keys()) if (!am.has(m)) return refuse(`The re-run names the model ${m}, which has no after report.`);
  const models = [...bm.keys()].sort();

  const maps = new Map<string, { b: Map<string, Entry>; a: Map<string, Entry>; r: Map<string, Entry> }>();
  for (const m of models) {
    const ub = union(m, "before", bm.get(m)!);
    const ua = union(m, "after", am.get(m)!);
    const ur = union(m, "re-run", rm.get(m) ?? []);
    if (typeof ub === "string") return refuse(ub);
    if (typeof ua === "string") return refuse(ua);
    if (typeof ur === "string") return refuse(ur);
    maps.set(m, { b: ub, a: ua, r: ur });
    // mode and deterministic must match for the cases that are compared with each other
    for (const side of [ua, ur]) {
      for (const [id, e] of side) {
        const o = ub.get(id);
        if (o && (o.r.mode !== e.r.mode || o.r.deterministic !== e.r.deterministic)) return refuse(`The case ${id} of ${m} differs between the before report and the after or re-run report in mode or deterministic, so they cannot be compared.`);
      }
    }
  }
  if (options.current) {
    const cur = options.current;
    for (const m of models) {
      const bad = checkCurrent(m, am.get(m)!, cur);
      if (bad) return refuse(bad);
      for (const { report: r, name } of rm.get(m) ?? []) {
        const stale = (r.promptVersions ?? []).filter((v) => !cur.promptVersions.includes(v));
        if (stale.length > 0) return refuse(`The ${name} report (${m}) lists ${stale.join(", ")}, which the code does not have (--current).`);
      }
    }
  }

  const outs: ModelOut[] = [];
  const addedAll: { model: string; c: CaseResult }[] = [];
  for (const m of models) {
    const x = maps.get(m)!;
    const o = judgeModel(m, x.b, x.a, x.r, rr.length > 0);
    if (typeof o === "string") return refuse(o);
    outs.push(o);
    for (const c of o.added) addedAll.push({ model: m, c });
  }
  const many = outs.length > 1;
  const common = outs.flatMap((o) => o.rows.filter((r) => r.a !== undefined));
  const overallBefore = sum(common.map((r) => r.b!));
  const overallAfter = sum(common.map((r) => r.a!));
  const gain = overallAfter.passed * overallBefore.runs > overallBefore.passed * overallAfter.runs;
  const tolerated = outs.reduce((n, o) => n + o.tolerated, 0);
  const tag = (x: { model: string; c: CaseResult }) => `${many ? `${x.model} ` : ""}${x.c.id} ${show(counts(x.c))}`;
  const tail: string[] = [];
  let code: 0 | 1 = 0;
  if (many) tail.push(`Overall on the common cases of all models: ${pct(overallBefore)} to ${pct(overallAfter)}.`);
  if (outs.some((o) => o.dropped > 0)) code = 1;
  else if (options.requireGain && !gain && addedAll.length > 0) {
    // new behaviour with new cases: no gain on the common cases is needed when every new case passes at least 4 of 5 runs, on each model that ran it
    const weak = addedAll.filter((x) => !newCasePasses(counts(x.c)!));
    if (weak.length > 0) {
      code = 1;
      tail.push(`No case dropped and no gain on the common cases (${pct(overallBefore)} to ${pct(overallAfter)}), and a new case passes fewer than 4 of 5 runs: ${weak.map(tag).join(", ")}. Not accepted.`);
    } else tail.push(`No gain on the common cases (${pct(overallBefore)} to ${pct(overallAfter)}); accepted as a change with new cases: every new case passes at least 4 of 5 runs (${addedAll.map(tag).join(", ")}).${tolerated > 0 ? " No case dropped beyond the tolerance." : ""}`);
  } else if (options.requireGain && !gain) {
    code = 1;
    tail.push(`No case dropped, but the overall pass rate did not rise (${pct(overallBefore)} to ${pct(overallAfter)}); --require-gain. Not accepted.`);
  } else tail.push(tolerated > 0 ? "No case dropped beyond the tolerance. Accepted." : "No case dropped. Accepted.");
  return {
    code,
    text: [...outs.flatMap((o) => o.text), ...tail].join("\n") + "\n",
    markdown: [...outs.flatMap((o) => o.markdown), ...tail.map((l) => `- ${l}`)].join("\n") + "\n",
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

export type RecordFile = { before: string[]; after: string[]; rerun: string[] };
const RECORD_PATH = /^docs\/eval-runs\/[A-Za-z0-9._-]+(\/[A-Za-z0-9._-]+)+$/;

/** Reads `<dir>/record.json` (only before, after, rerun; paths from the repository root); the older layout (before/, after/, rerun/) is one pair. Throws a message fit to print. */
export function readRecord(dir: string): RecordFile {
  const file = resolve(dir, "record.json");
  if (!existsSync(file)) {
    if (existsSync(resolve(dir, "before/report.json")) && existsSync(resolve(dir, "after/report.json"))) {
      return { before: [join(dir, "before")], after: [join(dir, "after")], rerun: existsSync(resolve(dir, "rerun/report.json")) ? [join(dir, "rerun")] : [] };
    }
    throw new Error(`Cannot read ${dir}/record.json, and ${dir} has no before/ and after/ reports.`);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    throw new Error(`${dir}/record.json is not valid JSON.`);
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) throw new Error(`${dir}/record.json must be an object with before, after and optionally rerun.`);
  const rec = parsed as Record<string, unknown>;
  const unknown = Object.keys(rec).filter((k) => !["before", "after", "rerun"].includes(k));
  if (unknown.length > 0) throw new Error(`${dir}/record.json has an unknown key: ${unknown.join(", ")}.`);
  const list = (key: "before" | "after" | "rerun", required: boolean): string[] => {
    const v = rec[key];
    if (v === undefined && !required) return [];
    if (!Array.isArray(v) || (required && v.length === 0) || v.some((x) => typeof x !== "string" || x === "")) throw new Error(`${dir}/record.json: ${key} must be ${required ? "a non-empty " : "an "}array of non-empty strings.`);
    for (const x of v as string[]) if (!RECORD_PATH.test(x) || x.split("/").includes("..")) throw new Error(`${dir}/record.json: ${key} path ${x} must be a directory under docs/eval-runs/ without "..".`);
    return v as string[];
  };
  return { before: list("before", true), after: list("after", true), rerun: list("rerun", false) };
}
