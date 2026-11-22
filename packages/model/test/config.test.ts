import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createOllamaProvider, formatConfigErrors, loadModelConfig } from "../src/index.js";

const load = (env: Record<string, string>, readFile?: (p: string) => string) => loadModelConfig(env, readFile ? { readFile } : {});
const errs = (env: Record<string, string>) => {
  const r = load(env);
  return r.ok ? [] : r.errors;
};

describe("loadModelConfig", () => {
  it("defaults", () => {
    expect(load({})).toEqual({ ok: true, config: { provider: "ollama", allowRemote: false, generateAttempts: 2, ollama: { host: "http://127.0.0.1:11434", model: "llama3.1:8b", timeoutMs: 120000, numCtx: 16384 } } });
  });
  it("values", () => {
    const r = load({ OLLAMA_HOST: "https://ollama.example.com/base/", OLLAMA_MODEL: "qwen2.5:7b", OLLAMA_TIMEOUT: "30", OLLAMA_NUM_CTX: "4096", MODEL_ALLOW_REMOTE: "true", OLLAMA_API_KEY: "k-canary" });
    expect(r).toEqual({ ok: true, config: { provider: "ollama", allowRemote: true, generateAttempts: 2, ollama: { host: "https://ollama.example.com/base", model: "qwen2.5:7b", timeoutMs: 30000, numCtx: 4096, apiKey: "k-canary" } } });
  });
  it("empty means unset", () => {
    expect(load({ OLLAMA_HOST: "", OLLAMA_MODEL: "", OLLAMA_API_KEY: "" })).toEqual(load({}));
  });
  it.each([
    [{ MODEL_PROVIDER: "openai" }, "MODEL_PROVIDER"], [{ MODEL_ALLOW_REMOTE: "yes" }, "MODEL_ALLOW_REMOTE"],
    [{ OLLAMA_HOST: "ftp://h" }, "OLLAMA_HOST"], [{ OLLAMA_HOST: "not a url" }, "OLLAMA_HOST"], [{ OLLAMA_HOST: "http://u:p@h:1" }, "OLLAMA_HOST"],
    [{ OLLAMA_HOST: "http://h/?x=1" }, "OLLAMA_HOST"], [{ OLLAMA_HOST: "http://h/#f" }, "OLLAMA_HOST"], [{ OLLAMA_MODEL: "a b" }, "OLLAMA_MODEL"],
    [{ OLLAMA_TIMEOUT: "0" }, "OLLAMA_TIMEOUT"], [{ OLLAMA_TIMEOUT: "1801" }, "OLLAMA_TIMEOUT"], [{ OLLAMA_TIMEOUT: "abc" }, "OLLAMA_TIMEOUT"], [{ OLLAMA_TIMEOUT: "1.5" }, "OLLAMA_TIMEOUT"],
    [{ MODEL_ALLOW_REMOTE: "TRUE" }, "MODEL_ALLOW_REMOTE"], [{ OLLAMA_MODEL: "a\u0001b" }, "OLLAMA_MODEL"], [{ OLLAMA_MODEL: "m".repeat(201) }, "OLLAMA_MODEL"],
    [{ OLLAMA_TIMEOUT: "-5" }, "OLLAMA_TIMEOUT"], [{ OLLAMA_TIMEOUT: "1e2" }, "OLLAMA_TIMEOUT"], [{ OLLAMA_NUM_CTX: "4096.0" }, "OLLAMA_NUM_CTX"],
    [{ OLLAMA_API_KEY: "k".repeat(4097) }, "OLLAMA_API_KEY"],
    [{ OLLAMA_NUM_CTX: "1023" }, "OLLAMA_NUM_CTX"], [{ OLLAMA_NUM_CTX: "131073" }, "OLLAMA_NUM_CTX"], [{ OLLAMA_API_KEY: "has space" }, "OLLAMA_API_KEY"],
  ])("invalid %j", (env, variable) => {
    expect(errs(env).map((e) => e.variable)).toEqual([variable]);
  });
  it("boundaries", () => {
    const envs: Record<string, string>[] = [
      { OLLAMA_TIMEOUT: "1" }, { OLLAMA_TIMEOUT: "1800" }, { OLLAMA_NUM_CTX: "1024" }, { OLLAMA_NUM_CTX: "131072" },
      { OLLAMA_MODEL: "m".repeat(200) }, { OLLAMA_API_KEY: "k".repeat(4096) },
    ];
    for (const env of envs) expect(load(env).ok).toBe(true);
    expect(load({ OLLAMA_TIMEOUT: "1" })).toMatchObject({ config: { ollama: { timeoutMs: 1000 } } });
    expect(load({ OLLAMA_TIMEOUT: "1800" })).toMatchObject({ config: { ollama: { timeoutMs: 1800000 } } });
  });
  it("accepts explicit defaults and removes one trailing slash", () => {
    const r = load({ MODEL_PROVIDER: "ollama", MODEL_ALLOW_REMOTE: "false", OLLAMA_HOST: "http://h:1/" });
    expect(r).toMatchObject({ ok: true, config: { allowRemote: false, ollama: { host: "http://h:1" } } });
  });
  it("refuses a plain-http remote Ollama host when a key is set (audit L8)", () => {
    const remote = { OLLAMA_HOST: "http://ollama.example.com:11434", MODEL_ALLOW_REMOTE: "true" };
    expect(errs({ ...remote, OLLAMA_API_KEY: "k-canary" })).toEqual([{ variable: "OLLAMA_HOST", message: "must use https when an API key is set, unless the host is local" }]);
    const file = load({ ...remote, OLLAMA_API_KEY_FILE: "/run/secrets/k" }, () => "k-file");
    expect(file.ok ? [] : file.errors.map((e) => e.variable)).toEqual(["OLLAMA_HOST"]);
    expect(load({ ...remote, OLLAMA_API_KEY: "k-canary" }).ok).toBe(false);
    // no key, https, and local http all stay allowed
    for (const env of [remote, { ...remote, OLLAMA_HOST: "https://ollama.example.com", OLLAMA_API_KEY: "k" }, { OLLAMA_HOST: "http://localhost:11434", OLLAMA_API_KEY: "k" }, { OLLAMA_HOST: "http://127.0.0.1:11434", OLLAMA_API_KEY: "k" }, { OLLAMA_HOST: "http://[::1]:11434", OLLAMA_API_KEY: "k" }])
      expect(load(env).ok, JSON.stringify(env)).toBe(true);
    expect(JSON.stringify(errs({ ...remote, OLLAMA_API_KEY: "k-canary" }))).not.toContain("k-canary");
  });
  it("ignores unknown variables", () => {
    expect(load({ FOO: "bar", OLLAMA_SOMETHING: "x", PATH: "/bin" }).ok).toBe(true);
  });
  it("is pure: a frozen env is not changed", () => {
    const env = Object.freeze({ OLLAMA_MODEL: "m:1", OLLAMA_TIMEOUT: "5" });
    expect(load(env).ok).toBe(true);
    expect({ ...env }).toEqual({ OLLAMA_MODEL: "m:1", OLLAMA_TIMEOUT: "5" });
  });
  it("reads process.env when no env is given", () => {
    const old = process.env["OLLAMA_MODEL"];
    process.env["OLLAMA_MODEL"] = "probe-model:1";
    try {
      expect(loadModelConfig()).toMatchObject({ ok: true, config: { ollama: { model: "probe-model:1" } } });
    } finally {
      if (old === undefined) delete process.env["OLLAMA_MODEL"];
      else process.env["OLLAMA_MODEL"] = old;
    }
  });
  it("reads a secret from a real file with the default readFile", () => {
    const dir = mkdtempSync(join(tmpdir(), "model-secret-"));
    const f = join(dir, "key");
    writeFileSync(f, "  k-real-file\n");
    expect(loadModelConfig({ OLLAMA_API_KEY_FILE: f })).toMatchObject({ ok: true, config: { ollama: { apiKey: "k-real-file" } } });
    const missing = loadModelConfig({ OLLAMA_API_KEY_FILE: join(dir, "nope") });
    expect(missing.ok === false && missing.errors.some((e) => e.variable === "OLLAMA_API_KEY" && e.message.includes(join(dir, "nope")))).toBe(true);
    const asDir = loadModelConfig({ OLLAMA_API_KEY_FILE: dir });
    expect(asDir.ok === false && asDir.errors.some((e) => e.variable === "OLLAMA_API_KEY")).toBe(true);
  });
  it("all problems at once", () => {
    const e = errs({ MODEL_PROVIDER: "x", OLLAMA_TIMEOUT: "0", OLLAMA_NUM_CTX: "5" });
    expect(e.map((x) => x.variable)).toEqual(["MODEL_PROVIDER", "OLLAMA_TIMEOUT", "OLLAMA_NUM_CTX"]);
    const text = formatConfigErrors(e);
    expect(text.split("\n")[0]).toBe("paneloom: invalid configuration");
    expect(text.split("\n").slice(1).map((l) => l.split(":")[0])).toEqual(["  MODEL_PROVIDER", "  OLLAMA_TIMEOUT", "  OLLAMA_NUM_CTX"]);
    expect(text.endsWith("\n")).toBe(false);
  });
  it("secret from a file", () => {
    expect(load({ OLLAMA_API_KEY_FILE: "/run/secrets/key" }, () => "k-file-canary\r\n")).toMatchObject({ ok: true, config: { ollama: { apiKey: "k-file-canary" } } });
  });
  it("both forms, unreadable, empty", () => {
    const both = load({ OLLAMA_API_KEY: "a", OLLAMA_API_KEY_FILE: "/f" });
    expect(both.ok === false && both.errors[0]).toMatchObject({ variable: "OLLAMA_API_KEY" });
    expect(both.ok === false && both.errors[0]!.message).toContain("OLLAMA_API_KEY_FILE");
    const unreadable = load({ OLLAMA_API_KEY_FILE: "/secret/path" }, () => { throw new Error("nope"); });
    expect(unreadable.ok === false && unreadable.errors[0]!.message).toContain("/secret/path");
    const empty = load({ OLLAMA_API_KEY_FILE: "/f" }, () => "  \n");
    expect(empty.ok === false && empty.errors[0]).toMatchObject({ variable: "OLLAMA_API_KEY" });
  });
  it("no secret in errors", () => {
    const a = load({ OLLAMA_API_KEY: "has space k-canary-2" });
    const b = load({ OLLAMA_API_KEY_FILE: "/f" }, () => "bad key k-canary-3");
    for (const r of [a, b]) {
      expect(r.ok).toBe(false);
      if (!r.ok) {
        const text = JSON.stringify(r.errors) + formatConfigErrors(r.errors);
        expect(text).not.toMatch(/k-canary-[23]/);
      }
    }
  });
});

