import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { createOllamaProvider, createProviderFromConfig, formatConfigErrors, loadModelConfig, promptVersions, joinPromptVersions, signalPromptVersions, signalJoinPromptVersions, clarifyPromptVersions, clarifyJoinPromptVersions, clarifySignalPromptVersions, clarifySignalJoinPromptVersions, selectionPromptVersions, type ModelProvider } from "@paneloom/model";
import { caseIds, datasets, evalCases, type EvalCase } from "./cases.js";
import { compareRecord, readRecord, readReport, type CompareOptions } from "./compare.js";
import { passRateLine, toJson, toMarkdown } from "./report.js";
import { runEvals, type RunOptions } from "./runner.js";
import { scriptedProviderForCase } from "./scripted.js";
import { runSynonyms, scriptedForSynonymCase, synonymCases, synonymsMarkdown } from "./synonyms.js";

const RUN_USAGE = "usage: paneloom-eval run [--provider scripted|ollama|openai-compatible|anthropic] [--repeat <1-20>] [--out <dir>] [--case <id>]... [--dataset <name>]... [--execute] [--no-category-values] [--no-quality-signals] [--debug-raw]";
const COMPARE_USAGE = [
  "       paneloom-eval compare <before-dir> <after-dir> [--out <dir>] [--min-repeat <n>] [--require-gain] [--current] [--rerun <dir>] [--across-models]",
  "       paneloom-eval compare --record <dir> [--out <dir>] [--min-repeat <n>] [--require-gain] [--current]",
  "       paneloom-eval compare --before <dir>... --after <dir>... [--rerun <dir>...] [--out <dir>] [--min-repeat <n>] [--require-gain] [--current]",
].join("\n");
const SYNONYMS_USAGE = "       paneloom-eval synonyms [--provider scripted|ollama|openai-compatible|anthropic] [--repeat <1-20>] [--out <dir>] [--case <id>]...";
const USAGE = `${RUN_USAGE}\n${COMPARE_USAGE}\n${SYNONYMS_USAGE}`;
/** The file of `--debug-raw` in the `--out` directory; it is in .gitignore and is never part of a record. */
export const DEBUG_RAW_FILE = "debug-raw.jsonl";
export type CliIo = { out(text: string): void; err(text: string): void };

/** `compare`: exit 0 no case dropped, 1 a drop (or no gain with --require-gain, unless the new cases all pass at least 4 of 5), 2 usage, an unreadable or incomparable report. */
function compareCommand(argv: string[], io: CliIo, usage: (message: string) => number): number {
  const dirs: string[] = [];
  const lists: Record<"--before" | "--after" | "--rerun", string[]> = { "--before": [], "--after": [], "--rerun": [] };
  const options: CompareOptions = {};
  let out: string | undefined;
  let record: string | undefined;
  for (let i = 1; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === "--out" || a === "--min-repeat" || a === "--record" || Object.hasOwn(lists, a)) {
      if (argv[i + 1] === undefined) return usage(`${a} needs a value`);
      const v = argv[++i]!;
      if (a === "--out") out = v;
      else if (a === "--record") {
        if (record !== undefined) return usage("--record is given once");
        record = v;
      } else if (a === "--min-repeat") {
        if (!/^[0-9]{1,3}$/.test(v) || Number(v) < 1) return usage("--min-repeat must be an integer from 1 to 999");
        options.minRepeat = Number(v);
      } else lists[a as keyof typeof lists].push(v);
    } else if (a === "--require-gain") options.requireGain = true;
    else if (a === "--across-models") options.acrossModels = true;
    else if (a === "--current") options.current = { promptVersions: [], caseIds: [] };
    else if (a.startsWith("--")) return usage(`unknown option ${a}`);
    else dirs.push(a);
  }
  const byHand = lists["--before"].length > 0 || lists["--after"].length > 0;
  if (dirs.length > 0 && (record !== undefined || byHand)) return usage("compare takes two directories, or --record, or --before and --after: not a mix");
  if (record !== undefined && (byHand || lists["--rerun"].length > 0)) return usage("--record cannot be combined with --before, --after or --rerun (the record names them)");
  if (dirs.length === 2) {
    lists["--before"].push(dirs[0]!);
    lists["--after"].push(dirs[1]!);
  } else if (record === undefined && !(lists["--before"].length > 0 && lists["--after"].length > 0)) {
    return usage(dirs.length > 0 ? "compare needs a before directory and an after directory" : "compare needs two directories, --record <dir>, or --before and --after");
  } else if (dirs.length > 0) return usage("compare needs a before directory and an after directory");
  if (options.acrossModels && (options.requireGain || options.current || record !== undefined || byHand || lists["--rerun"].length > 0)) return usage("--across-models takes two directories and cannot be combined with --require-gain, --rerun, --current, --record, --before or --after");
  if (options.current) {
    // every id the code can build: the eight version tables of the six kinds and the selection prompt
    const tables = [promptVersions, joinPromptVersions, signalPromptVersions, signalJoinPromptVersions, clarifyPromptVersions, clarifyJoinPromptVersions, clarifySignalPromptVersions, clarifySignalJoinPromptVersions, selectionPromptVersions];
    const ids = [...new Set(tables.flatMap((t) => (Object.entries(t) as [string, number][]).map(([k, v]) => `${k}@${v}`)))];
    // the cases a billed report can hold: an offlineOnly case is never required
    options.current = { promptVersions: ids, caseIds: evalCases.filter((c) => !c.offlineOnly).map((c) => c.id) };
  }
  try {
    const dirsOf = record !== undefined ? readRecord(record) : { before: lists["--before"], after: lists["--after"], rerun: lists["--rerun"] };
    const result = compareRecord(dirsOf.before.map(readReport), dirsOf.after.map(readReport), dirsOf.rerun.map(readReport), { ...options, names: dirsOf });
    (result.code === 2 ? io.err : io.out)(result.text);
    if (out !== undefined) {
      mkdirSync(resolve(out), { recursive: true });
      writeFileSync(resolve(out, "compare.md"), result.markdown);
    }
    return result.code;
  } catch (err) {
    io.err(`${err instanceof Error ? err.message : "The reports could not be read."}\n`);
    return 2;
  }
}

