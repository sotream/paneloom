import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { createOllamaProvider, formatConfigErrors, loadModelConfig, type ModelProvider } from "@paneloom/model";
import { caseIds, evalCases, type EvalCase } from "./cases.js";
import { percent, toJson, toMarkdown } from "./report.js";
import { runEvals } from "./runner.js";
import { scriptedProviderForCase } from "./scripted.js";

const USAGE = "usage: paneloom-eval run [--provider scripted|ollama] [--out <dir>] [--case <id>]... [--execute]";
export type CliIo = { out(text: string): void; err(text: string): void };

/** The command line of paneloom-eval. Returns the exit code: 0 all passed, 1 a case failed, 2 usage or configuration error. */
export async function runCli(argv: string[], env: Record<string, string | undefined>, io: CliIo): Promise<number> {
  const usage = (message: string): number => {
    io.err(`${message}\n${USAGE}\n`);
    return 2;
  };
  if (argv[0] !== "run") return usage(`unknown command ${argv[0] ?? ""}`.trim());
  let provider = "scripted";
  let out = "eval-report";
  let execute = false;
  const selected: string[] = [];
  for (let i = 1; i < argv.length; i++) {
    const a = argv[i]!;
    const needsValue = a === "--provider" || a === "--out" || a === "--case";
    if (needsValue && argv[i + 1] === undefined) return usage(`${a} needs a value`);
    if (a === "--provider") provider = argv[++i]!;
    else if (a === "--out") out = argv[++i]!;
    else if (a === "--case") selected.push(argv[++i]!);
    else if (a === "--execute") execute = true;
    else return usage(`unknown option ${a}`);
  }
  if (provider !== "scripted" && provider !== "ollama") return usage(`unknown provider ${provider}`);
  for (const id of selected) if (!(caseIds as readonly string[]).includes(id)) return usage(`unknown case ${id}`);
  const databaseUrl = env["PANELOOM_EVAL_DATABASE_URL"];
  if (execute && !databaseUrl) return usage("--execute needs the variable PANELOOM_EVAL_DATABASE_URL");

  let make: ModelProvider | ((c: EvalCase) => ModelProvider);
  if (provider === "ollama") {
    const config = loadModelConfig(env);
    if (!config.ok) {
      io.err(`${formatConfigErrors(config.errors)}\n`);
      return 2;
    }
    make = createOllamaProvider(config.config.ollama);
  } else make = scriptedProviderForCase;

  const cases = selected.length === 0 ? evalCases : evalCases.filter((c) => selected.includes(c.id));
  const report = await runEvals({ cases, provider: make, mode: execute ? "execute" : "static", ...(execute ? { databaseUrl: databaseUrl as string } : {}) });
  mkdirSync(resolve(out), { recursive: true });
  writeFileSync(resolve(out, "report.json"), toJson(report));
  writeFileSync(resolve(out, "report.md"), toMarkdown(report));
  io.out(`Pass rate: ${percent(report.summary.passRate)}% (${report.summary.passed}/${report.summary.total})\n`);
  return report.summary.failed + report.summary.errored > 0 ? 1 : 0;
}
