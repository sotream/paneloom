import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import {
  chatTurn, createOllamaProvider, createOpenAiCompatProvider, createScriptedProvider, editWidget, generateDashboard, parseModelOutput, type ChatResponse, type ModelProvider,
} from "../src/index.js";
import { startFakeOllama, type FakeOllama } from "../src/testing/index.js";
import { EXAMPLE_DASHBOARD, REQUEST, SCHEMA, SOURCE, json } from "./helpers.js";

const D = EXAMPLE_DASHBOARD;
const FULL = json(D);
const CUT = FULL.slice(0, -2); // two closing brackets short: the mends would close it
const cutAnswer = (text: string): ChatResponse => ({ text, model: "m", finishReason: "length" });
const scripted = (...responses: ChatResponse[]) => createScriptedProvider({ responses });
const generate = (provider: ModelProvider) => generateDashboard({ request: REQUEST, schema: SCHEMA, source: SOURCE, provider });

describe("parseModelOutput with a truncated answer", () => {
  it("does not mend: a cut answer is answer_cut_off, and the same text is mended when it is not truncated", () => {
    expect(parseModelOutput(CUT)).toMatchObject({ ok: true, kind: "json" });
    expect(parseModelOutput(CUT, { truncated: true })).toMatchObject({ ok: false, error: { code: "answer_cut_off" } });
    expect(parseModelOutput(CUT, { truncated: false })).toMatchObject({ ok: true });
    for (const t of ['{"a":[1,2,]}', '{"a":"x\ny"}', '{"a":[1]}}', '{"a":"cut']) {
      expect(parseModelOutput(t, { truncated: true }), t).toMatchObject({ ok: false, error: { code: "answer_cut_off" } });
    }
  });
  it("an answer that is complete still parses when it hit the limit exactly", () => {
    expect(parseModelOutput(FULL, { truncated: true })).toMatchObject({ ok: true, kind: "json", extractedFrom: "plain" });
    expect(parseModelOutput("```json\n" + FULL + "\n```", { truncated: true })).toMatchObject({ ok: true, extractedFrom: "fence" });
  });
  it("other failures keep their code", () => {
    expect(parseModelOutput("", { truncated: true })).toMatchObject({ error: { code: "empty_output" } });
  });
});

describe("a truncated answer in every flow", () => {
  it("generate: a cut answer is not mended, and a repair that is cut too fails with answer_cut_off, never a dashboard", async () => {
    const p = scripted(cutAnswer(CUT), cutAnswer(CUT));
    const r = await generate(p);
    expect(r.status).toBe("failed");
    if (r.status === "failed") expect(r.error.code).toBe("answer_cut_off");
    expect(r.trace.attempts.map((a) => a.errorCode)).toEqual(["answer_cut_off", "answer_cut_off"]);
    expect(p.calls).toHaveLength(2);
  });
  it("generate: a complete answer that hit the limit is used", async () => {
    expect((await generate(scripted(cutAnswer(FULL)))).status).toBe("ok");
  });
  it("generate: a slip in an answer that was not cut is still mended", async () => {
    expect((await generate(createScriptedProvider({ responses: [CUT] }))).status).toBe("ok");
  });
  it("edit", async () => {
    const cut = cutAnswer(json(D.widgets[0]).slice(0, -1));
    const p = scripted(cut, cut);
    const r = await editWidget({ dashboard: D, widgetId: "leads-total", instruction: "Change it", schema: SCHEMA, source: SOURCE, provider: p });
    expect(r.status === "failed" && r.error.code).toBe("answer_cut_off");
    expect(p.calls).toHaveLength(2);
  });
  it("chat", async () => {
    const answer = json({ outcome: "changes", text: "Done.", widgets: [D.widgets[0]] });
    const cut = cutAnswer(answer.slice(0, -2));
    const p = scripted(cut, cut);
    const r = await chatTurn({ message: "Do it", dashboard: D, schema: SCHEMA, source: SOURCE, provider: p } as never);
    expect(r.status === "failed" && r.error.code).toBe("answer_cut_off");
    expect(p.calls).toHaveLength(2);
  });
});

describe("what each provider reports as a cut answer reaches the parser", () => {
  const servers: Server[] = [];
  const fakes: FakeOllama[] = [];
  afterEach(async () => {
    await Promise.all(fakes.splice(0).map((f) => f.close()));
    await Promise.all(servers.splice(0).map((s) => new Promise((r) => s.close(r))));
  });
  it("Ollama: done_reason length", async () => {
    const f = await startFakeOllama({ reply: { content: CUT, doneReason: "length" } });
    fakes.push(f);
    const r = await generate(createOllamaProvider({ host: f.url, model: "m" }));
    expect(r.status === "failed" && r.error.code).toBe("answer_cut_off");
  });
  it("Ollama: done_reason stop is mended as before", async () => {
    const f = await startFakeOllama({ reply: { content: CUT, doneReason: "stop" } });
    fakes.push(f);
    expect((await generate(createOllamaProvider({ host: f.url, model: "m" }))).status).toBe("ok");
  });
  const openai = async (finish: string) => {
    const server = createServer((_q, res) => {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ model: "m", choices: [{ message: { role: "assistant", content: CUT }, finish_reason: finish }] }));
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    servers.push(server);
    return createOpenAiCompatProvider({ baseUrl: `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1/`, model: "m" });
  };
  it("OpenAI-compatible: finish_reason length", async () => {
    const r = await generate(await openai("length"));
    expect(r.status === "failed" && r.error.code).toBe("answer_cut_off");
  });
  it("OpenAI-compatible: finish_reason stop is mended as before", async () => {
    expect((await generate(await openai("stop"))).status).toBe("ok");
  });
  // Anthropic: stop_reason max_tokens never reaches the parser, the provider rejects it first (test/anthropic.test.ts, "max_tokens names ANTHROPIC_MAX_TOKENS").
});