/**
 * `synonyms` (`eval-harness`, "Cases for spelling synonyms"): the synonym suite, which tests the request of `value-synonyms` alone, with a report of its own (`kind: "synonyms"`) that never joins the
 * dashboard suite's summary or gate. Exit 0 all runs passed, 1 a run failed, 2 usage or configuration. A billed provider is the app's configuration (ANTHROPIC_* or OPENAI_COMPAT_* variables).
 */
async function synonymsCommand(argv: string[], env: Record<string, string | undefined>, io: CliIo, usage: (message: string) => number): Promise<number> {
  let provider = "scripted";
  let out = "eval-report";
  let repeat = 1;
  const selected: string[] = [];
  for (let i = 1; i < argv.length; i++) {
    const a = argv[i]!;
    if ((a === "--provider" || a === "--out" || a === "--case" || a === "--repeat") && argv[i + 1] === undefined) return usage(`${a} needs a value`);
    if (a === "--provider") provider = argv[++i]!;
    else if (a === "--out") out = argv[++i]!;
    else if (a === "--case") selected.push(argv[++i]!);
    else if (a === "--repeat") {
      const v = argv[++i]!;
      if (!/^[0-9]{1,2}$/.test(v) || Number(v) < 1 || Number(v) > 20) return usage("--repeat must be an integer from 1 to 20");
      repeat = Number(v);
    } else return usage(`unknown option ${a}`);
  }
  if (provider !== "scripted" && provider !== "ollama" && provider !== "openai-compatible" && provider !== "anthropic") return usage(`unknown provider ${provider}`);
  for (const id of selected) if (!synonymCases.some((c) => c.id === id)) return usage(`unknown case ${id}`);
  let make: ModelProvider | ((c: (typeof synonymCases)[number]) => ModelProvider);
  let allowRemote = false;
  if (provider === "openai-compatible" || provider === "anthropic") {
    const config = loadModelConfig({ ...env, MODEL_PROVIDER: provider });
    if (!config.ok) {
      io.err(`${formatConfigErrors(config.errors)}\n`);
      return 2;
    }
    make = createProviderFromConfig(config.config);
    allowRemote = config.config.allowRemote;
  } else if (provider === "ollama") {
    const config = loadModelConfig(env);
    if (!config.ok) {
      io.err(`${formatConfigErrors(config.errors)}\n`);
      return 2;
    }
    make = createOllamaProvider(config.config.ollama);
  } else make = scriptedForSynonymCase;
  const report = await runSynonyms({ cases: selected.length === 0 ? synonymCases : synonymCases.filter((c) => selected.includes(c.id)), provider: make, repeat, allowRemote });
  mkdirSync(resolve(out), { recursive: true });
  writeFileSync(resolve(out, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  writeFileSync(resolve(out, "report.md"), synonymsMarkdown(report));
  const s = report.summary;
  io.out(`${report.cases.map((c) => `${c.id}: ${c.passedRuns}/${c.runs}`).join("\n")}\nModel ${report.model}: pass rate ${(s.passRate * 100).toFixed(1)}% (${s.passedRuns}/${s.runs} runs)\n`);
  return s.passedRuns === s.runs ? 0 : 1;
}

/** The command line of paneloom-eval. Returns the exit code: 0 all passed, 1 a case failed, 2 usage or configuration error. */
export async function runCli(argv: string[], env: Record<string, string | undefined>, io: CliIo): Promise<number> {
  const usage = (message: string): number => {
    io.err(`${message}\n${USAGE}\n`);
    return 2;
  };
  if (argv[0] === "compare") return compareCommand(argv, io, usage);
  if (argv[0] === "synonyms") return synonymsCommand(argv, env, io, usage);
  if (argv[0] !== "run") return usage(`unknown command ${argv[0] ?? ""}`.trim());
  let provider = "scripted";
  let out = "eval-report";
  let execute = false;
  let repeat = 1;
  let categoryValues: boolean | undefined;
  let qualitySignals: boolean | undefined;
  let debugRaw = false;
  const selected: string[] = [];
  const chosenDatasets: string[] = [];
  for (let i = 1; i < argv.length; i++) {
    const a = argv[i]!;
    const needsValue = a === "--provider" || a === "--out" || a === "--case" || a === "--dataset" || a === "--repeat";
    if (needsValue && argv[i + 1] === undefined) return usage(`${a} needs a value`);
    if (a === "--provider") provider = argv[++i]!;
    else if (a === "--out") out = argv[++i]!;
    else if (a === "--case") selected.push(argv[++i]!);
    else if (a === "--dataset") chosenDatasets.push(argv[++i]!);
    else if (a === "--repeat") {
      const v = argv[++i]!;
      if (!/^[0-9]{1,2}$/.test(v) || Number(v) < 1 || Number(v) > 20) return usage("--repeat must be an integer from 1 to 20");
      repeat = Number(v);
    }
    else if (a === "--execute") execute = true;
    else if (a === "--no-category-values") categoryValues = false;
    else if (a === "--no-quality-signals") qualitySignals = false;
    else if (a === "--debug-raw") debugRaw = true;
    else return usage(`unknown option ${a}`);
  }
  if (provider !== "scripted" && provider !== "ollama" && provider !== "openai-compatible" && provider !== "anthropic") return usage(`unknown provider ${provider}`);
  for (const id of selected) if (!(caseIds as readonly string[]).includes(id)) return usage(`unknown case ${id}`);
  for (const d of chosenDatasets) if (!(datasets as readonly string[]).includes(d)) return usage(`unknown dataset ${d}`);
  const databaseUrl = env["PANELOOM_EVAL_DATABASE_URL"];
  if (execute && !databaseUrl) return usage("--execute needs the variable PANELOOM_EVAL_DATABASE_URL");

  let make: ModelProvider | ((c: EvalCase) => ModelProvider);
  const generate: Record<string, unknown> = {};
  if (provider === "openai-compatible" || provider === "anthropic") {
    // the OPENAI_COMPAT_* or ANTHROPIC_* variables are the configuration; MODEL_PROVIDER is not needed. A hosted model is remote, so
    // MODEL_ALLOW_REMOTE=true is still required, and GENERATE_ATTEMPTS applies as it does in the app.
    const config = loadModelConfig({ ...env, MODEL_PROVIDER: provider });
    if (!config.ok) {
      io.err(`${formatConfigErrors(config.errors)}\n`);
      return 2;
    }
    make = createProviderFromConfig(config.config);
    generate["allowRemote"] = config.config.allowRemote;
    generate["attempts"] = config.config.generateAttempts;
  } else if (provider === "ollama") {
    const config = loadModelConfig(env);
    if (!config.ok) {
      io.err(`${formatConfigErrors(config.errors)}\n`);
      return 2;
    }
    make = createOllamaProvider(config.config.ollama);
  } else make = scriptedProviderForCase;

  // a case runs when it matches --case or --dataset; with neither, every case runs
  const cases = selected.length === 0 && chosenDatasets.length === 0 ? evalCases : evalCases.filter((c) => selected.includes(c.id) || chosenDatasets.includes(c.dataset));
  // --debug-raw: the answer text of every failed (or repaired) run goes to one file beside the report, never into the report
  let onRaw: RunOptions["onRaw"];
  if (debugRaw) {
    const file = resolve(out, DEBUG_RAW_FILE);
    mkdirSync(resolve(out), { recursive: true });
    writeFileSync(file, "");
    onRaw = (record) => appendFileSync(file, `${JSON.stringify(record)}\n`);
  }
  const report = await runEvals({ cases, provider: make, repeat, generate, ...(onRaw ? { onRaw } : {}), ...(categoryValues === false ? { categoryValues } : {}), ...(qualitySignals === false ? { qualitySignals } : {}), mode: execute ? "execute" : "static", ...(execute ? { databaseUrl: databaseUrl as string } : {}) });
  mkdirSync(resolve(out), { recursive: true });
  writeFileSync(resolve(out, "report.json"), toJson(report));
  writeFileSync(resolve(out, "report.md"), toMarkdown(report));
  const s = report.summary;
  io.out(`${passRateLine(s)}\n`);
  return report.summary.failed + report.summary.errored > 0 ? 1 : 0;
}
