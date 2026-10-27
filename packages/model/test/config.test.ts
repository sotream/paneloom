import { describe, expect, it } from "vitest";
import { createOllamaProvider, formatConfigErrors, loadModelConfig } from "../src/index.js";

const load = (env: Record<string, string>, readFile?: (p: string) => string) => loadModelConfig(env, readFile ? { readFile } : {});
const errs = (env: Record<string, string>) => {
  const r = load(env);
  return r.ok ? [] : r.errors;
};

describe("loadModelConfig", () => {
  it("defaults", () => {
    expect(load({})).toEqual({ ok: true, config: { provider: "ollama", allowRemote: false, ollama: { host: "http://127.0.0.1:11434", model: "llama3.1:8b", timeoutMs: 120000, numCtx: 8192 } } });
  });
  it("values", () => {
    const r = load({ OLLAMA_HOST: "https://ollama.example.com/base/", OLLAMA_MODEL: "qwen2.5:7b", OLLAMA_TIMEOUT: "30", OLLAMA_NUM_CTX: "4096", MODEL_ALLOW_REMOTE: "true", OLLAMA_API_KEY: "k-canary" });
    expect(r).toEqual({ ok: true, config: { provider: "ollama", allowRemote: true, ollama: { host: "https://ollama.example.com/base", model: "qwen2.5:7b", timeoutMs: 30000, numCtx: 4096, apiKey: "k-canary" } } });
  });
  it("empty means unset", () => {
    expect(load({ OLLAMA_HOST: "", OLLAMA_MODEL: "", OLLAMA_API_KEY: "" })).toEqual(load({}));
  });
  it.each([
    [{ MODEL_PROVIDER: "openai" }, "MODEL_PROVIDER"], [{ MODEL_ALLOW_REMOTE: "yes" }, "MODEL_ALLOW_REMOTE"],
    [{ OLLAMA_HOST: "ftp://h" }, "OLLAMA_HOST"], [{ OLLAMA_HOST: "not a url" }, "OLLAMA_HOST"], [{ OLLAMA_HOST: "http://u:p@h:1" }, "OLLAMA_HOST"],
    [{ OLLAMA_HOST: "http://h/?x=1" }, "OLLAMA_HOST"], [{ OLLAMA_HOST: "http://h/#f" }, "OLLAMA_HOST"], [{ OLLAMA_MODEL: "a b" }, "OLLAMA_MODEL"],
    [{ OLLAMA_TIMEOUT: "0" }, "OLLAMA_TIMEOUT"], [{ OLLAMA_TIMEOUT: "1801" }, "OLLAMA_TIMEOUT"], [{ OLLAMA_TIMEOUT: "abc" }, "OLLAMA_TIMEOUT"], [{ OLLAMA_TIMEOUT: "1.5" }, "OLLAMA_TIMEOUT"],
    [{ OLLAMA_NUM_CTX: "1023" }, "OLLAMA_NUM_CTX"], [{ OLLAMA_NUM_CTX: "131073" }, "OLLAMA_NUM_CTX"], [{ OLLAMA_API_KEY: "has space" }, "OLLAMA_API_KEY"],
  ])("invalid %j", (env, variable) => {
    expect(errs(env).map((e) => e.variable)).toEqual([variable]);
  });
  it("boundaries", () => {
    const envs: Record<string, string>[] = [{ OLLAMA_TIMEOUT: "1" }, { OLLAMA_TIMEOUT: "1800" }, { OLLAMA_NUM_CTX: "1024" }, { OLLAMA_NUM_CTX: "131072" }];
    for (const env of envs) expect(load(env).ok).toBe(true);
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
  it("shape", () => {
    const p = createOllamaProvider({ host: "http://127.0.0.1:11434", model: "m" });
    expect(p).toMatchObject({ id: "ollama", capabilities: { streaming: true, jsonMode: true }, egress: { location: "local", target: "127.0.0.1:11434" } });
    expect(typeof p.chat).toBe("function");
    expect(typeof p.chatStream).toBe("function");
  });
});
