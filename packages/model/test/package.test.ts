import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as main from "../src/index.js";
import * as testing from "../src/testing/index.js";
import { buildPrompt, createOllamaProvider, ModelError, createProviderRegistry, createScriptedProvider, describeEgress, modelErrorCodes } from "../src/index.js";

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), "utf8");

describe("package", () => {
  it("dependencies and exports", () => {
    const pkg = JSON.parse(read("../package.json"));
    expect(Object.keys(pkg.dependencies)).toEqual(["@anthropic-ai/sdk", "@paneloom/catalog"]);
    // the one third-party runtime dependency is pinned exactly, not by a range
    expect(pkg.dependencies["@anthropic-ai/sdk"]).toMatch(/^\d+\.\d+\.\d+$/);
    expect(Object.keys(pkg.exports)).toEqual([".", "./testing"]);
    expect(pkg.name).toBe("@paneloom/model");
    const evals = JSON.parse(read("../../evals/package.json"));
    expect(evals.dependencies["@paneloom/model"]).toBe("workspace:*");
    expect(evals.dependencies["@paneloom/data"]).toBe("workspace:*");
    expect(evals.dependencies.pg).toMatch(/^\d+\.\d+\.\d+$/);
  });
  it("values exist", () => {
    for (const n of ["createOllamaProvider", "loadModelConfig", "formatConfigErrors", "createProviderRegistry", "createScriptedProvider", "describeEgress", "ModelError", "modelErrorCodes", "buildPrompt", "promptVersions", "promptLimits", "describeCatalog", "parseModelOutput", "generateDashboard", "editWidget", "chatTurn", "suggestPrompts"])
      expect(main, n).toHaveProperty(n);
    expect(testing).toHaveProperty("startFakeOllama");
    expect(Object.keys(testing)).toEqual(["startFakeOllama"]);
  });
  it("no node built-ins outside the loader and testing", async () => {
    const { readdirSync } = await import("node:fs");
    const dir = new URL("../src/", import.meta.url);
    for (const f of readdirSync(dir).filter((n) => n.endsWith(".ts") && n !== "config.ts")) expect(read(`../src/${f}`), f).not.toMatch(/from "node:/);
  });
});

describe("ModelError", () => {
  it("shape", () => {
    const e = new ModelError("provider_unreachable", "line1\nline2 " + "x".repeat(400), { status: 5 });
    expect(e).toBeInstanceOf(Error);
    expect(e.name).toBe("ModelError");
    expect(e.message).toMatch(/^[^\n]{1,300}$/);
    expect(JSON.parse(JSON.stringify(e))).toEqual({ code: "provider_unreachable", message: e.message, details: { status: 5 } });
    expect(JSON.parse(JSON.stringify(new ModelError("cancelled", "x")))).toEqual({ code: "cancelled", message: "x" });
  });
  it("code list", () => {
    expect(modelErrorCodes).toHaveLength(12);
    expect(new Set(modelErrorCodes).size).toBe(12);
  });
});

describe("registry", () => {
  const factory = () => createScriptedProvider({ id: "fake", responses: [] });
  it("default and third party", () => {
    const r = createProviderRegistry();
    expect(r.ids()).toEqual(["ollama", "openai-compatible", "anthropic"]);
    r.register("fake", factory);
    expect(r.ids()).toEqual(["ollama", "openai-compatible", "anthropic", "fake"]);
    expect(r.create("fake", {}).id).toBe("fake");
  });
  it("rejections", () => {
    const r = createProviderRegistry();
    for (const f of [() => r.register("ollama", factory), () => r.register("Bad Id", factory), () => r.register("x", 5 as never), () => r.create("nope", {})])
      expect(f).toThrowError(expect.objectContaining({ code: "invalid_config" }));
    expect(r.ids()).toEqual(["ollama", "openai-compatible", "anthropic"]);
  });
  it("create('ollama', config) builds the Ollama provider and checks the config", () => {
    const p = createProviderRegistry().create("ollama", { host: "http://127.0.0.1:11434", model: "m" });
    expect(p.id).toBe("ollama");
    expect(typeof p.chat).toBe("function");
    expect(() => createProviderRegistry().create("ollama", { extra: 1 })).toThrowError(expect.objectContaining({ code: "invalid_config" }));
  });
  it("accepts an id of 32 characters and ids with _ and -", () => {
    const r = createProviderRegistry();
    const id = "a" + "b_-".repeat(10) + "c";
    expect(id).toHaveLength(32);
    r.register(id, () => createScriptedProvider({ id, responses: [] }));
    expect(r.ids()).toEqual(["ollama", "openai-compatible", "anthropic", id]);
  });
  it("registries are independent of each other", () => {
    createProviderRegistry().register("fake", factory);
    expect(createProviderRegistry().ids()).toEqual(["ollama", "openai-compatible", "anthropic"]);
  });
  it("create throws invalid_config when the factory returns no valid ModelProvider", () => {
    const ok = createScriptedProvider({ id: "p", responses: [] });
    const bad: [string, unknown][] = [
      ["not an object", 5],
      ["no chat", { ...ok, chat: undefined }],
      ["bad id", { ...ok, id: "Bad Id" }],
      ["bad egress", { ...ok, egress: { location: "mars", target: "x" } }],
      ["no capabilities", { ...ok, capabilities: undefined }],
    ];
    for (const [what, v] of bad) {
      const r = createProviderRegistry();
      r.register("p", () => v as never);
      expect(() => r.create("p", {}), what).toThrowError(expect.objectContaining({ code: "invalid_config" }));
    }
  });
  it("streaming flag must match chatStream", () => {
    const r = createProviderRegistry();
    r.register("a", () => ({ id: "a", capabilities: { streaming: true, jsonMode: true }, egress: { location: "local", target: "t" }, chat: async () => ({ text: "", model: "m", finishReason: "stop" }) }));
    r.register("b", () => ({ id: "b", capabilities: { streaming: false, jsonMode: true }, egress: { location: "local", target: "t" }, chat: async () => ({ text: "", model: "m", finishReason: "stop" }), chatStream: async function* () {} }) as never);
    expect(() => r.create("a", {})).toThrowError(expect.objectContaining({ code: "invalid_config" }));
    expect(() => r.create("b", {})).toThrowError(expect.objectContaining({ code: "invalid_config" }));
  });
});

describe("errors produced by the package", () => {
  it("all have the shape of the spec", async () => {
    const errs: unknown[] = [];
    const grab = (fn: () => unknown) => {
      try {
        fn();
      } catch (e) {
        errs.push(e);
      }
    };
    grab(() => buildPrompt({ kind: "other" } as never));
    grab(() => createOllamaProvider({} as never));
    grab(() => createProviderRegistry().create("nope", {}));
    grab(() => createScriptedProvider({ responses: 5 as never }));
    await createScriptedProvider({ responses: [] }).chat({ messages: [], format: "json" }).catch((e: unknown) => errs.push(e));
    await createOllamaProvider({ host: "http://127.0.0.1:1", model: "m" }).chat({ messages: [{ role: "user", content: "x" }], format: "json" }).catch((e: unknown) => errs.push(e));
    expect(errs).toHaveLength(6);
    for (const e of errs) {
      expect(e).toBeInstanceOf(ModelError);
      expect((e as ModelError).name).toBe("ModelError");
      expect(modelErrorCodes).toContain((e as ModelError).code);
      expect((e as ModelError).message).toMatch(/^[^\n]{1,300}$/);
    }
  });
});

describe("scripted provider", () => {
  const req = { messages: [{ role: "user" as const, content: "hi" }], format: "json" as const };
  it("responses in order", async () => {
    const p = createScriptedProvider({ responses: ["a", "b"] });
    expect(await p.chat(req)).toEqual({ text: "a", model: "scripted-model", finishReason: "stop" });
    expect((await p.chat(req)).text).toBe("b");
    await expect(p.chat(req)).rejects.toMatchObject({ code: "provider_bad_response" });
  });
  it("repeat last", async () => {
    const p = createScriptedProvider({ responses: ["a"], onExhausted: "repeat-last" });
    expect((await p.chat(req)).text).toBe("a");
    expect((await p.chat(req)).text).toBe("a");
  });
  it("uses the id and model options, and an explicit onExhausted error", async () => {
    const p = createScriptedProvider({ id: "s2", model: "mm", responses: ["a"], onExhausted: "error" });
    expect(p.id).toBe("s2");
    expect((await p.chat(req)).model).toBe("mm");
    await expect(p.chat(req)).rejects.toMatchObject({ code: "provider_bad_response" });
  });
  it("a function entry gets the CallOptions and may return a ChatResponse or a promise", async () => {
    let seen: { signal?: AbortSignal; timeoutMs?: number } | undefined;
    const resp = { text: "t", model: "own", finishReason: "length" as const, usage: { inputTokens: 3, outputTokens: 4 } };
    const p = createScriptedProvider({ responses: [(_r, o) => ((seen = o), "x"), () => resp, async () => "later"] });
    const ac = new AbortController();
    await p.chat(req, { signal: ac.signal, timeoutMs: 1234 });
    expect(seen?.timeoutMs).toBe(1234);
    expect(seen?.signal).toBe(ac.signal);
    expect(await p.chat(req)).toEqual(resp);
    expect(await p.chat(req)).toMatchObject({ text: "later", model: "scripted-model" });
  });
  it("functions and errors", async () => {
    const err = new ModelError("provider_unreachable", "down");
    const p = createScriptedProvider({ responses: [(r) => String(r.messages.length), err] });
    expect((await p.chat(req)).text).toBe("1");
    await expect(p.chat(req)).rejects.toBe(err);
  });
  it("calls are copies", async () => {
    const p = createScriptedProvider({ responses: ["a"] });
    const r = { messages: [{ role: "user" as const, content: "hi" }], format: "json" as const };
    await p.chat(r);
    r.messages[0]!.content = "changed";
    expect(p.calls[0]!.messages[0]!.content).toBe("hi");
  });
  it("abort", async () => {
    const p = createScriptedProvider({ responses: ["a"] });
    await expect(p.chat(req, { signal: AbortSignal.abort() })).rejects.toMatchObject({ code: "provider_cancelled" });
    expect(p.calls).toEqual([]);
    expect((await p.chat(req)).text).toBe("a");
  });
  it("abort while pending", async () => {
    const ac = new AbortController();
    const p = createScriptedProvider({ responses: [() => new Promise<string>(() => undefined)] });
    const pending = p.chat(req, { signal: ac.signal });
    setTimeout(() => ac.abort(), 20);
    await expect(pending).rejects.toMatchObject({ code: "provider_cancelled" });
  });
  it("stream", async () => {
    const p = createScriptedProvider({ responses: ["0123456789abcdefXYZ"] });
    const events = [];
    for await (const e of p.chatStream!(req)) events.push(e);
    expect(events).toEqual([{ type: "delta", text: "0123456789abcdef" }, { type: "delta", text: "XYZ" }, { type: "done", model: "scripted-model", finishReason: "stop" }]);
  });
  it("invalid options", () => {
    expect(() => createScriptedProvider({ responses: 5 as never })).toThrowError(expect.objectContaining({ code: "invalid_config" }));
  });
  it("capabilities", () => {
    const p = createScriptedProvider({ responses: [] });
    expect(p.id).toBe("scripted");
    expect(p.capabilities).toEqual({ streaming: true, jsonMode: true });
    expect(p.egress).toEqual({ location: "local", target: "scripted" });
  });
});

describe("egress", () => {
  it("describes", () => {
    const p = createScriptedProvider({ responses: [] });
    expect(describeEgress(p)).toEqual({ provider: "scripted", location: "local", target: "scripted", categories: { schema: true, request: true, samples: false, categoryValues: false, qualitySignals: false } });
    expect(describeEgress(p, { includeSamples: true }).categories.samples).toBe(true);
    expect(describeEgress(p, { categoryValues: true }).categories).toEqual({ schema: true, request: true, samples: false, categoryValues: true, qualitySignals: false });
    expect(describeEgress(p, { categoryValues: true, qualitySignals: true }).categories).toEqual({ schema: true, request: true, samples: false, categoryValues: true, qualitySignals: true });
    expect(describeEgress(p, { qualitySignals: "yes" as unknown as boolean }).categories.qualitySignals).toBe(false);
    const remote = { ...p, egress: { location: "remote" as const, target: "api.example.com:443" } };
    expect(describeEgress(remote)).toMatchObject({ location: "remote", target: "api.example.com:443" });
  });
});

describe("documentation", () => {
  const doc = read("../../../docs/model.md");
  it("has every code and variable", () => {
    for (const c of modelErrorCodes) expect(doc, c).toContain(c);
    for (const v of ["MODEL_PROVIDER", "MODEL_ALLOW_REMOTE", "OLLAMA_HOST", "OLLAMA_MODEL", "OLLAMA_TIMEOUT", "OLLAMA_NUM_CTX", "OLLAMA_API_KEY"]) expect(doc, v).toContain(v);
    expect(doc).toContain("allowRemote");
    expect(doc).toContain("paneloom-eval");
    for (const w of ["llama3.1:8b", "127.0.0.1:11434", "16384", "120", "ModelProvider", "chat"]) expect(doc, w).toContain(w);
    expect(doc).toMatch(/egress/i);
    expect(doc).toMatch(/injection/i);
  });
});
