import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as main from "../src/index.js";
import * as testing from "../src/testing/index.js";
import { ModelError, createProviderRegistry, createScriptedProvider, describeEgress, modelErrorCodes } from "../src/index.js";

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), "utf8");

describe("package", () => {
  it("dependencies and exports", () => {
    const pkg = JSON.parse(read("../package.json"));
    expect(Object.keys(pkg.dependencies)).toEqual(["@paneloom/catalog"]);
    expect(Object.keys(pkg.exports)).toEqual([".", "./testing"]);
    expect(pkg.name).toBe("@paneloom/model");
    const evals = JSON.parse(read("../../evals/package.json"));
    expect(evals.dependencies["@paneloom/model"]).toBe("workspace:*");
    expect(evals.dependencies["@paneloom/data"]).toBe("workspace:*");
    expect(evals.dependencies.pg).toMatch(/^\d+\.\d+\.\d+$/);
  });
  it("values exist", () => {
    for (const n of ["createOllamaProvider", "loadModelConfig", "formatConfigErrors", "createProviderRegistry", "createScriptedProvider", "describeEgress", "ModelError", "modelErrorCodes", "buildPrompt", "promptVersions", "promptLimits", "describeCatalog", "parseModelOutput", "generateDashboard", "editWidget"])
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
    expect(r.ids()).toEqual(["ollama"]);
    r.register("fake", factory);
    expect(r.ids()).toEqual(["ollama", "fake"]);
    expect(r.create("fake", {}).id).toBe("fake");
  });
  it("rejections", () => {
    const r = createProviderRegistry();
    for (const f of [() => r.register("ollama", factory), () => r.register("Bad Id", factory), () => r.register("x", 5 as never), () => r.create("nope", {})])
      expect(f).toThrowError(expect.objectContaining({ code: "invalid_config" }));
    expect(r.ids()).toEqual(["ollama"]);
  });
  it("streaming flag must match chatStream", () => {
    const r = createProviderRegistry();
    r.register("a", () => ({ id: "a", capabilities: { streaming: true, jsonMode: true }, egress: { location: "local", target: "t" }, chat: async () => ({ text: "", model: "m", finishReason: "stop" }) }));
    r.register("b", () => ({ id: "b", capabilities: { streaming: false, jsonMode: true }, egress: { location: "local", target: "t" }, chat: async () => ({ text: "", model: "m", finishReason: "stop" }), chatStream: async function* () {} }) as never);
    expect(() => r.create("a", {})).toThrowError(expect.objectContaining({ code: "invalid_config" }));
    expect(() => r.create("b", {})).toThrowError(expect.objectContaining({ code: "invalid_config" }));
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
    expect(describeEgress(p)).toEqual({ provider: "scripted", location: "local", target: "scripted", categories: { schema: true, request: true, samples: false } });
    expect(describeEgress(p, { includeSamples: true }).categories.samples).toBe(true);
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
  });
});
