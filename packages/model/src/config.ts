import { readFileSync } from "node:fs";
import { API_KEY, MODEL_NAME, normalizeHost } from "./validate.js";

export type ConfigIssue = { variable: string; message: string };
export type OllamaConfig = { host: string; model: string; timeoutMs: number; numCtx: number; apiKey?: string };
export type ModelConfig = { provider: "ollama"; allowRemote: boolean; ollama: OllamaConfig };

export function formatConfigErrors(errors: ConfigIssue[]): string {
  return ["paneloom: invalid configuration", ...errors.map((e) => `  ${e.variable}: ${e.message}`)].join("\n");
}

/** Reads the model variables from an environment object. Pure, apart from reading a secret file. */
export function loadModelConfig(
  env: Record<string, string | undefined> = process.env,
  options: { readFile?: (path: string) => string } = {},
): { ok: true; config: ModelConfig } | { ok: false; errors: ConfigIssue[] } {
  const readFile = options.readFile ?? ((p: string) => readFileSync(p, "utf8"));
  const errors: ConfigIssue[] = [];
  const get = (name: string): string | undefined => {
    const v = env[name];
    return v === undefined || v === "" ? undefined : v;
  };
  const bad = (variable: string, message: string) => errors.push({ variable, message });
  const digits = (name: string, lo: number, hi: number, fallback: number): number => {
    const v = get(name);
    if (v === undefined) return fallback;
    if (!/^[0-9]+$/.test(v) || Number(v) < lo || Number(v) > hi) {
      bad(name, `must be an integer from ${lo} to ${hi}`);
      return fallback;
    }
    return Number(v);
  };

  const provider = get("MODEL_PROVIDER");
  if (provider !== undefined && provider !== "ollama") bad("MODEL_PROVIDER", "must be ollama");
  const remote = get("MODEL_ALLOW_REMOTE");
  if (remote !== undefined && remote !== "true" && remote !== "false") bad("MODEL_ALLOW_REMOTE", "must be true or false");

  let host = "http://127.0.0.1:11434";
  const rawHost = get("OLLAMA_HOST");
  if (rawHost !== undefined) {
    const n = normalizeHost(rawHost);
    if (n === undefined) bad("OLLAMA_HOST", "must be an http or https URL without credentials, query or fragment");
    else host = n;
  }
  let model = "llama3.1:8b";
  const rawModel = get("OLLAMA_MODEL");
  if (rawModel !== undefined) {
    if (!MODEL_NAME.test(rawModel)) bad("OLLAMA_MODEL", "must be 1 to 200 characters without whitespace or control characters");
    else model = rawModel;
  }
  const timeoutS = digits("OLLAMA_TIMEOUT", 1, 1800, 120);
  const numCtx = digits("OLLAMA_NUM_CTX", 1024, 131072, 8192);

  let apiKey: string | undefined;
  const inline = get("OLLAMA_API_KEY");
  const file = get("OLLAMA_API_KEY_FILE");
  if (inline !== undefined && file !== undefined) bad("OLLAMA_API_KEY", "set either OLLAMA_API_KEY or OLLAMA_API_KEY_FILE, not both");
  else if (file !== undefined) {
    let text: string | undefined;
    try {
      text = readFile(file).trim();
    } catch {
      bad("OLLAMA_API_KEY", `the file ${file} cannot be read`);
    }
    if (text !== undefined) {
      if (text === "") bad("OLLAMA_API_KEY", `the file ${file} is empty`);
      else if (!API_KEY.test(text)) bad("OLLAMA_API_KEY", `the contents of ${file} are not a valid key`);
      else apiKey = text;
    }
  } else if (inline !== undefined) {
    if (!API_KEY.test(inline)) bad("OLLAMA_API_KEY", "must be 1 to 4096 characters without whitespace");
    else apiKey = inline;
  }

  if (errors.length > 0) return { ok: false, errors };
  const ollama: OllamaConfig = { host, model, timeoutMs: timeoutS * 1000, numCtx };
  if (apiKey !== undefined) ollama.apiKey = apiKey;
  return { ok: true, config: { provider: "ollama", allowRemote: remote === "true", ollama } };
}
