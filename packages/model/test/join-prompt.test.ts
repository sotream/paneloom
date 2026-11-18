import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { buildPrompt, type BuildPromptInput, type SchemaInput } from "../src/index.js";

/** Every schema here has no relation the prompt may list, so the prompts must be the ones of the version before the join prompts (fk-joins, group 5). */
const wide = (n: number): SchemaInput["tables"] =>
  Array.from({ length: n }, (_, i) => ({ name: `t${i}`, kind: "table", columns: [{ name: "id", type: "number" as const }, { name: "label", type: "text" as const }] }));
const LEADS: SchemaInput = {
  namespace: "crm",
  tables: [
    {
      name: "leads", kind: "table",
      columns: [
        { name: "id", type: "number" },
        { name: "name", type: "text", samples: ["Ann", "Bob"] },
        { name: "stage", type: "text", values: ["new", "won", "lost"], distinct: 3 },
        { name: "email", type: "text", samples: ["a@example.com"], redacted: true },
        { name: "score", type: "number", distinct: 400, nullable: false },
        { name: "created_at", type: "timestamp", samples: ["2026-01-01T00:00:00.000Z"] },
      ],
    },
    { name: "owners", kind: "table", columns: [{ name: "id", type: "number" }, { name: "owner", type: "text", samples: ["Eve"] }] },
  ],
};
const SCHEMAS: Record<string, SchemaInput> = {
  leads: LEADS,
  // a list of relations that the previous prompt never read
  "relations-empty": { ...LEADS, relations: [] },
  // the only relation has a table that the budget (50 tables) cuts
  "relation-cut": { tables: wide(51), relations: [{ name: "t0_t50_fk", from: "t0", to: "t50" }] },
};

const widget = { id: "w1", component: "BarChart", props: { title: "Leads" }, query: { source: "crm", table: "leads", measures: [], dimensions: [], filters: [], orderBy: [], limit: 10 } };
const others = [{ id: "w2", component: "KpiCard", layout: { col: 0, row: 4, w: 3, h: 2 } }];
const repair = { previousOutput: '{"x":1}', issues: [{ code: "unknown_column", path: "/widgets/0/query/measures/0/field", message: "No such column." }] };
const KINDS: Record<string, Partial<BuildPromptInput>> = {
  generate: { kind: "generate", request: "Leads per stage" },
  repair: { kind: "repair", request: "Leads per stage", ...repair },
  edit: { kind: "edit", instruction: "Rename it", widget, others },
  "edit-repair": { kind: "edit-repair", instruction: "Rename it", widget, others, ...repair },
  chat: { kind: "chat", request: "Add a chart", history: [{ role: "user", text: "hi" }, { role: "assistant", text: "hello" }], dashboardTitle: "D", widgets: [widget] },
  "chat-scoped": { kind: "chat", request: "Rename it", history: [], widget, others },
  "chat-repair": { kind: "chat-repair", request: "Add a chart", history: [], dashboardTitle: "D", widgets: [widget], ...repair },
};

const hash = (b: ReturnType<typeof buildPrompt>): string =>
  createHash("sha256").update(JSON.stringify({ id: b.id, messages: b.messages, allowed: b.clarificationAllowed, stats: b.stats })).digest("hex").slice(0, 16);
const build = (schema: string, kind: string, prior: number, samples: boolean): ReturnType<typeof buildPrompt> =>
  buildPrompt({ ...KINDS[kind]!, schema: SCHEMAS[schema]!, source: "crm", priorClarifications: prior, includeSamples: samples } as BuildPromptInput);