describe("createOllamaProvider validation and egress", () => {
  it("invalid configuration", () => {
    for (const c of [{}, { host: "ftp://h", model: "m" }, { host: "http://127.0.0.1:1", model: "" }, { host: "http://127.0.0.1:1", model: "m", timeoutMs: 10 }, { host: "http://127.0.0.1:1", model: "m", extra: 1 }])
      expect(() => createOllamaProvider(c as never), JSON.stringify(c)).toThrowError(expect.objectContaining({ code: "invalid_config" }));
  });
  it("egress classification", () => {
    const hosts = ["http://localhost:11434", "http://127.0.0.5", "http://[::1]:11434", "http://ollama:11434", "http://10.0.0.5:11434", "https://ollama.example.com", "http://192.168.1.2"];
    const got = hosts.map((host) => createOllamaProvider({ host, model: "m" }).egress);
    expect(got).toEqual([
      { location: "local", target: "localhost:11434" }, { location: "local", target: "127.0.0.5:80" }, { location: "local", target: "[::1]:11434" },
      { location: "local", target: "ollama:11434" }, { location: "remote", target: "10.0.0.5:11434" }, { location: "remote", target: "ollama.example.com:443" }, { location: "remote", target: "192.168.1.2:80" },
    ]);
  });
  it("refuses a key over plain http to a remote host (audit L8)", () => {
    expect(() => createOllamaProvider({ host: "http://ollama.example.com", model: "m", apiKey: "k" })).toThrowError(expect.objectContaining({ code: "invalid_config" }));
    expect(() => createOllamaProvider({ host: "http://10.0.0.5:11434", model: "m", apiKey: "k" })).toThrowError(expect.objectContaining({ code: "invalid_config" }));
    for (const c of [{ host: "https://ollama.example.com", apiKey: "k" }, { host: "http://ollama.example.com" }, { host: "http://localhost:1", apiKey: "k" }, { host: "http://[::1]:1", apiKey: "k" }])
      expect(() => createOllamaProvider({ model: "m", ...c })).not.toThrow();
  });
  it("accepts boundary provider configurations", () => {
    for (const c of [{ timeoutMs: 1000 }, { timeoutMs: 1800000 }, { numCtx: 1024 }, { numCtx: 131072 }, { apiKey: "k" }])
      expect(() => createOllamaProvider({ host: "http://127.0.0.1:1", model: "m", ...c })).not.toThrow();
  });
  it("a path in the host does not change the egress target", () => {
    expect({ ...createOllamaProvider({ host: "http://ollama:11434/base", model: "m" }).egress }).toEqual({ location: "local", target: "ollama:11434" });
  });
  it("shape", () => {
    const p = createOllamaProvider({ host: "http://127.0.0.1:11434", model: "m" });
    expect(p).toMatchObject({ id: "ollama", capabilities: { streaming: true, jsonMode: true }, egress: { location: "local", target: "127.0.0.1:11434" } });
    expect(typeof p.chat).toBe("function");
    expect(typeof p.chatStream).toBe("function");
  });
});
