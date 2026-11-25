import { readFileSync } from "node:fs";
import { classify, isPlainHttpToRemote } from "./ollama.js";
import { API_KEY, MODEL_NAME, normalizeHost } from "./validate.js";

export type ConfigIssue = { variable: string; message: string };
export type OllamaConfig = { host: string; model: string; timeoutMs: number; numCtx: number; apiKey?: string };
export type OpenAiCompatConfig = { baseUrl: string; model: string; timeoutMs: number; minIntervalMs: number; apiKey?: string; maxTokens?: number };
export type AnthropicConfig = { model: string; apiKey: string; effort: "low" | "medium" | "high"; maxTokens: number; timeoutMs: number; minIntervalMs: number };
export type ModelConfig = {
  provider: "ollama" | "openai-compatible" | "anthropic";
  allowRemote: boolean;
  /** Attempts per generation (1 to 5): a whole generation is tried again while a widget does not validate. */
  generateAttempts: number;
  /** Always present: the defaults when another provider is chosen. */
  ollama: OllamaConfig;
  /** Present when `provider` is `openai-compatible`. */
  openaiCompat?: OpenAiCompatConfig;
  /** Present when `provider` is `anthropic`. */
  anthropic?: AnthropicConfig;
};

/** The model name of the chosen provider, for display. */
export function modelNameOf(config: ModelConfig): string {
  if (config.provider === "anthropic" && config.anthropic) return config.anthropic.model;
  return config.provider === "openai-compatible" && config.openaiCompat ? config.openaiCompat.model : config.ollama.model;
}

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

  const rawProvider = get("MODEL_PROVIDER");
  if (rawProvider !== undefined && rawProvider !== "ollama" && rawProvider !== "openai-compatible" && rawProvider !== "anthropic") bad("MODEL_PROVIDER", "must be ollama, openai-compatible or anthropic");
  const provider: ModelConfig["provider"] = rawProvider === "openai-compatible" ? "openai-compatible" : rawProvider === "anthropic" ? "anthropic" : "ollama";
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
  const numCtx = digits("OLLAMA_NUM_CTX", 1024, 131072, 16384);

  /** A key from NAME or NAME_FILE (not both), checked like the Ollama key; never printed. */
  const readKey = (name: string): string | undefined => {
    const inline = get(name);
    const file = get(`${name}_FILE`);
    if (inline !== undefined && file !== undefined) {
      bad(name, `set either ${name} or ${name}_FILE, not both`);
      return undefined;
    }
    if (file !== undefined) {
      let text: string | undefined;
      try {
        text = readFile(file).trim();
      } catch {
        bad(name, `the file ${file} cannot be read`);
      }
      if (text === undefined) return undefined;
      if (text === "") bad(name, `the file ${file} is empty`);
      else if (!API_KEY.test(text)) bad(name, `the contents of ${file} are not a valid key`);
      else return text;
      return undefined;
    }
    if (inline !== undefined) {
      if (!API_KEY.test(inline)) bad(name, "must be 1 to 4096 characters without whitespace");
      else return inline;
    }
    return undefined;
  };
  const apiKey = readKey("OLLAMA_API_KEY");
  if (apiKey !== undefined && isPlainHttpToRemote(host)) bad("OLLAMA_HOST", "must use https when an API key is set, unless the host is local");

  const COMPAT = ["OPENAI_COMPAT_BASE_URL", "OPENAI_COMPAT_MODEL", "OPENAI_COMPAT_API_KEY", "OPENAI_COMPAT_API_KEY_FILE", "OPENAI_COMPAT_TIMEOUT", "OPENAI_COMPAT_MIN_INTERVAL_MS", "OPENAI_COMPAT_MAX_TOKENS"];
  let compat: OpenAiCompatConfig | undefined;
  if (provider !== "openai-compatible") {
    for (const name of COMPAT) if (get(name) !== undefined) bad(name, "only valid with MODEL_PROVIDER=openai-compatible");
  } else {
    const rawBase = get("OPENAI_COMPAT_BASE_URL");
    const rawCompatModel = get("OPENAI_COMPAT_MODEL");
    let baseUrl: string | undefined;
    if (rawBase === undefined) bad("OPENAI_COMPAT_BASE_URL", "is required with MODEL_PROVIDER=openai-compatible");
    else {
      baseUrl = normalizeHost(rawBase);
      if (baseUrl === undefined) bad("OPENAI_COMPAT_BASE_URL", "must be an http or https URL without credentials, query or fragment");
    }
    if (rawCompatModel === undefined) bad("OPENAI_COMPAT_MODEL", "is required with MODEL_PROVIDER=openai-compatible");
    else if (!MODEL_NAME.test(rawCompatModel)) bad("OPENAI_COMPAT_MODEL", "must be 1 to 200 characters without whitespace or control characters");
    const compatTimeout = digits("OPENAI_COMPAT_TIMEOUT", 1, 1800, 120);
    const interval = digits("OPENAI_COMPAT_MIN_INTERVAL_MS", 0, 600000, 0);
    const compatMax = get("OPENAI_COMPAT_MAX_TOKENS") === undefined ? undefined : digits("OPENAI_COMPAT_MAX_TOKENS", 256, 131072, 3072);
    const key = readKey("OPENAI_COMPAT_API_KEY");
    if (baseUrl !== undefined) {
      const remote = classify(baseUrl).location === "remote";
      if (remote && new URL(baseUrl).protocol === "http:") bad("OPENAI_COMPAT_BASE_URL", "must use https unless the host is local");
      if (remote && key === undefined && get("OPENAI_COMPAT_API_KEY") === undefined && get("OPENAI_COMPAT_API_KEY_FILE") === undefined) {
        bad("OPENAI_COMPAT_API_KEY", "is required for a host that is not local");
      }
    }
    if (baseUrl !== undefined && rawCompatModel !== undefined && MODEL_NAME.test(rawCompatModel)) {
      compat = { baseUrl, model: rawCompatModel, timeoutMs: compatTimeout * 1000, minIntervalMs: interval };
      if (key !== undefined) compat.apiKey = key;
      if (compatMax !== undefined) compat.maxTokens = compatMax;
    }
  }

  const ANTHROPIC = ["ANTHROPIC_MODEL", "ANTHROPIC_API_KEY", "ANTHROPIC_API_KEY_FILE", "ANTHROPIC_EFFORT", "ANTHROPIC_MAX_TOKENS", "ANTHROPIC_TIMEOUT", "ANTHROPIC_MIN_INTERVAL_MS"];
  let anthropic: AnthropicConfig | undefined;
  if (provider !== "anthropic") {
    for (const name of ANTHROPIC) if (get(name) !== undefined) bad(name, "only valid with MODEL_PROVIDER=anthropic");
  } else {
    const rawModel = get("ANTHROPIC_MODEL");
    if (rawModel === undefined) bad("ANTHROPIC_MODEL", "is required with MODEL_PROVIDER=anthropic");
    else if (!MODEL_NAME.test(rawModel)) bad("ANTHROPIC_MODEL", "must be 1 to 200 characters without whitespace or control characters");
    const rawEffort = get("ANTHROPIC_EFFORT") ?? "low";
    if (rawEffort !== "low" && rawEffort !== "medium" && rawEffort !== "high") bad("ANTHROPIC_EFFORT", "must be low, medium or high");
    const maxTokens = digits("ANTHROPIC_MAX_TOKENS", 1024, 128000, 16000);
    const timeout = digits("ANTHROPIC_TIMEOUT", 1, 1800, 120);
    const minInterval = digits("ANTHROPIC_MIN_INTERVAL_MS", 0, 600000, 0);
    const key = readKey("ANTHROPIC_API_KEY");
    if (key === undefined && get("ANTHROPIC_API_KEY") === undefined && get("ANTHROPIC_API_KEY_FILE") === undefined) bad("ANTHROPIC_API_KEY", "is required with MODEL_PROVIDER=anthropic (or ANTHROPIC_API_KEY_FILE)");
    if (rawModel !== undefined && MODEL_NAME.test(rawModel) && key !== undefined && (rawEffort === "low" || rawEffort === "medium" || rawEffort === "high")) {
      anthropic = { model: rawModel, apiKey: key, effort: rawEffort, maxTokens, timeoutMs: timeout * 1000, minIntervalMs: minInterval };
    }
  }

  if (errors.length > 0) return { ok: false, errors };
  const ollama: OllamaConfig = { host, model, timeoutMs: timeoutS * 1000, numCtx };
  if (apiKey !== undefined) ollama.apiKey = apiKey;
  const generateAttempts = digits("GENERATE_ATTEMPTS", 1, 5, 2);
  if (errors.length > 0) return { ok: false, errors };
  const config: ModelConfig = { provider, allowRemote: remote === "true", generateAttempts, ollama };
  if (compat !== undefined) config.openaiCompat = compat;
  if (anthropic !== undefined) config.anthropic = anthropic;
  return { ok: true, config };
}