/** Recorded from `main` before the join prompts. The old ids (`generate@6`, `chat@4`) stay for a schema with no usable relation. */
const RECORDED: Record<string, string> = {
  "leads/generate/prior0/samplesfalse": "ab927dc142bde3cf",
  "leads/generate/prior0/samplestrue": "086f67dcc61db50b",
  "leads/generate/prior2/samplesfalse": "034a186eedc56e60",
  "leads/generate/prior2/samplestrue": "5a979d532e0c5ab2",
  "leads/repair/prior0/samplesfalse": "c33034a53780e565",
  "leads/repair/prior0/samplestrue": "4e6a276a7acf492b",
  "leads/repair/prior2/samplesfalse": "86510506296e9243",
  "leads/repair/prior2/samplestrue": "dc45590666149837",
  "leads/edit/prior0/samplesfalse": "4ee4e7f925b72791",
  "leads/edit/prior0/samplestrue": "9ff3bbb1238df1fc",
  "leads/edit/prior2/samplesfalse": "b3ba4cf7b571ac80",
  "leads/edit/prior2/samplestrue": "f809ad6e75677181",
  "leads/edit-repair/prior0/samplesfalse": "0ae28a9534d81cfa",
  "leads/edit-repair/prior0/samplestrue": "e893a344e73fb331",
  "leads/edit-repair/prior2/samplesfalse": "b2f6776aaadc7da4",
  "leads/edit-repair/prior2/samplestrue": "521e517ac77d8699",
  "leads/chat/prior0/samplesfalse": "1edcc70f99de8046",
  "leads/chat/prior0/samplestrue": "bc46e40af883829c",
  "leads/chat/prior2/samplesfalse": "5104d93785114e6c",
  "leads/chat/prior2/samplestrue": "541f9d4f9f8332e8",
  "leads/chat-scoped/prior0/samplesfalse": "420635477c82d9b0",
  "leads/chat-scoped/prior0/samplestrue": "71275efd0b35ec2f",
  "leads/chat-scoped/prior2/samplesfalse": "2b9d72db46cf9b35",
  "leads/chat-scoped/prior2/samplestrue": "babbe8a0186544f5",
  "leads/chat-repair/prior0/samplesfalse": "8d5cd2046bcfc8c2",
  "leads/chat-repair/prior0/samplestrue": "dcbd9a4bf8441b89",
  "leads/chat-repair/prior2/samplesfalse": "e03d4abe1a9feb13",
  "leads/chat-repair/prior2/samplestrue": "f264cfc588902ee1",
  "relations-empty/generate/prior0/samplesfalse": "ab927dc142bde3cf",
  "relations-empty/generate/prior0/samplestrue": "086f67dcc61db50b",
  "relations-empty/generate/prior2/samplesfalse": "034a186eedc56e60",
  "relations-empty/generate/prior2/samplestrue": "5a979d532e0c5ab2",
  "relations-empty/repair/prior0/samplesfalse": "c33034a53780e565",
  "relations-empty/repair/prior0/samplestrue": "4e6a276a7acf492b",
  "relations-empty/repair/prior2/samplesfalse": "86510506296e9243",
  "relations-empty/repair/prior2/samplestrue": "dc45590666149837",
  "relations-empty/edit/prior0/samplesfalse": "4ee4e7f925b72791",
  "relations-empty/edit/prior0/samplestrue": "9ff3bbb1238df1fc",
  "relations-empty/edit/prior2/samplesfalse": "b3ba4cf7b571ac80",
  "relations-empty/edit/prior2/samplestrue": "f809ad6e75677181",
  "relations-empty/edit-repair/prior0/samplesfalse": "0ae28a9534d81cfa",
  "relations-empty/edit-repair/prior0/samplestrue": "e893a344e73fb331",
  "relations-empty/edit-repair/prior2/samplesfalse": "b2f6776aaadc7da4",
  "relations-empty/edit-repair/prior2/samplestrue": "521e517ac77d8699",
  "relations-empty/chat/prior0/samplesfalse": "1edcc70f99de8046",
  "relations-empty/chat/prior0/samplestrue": "bc46e40af883829c",
  "relations-empty/chat/prior2/samplesfalse": "5104d93785114e6c",
  "relations-empty/chat/prior2/samplestrue": "541f9d4f9f8332e8",
  "relations-empty/chat-scoped/prior0/samplesfalse": "420635477c82d9b0",
  "relations-empty/chat-scoped/prior0/samplestrue": "71275efd0b35ec2f",
  "relations-empty/chat-scoped/prior2/samplesfalse": "2b9d72db46cf9b35",
  "relations-empty/chat-scoped/prior2/samplestrue": "babbe8a0186544f5",
  "relations-empty/chat-repair/prior0/samplesfalse": "8d5cd2046bcfc8c2",
  "relations-empty/chat-repair/prior0/samplestrue": "dcbd9a4bf8441b89",
  "relations-empty/chat-repair/prior2/samplesfalse": "e03d4abe1a9feb13",
  "relations-empty/chat-repair/prior2/samplestrue": "f264cfc588902ee1",
  "relation-cut/generate/prior0/samplesfalse": "54c701d0bc295814",
  "relation-cut/generate/prior0/samplestrue": "54c701d0bc295814",
  "relation-cut/generate/prior2/samplesfalse": "8542eb8e0ff56e12",
  "relation-cut/generate/prior2/samplestrue": "8542eb8e0ff56e12",
  "relation-cut/repair/prior0/samplesfalse": "8c5967496a98ae69",
  "relation-cut/repair/prior0/samplestrue": "8c5967496a98ae69",
  "relation-cut/repair/prior2/samplesfalse": "6335f335b92f6f1c",
  "relation-cut/repair/prior2/samplestrue": "6335f335b92f6f1c",
  "relation-cut/edit/prior0/samplesfalse": "3ec1d9c5c2a7b32a",
  "relation-cut/edit/prior0/samplestrue": "3ec1d9c5c2a7b32a",
  "relation-cut/edit/prior2/samplesfalse": "e665e9731ea1ca3a",
  "relation-cut/edit/prior2/samplestrue": "e665e9731ea1ca3a",
  "relation-cut/edit-repair/prior0/samplesfalse": "22225a35f179ab97",
  "relation-cut/edit-repair/prior0/samplestrue": "22225a35f179ab97",
  "relation-cut/edit-repair/prior2/samplesfalse": "5e29ca0c6f62459f",
  "relation-cut/edit-repair/prior2/samplestrue": "5e29ca0c6f62459f",
  "relation-cut/chat/prior0/samplesfalse": "45f872846021a535",
  "relation-cut/chat/prior0/samplestrue": "45f872846021a535",
  "relation-cut/chat/prior2/samplesfalse": "b8ffd820e14adf0b",
  "relation-cut/chat/prior2/samplestrue": "b8ffd820e14adf0b",
  "relation-cut/chat-scoped/prior0/samplesfalse": "74269ffde73e9b6a",
  "relation-cut/chat-scoped/prior0/samplestrue": "74269ffde73e9b6a",
  "relation-cut/chat-scoped/prior2/samplesfalse": "b3e0a3b2287658bf",
  "relation-cut/chat-scoped/prior2/samplestrue": "b3e0a3b2287658bf",
  "relation-cut/chat-repair/prior0/samplesfalse": "13606d833a6f0116",
  "relation-cut/chat-repair/prior0/samplestrue": "13606d833a6f0116",
  "relation-cut/chat-repair/prior2/samplesfalse": "68bcec786d75cab9",
  "relation-cut/chat-repair/prior2/samplestrue": "68bcec786d75cab9",
};

describe("the prompts of the schemas with no relation are unchanged", () => {
  const rows = Object.keys(SCHEMAS).flatMap((s) => Object.keys(KINDS).flatMap((k) => [0, 2].flatMap((p) => [false, true].map((x) => `${s}/${k}/prior${p}/samples${x}`))));
  it.each(rows)("%s", (row) => {
    const [s, k, p, x] = row.split("/") as [string, string, string, string];
    expect(hash(build(s, k, Number(p.slice(5)), x === "samplestrue"))).toBe(RECORDED[row]);
  });
  it("the table of recorded hashes is complete", () => {
    expect(Object.keys(RECORDED).sort()).toEqual([...rows].sort());
  });
});
