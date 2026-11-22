import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { chatTurn, createScriptedProvider, editWidget, generateDashboard, type ModelProvider } from "../src/index.js";
import { BAD_COLUMN, EXAMPLE_DASHBOARD as D, REQUEST, SCHEMA, SOURCE, json } from "./helpers.js";

/** table-selection 2.4: a schema that fits sends no selection call. Hashes recorded from the texts of prompt-diet (generate@31, chat@29 and their repairs); a later prompt change records them again. */
const hash = (v: unknown): string => createHash("sha256").update(JSON.stringify(v)).digest("hex").slice(0, 16);
const scripted = (...responses: unknown[]) => createScriptedProvider({ responses: responses as never });
const W = D.widgets[0]!;
const summary = (p: ModelProvider & { calls: unknown[] }, r: { status: string; trace: { promptIds: unknown; attempts: unknown } } & Record<string, unknown>) =>
  hash({ calls: p.calls, status: r.status, keys: Object.keys(r).sort(), promptIds: r.trace.promptIds, attempts: (r.trace.attempts as unknown[]).length });

const RECORDED: Record<string, string> = {
  "generate ok": "4da511b0009a5812",
  "generate repair": "768f36337ed91ff7",
  "generate attempts 3": "2243b11717ea7d58",
  "generate clarification": "0ede67a7eade9328",
  "edit ok": "3286011737d890ea",
  "chat message": "4b4ea356b009f70f",
  "chat scoped": "8472759b7767b8c8",
};
const cases: Record<string, () => Promise<string>> = {
  "generate ok": async () => { const p = scripted(json(D)); return summary(p, await generateDashboard({ request: REQUEST, schema: SCHEMA, source: SOURCE, provider: p })); },
  "generate repair": async () => { const p = scripted(json(BAD_COLUMN(D)), json(D)); return summary(p, await generateDashboard({ request: REQUEST, schema: SCHEMA, source: SOURCE, provider: p })); },
  "generate attempts 3": async () => { const p = scripted(json(BAD_COLUMN(D)), json(BAD_COLUMN(D)), json(D)); return summary(p, await generateDashboard({ request: REQUEST, schema: SCHEMA, source: SOURCE, provider: p, options: { attempts: 3 } })); },
  "generate clarification": async () => { const p = scripted(json({ clarification: { question: "Which?", options: ["a", "b"] } })); return summary(p, await generateDashboard({ request: REQUEST, schema: SCHEMA, source: SOURCE, provider: p })); },
  "edit ok": async () => { const p = scripted(json(W)); return summary(p, await editWidget({ dashboard: D, widgetId: W.id, instruction: "Same", schema: SCHEMA, source: SOURCE, provider: p })); },
  "chat message": async () => { const p = scripted(json({ outcome: "message", text: "Hi" })); return summary(p, await chatTurn({ message: "Hello", dashboard: D, schema: SCHEMA, source: SOURCE, provider: p })); },
  "chat scoped": async () => { const p = scripted(json({ outcome: "message", text: "Hi" })); return summary(p, await chatTurn({ message: "Hello", dashboard: D, widgetId: W.id, schema: SCHEMA, source: SOURCE, provider: p })); },
};

describe("a schema that fits is unchanged (table-selection 2.4)", () => {
  for (const [name, run] of Object.entries(cases))
    it(name, async () => {
      const h = await run();
      if (process.env["RECORD"]) console.log(`RECORD ${JSON.stringify(name)}: ${JSON.stringify(h)}`);
      else expect(h).toBe(RECORDED[name]);
    });
});
