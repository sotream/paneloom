import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { buildPrompt, describeCatalog, type BuildPromptInput, type SchemaInput } from "../src/index.js";
import { ASK_LINES, CHAT_DECIDE, CHAT_SIZE_LINE, CHAT_MUST, CHAT_GENRE_EXAMPLE, CHAT_HISTORY_ANSWER, CHAT_MISSING, CHAT_NO_QUESTION, CHAT_WORDS, CLARIFY_LINE, CHAT_CLARIFY_LINE, FILTER_ONLY_LINE, CHAT_FILTER_ONLY_LINE, FORECAST_LINE, CHAT_FORECAST_LINE, JOIN_LINES, NO_QUESTION_EDIT, NO_QUESTION_GENERATE, SIGNAL_LINES, TABLE_LINES, VIEW_LINE, POLARITY_LINE, FILTER_LINE, expectedSystem, type Shape } from "./prompt-lines.js";

/** prompt-diet: the system messages of the six kinds and the scoped chat turn, for the four families and 0 or 2 earlier clarifications. */
const PLAIN: SchemaInput = { tables: [{ name: "t", columns: [{ name: "a", type: "number" }] }, { name: "u", columns: [{ name: "b", type: "text" }] }] };
const FAMILIES: Record<string, SchemaInput> = {
  plain: PLAIN,
  relations: { ...PLAIN, relations: [{ name: "t_u_fk", from: "t", to: "u" }] },
  checks: { tables: [{ ...PLAIN.tables[0]!, rows: 5 }, PLAIN.tables[1]!] },
  both: { tables: [{ ...PLAIN.tables[0]!, rows: 5 }, PLAIN.tables[1]!], relations: [{ name: "t_u_fk", from: "t", to: "u" }] },
};
const widget = { id: "w1", component: "BarChart", props: { title: "x" }, query: { source: "s", table: "t", measures: [], dimensions: [], filters: [], orderBy: [], limit: 10 }, layout: { col: 0, row: 0, w: 4, h: 3 }, confidence: 0.9 };
const repair = { previousOutput: "{}", issues: [] };
const SHAPES: Record<Shape, Partial<BuildPromptInput>> = {
  generate: { kind: "generate", request: "x" },
  repair: { kind: "repair", request: "x", ...repair },
  edit: { kind: "edit", instruction: "x", widget, others: [] },
  "edit-repair": { kind: "edit-repair", instruction: "x", widget, others: [], ...repair },
  chat: { kind: "chat", request: "x", history: [], dashboardTitle: "D", widgets: [] },
  "chat-scoped": { kind: "chat", request: "x", history: [], widget, others: [] },
  "chat-repair": { kind: "chat-repair", request: "x", history: [], dashboardTitle: "D", widgets: [], ...repair },
};
const build = (shape: Shape, family: string, prior: number) =>
  buildPrompt({ ...SHAPES[shape], schema: FAMILIES[family]!, source: "s", priorClarifications: prior } as BuildPromptInput);
const system = (shape: Shape, family: string, prior: number): string => build(shape, family, prior).messages[0]!.content;
const hash = (s: string): string => createHash("sha256").update(s).digest("hex").slice(0, 16);
const count = (text: string, sub: string): number => text.split(sub).length - 1;
const ROWS = (Object.keys(SHAPES) as Shape[]).flatMap((s) => Object.keys(FAMILIES).flatMap((f) => [0, 2].map((p) => [s, f, p] as const)));
const key = (s: string, f: string, p: number) => `${s}/${f}/prior${p}`;

/** Hashes of the system messages (first 16 hex digits of sha256); a change of any line shows up here. */
const RECORDED: Record<string, string> = {
  "generate/plain/prior0": "28d1a645eac77de5",
  "generate/plain/prior2": "a802109c9462335f",
  "generate/relations/prior0": "97da58e8db4d0749",
  "generate/relations/prior2": "6c5b141836f61f18",
  "generate/checks/prior0": "3965e4536877d76c",
  "generate/checks/prior2": "7869c81bcfced17b",
  "generate/both/prior0": "99de979c9dafeb2c",
  "generate/both/prior2": "d2b777571edff9e3",
  "repair/plain/prior0": "5f59c05f779ff341",
  "repair/plain/prior2": "a802109c9462335f",
  "repair/relations/prior0": "9b5bd87dd789ddf1",
  "repair/relations/prior2": "6c5b141836f61f18",
  "repair/checks/prior0": "7e27b6d9112e56ed",
  "repair/checks/prior2": "7869c81bcfced17b",
  "repair/both/prior0": "29f6a6a40c1bd1b3",
  "repair/both/prior2": "d2b777571edff9e3",
  "edit/plain/prior0": "a18daa4e6939e7cc",
  "edit/plain/prior2": "8a56b1a138ad4c1f",
  "edit/relations/prior0": "b7dc319070335d73",
  "edit/relations/prior2": "a3dade2ee9bf901b",
  "edit/checks/prior0": "2b3b5347902bd61d",
  "edit/checks/prior2": "2bdca66b4cf97d48",
  "edit/both/prior0": "63d44f8d174abcbe",
  "edit/both/prior2": "db01e90b4ba97afa",
  "edit-repair/plain/prior0": "17419c578a71efd6",
  "edit-repair/plain/prior2": "8a56b1a138ad4c1f",
  "edit-repair/relations/prior0": "3a38380a5a1fade7",
  "edit-repair/relations/prior2": "a3dade2ee9bf901b",
  "edit-repair/checks/prior0": "c5591f97b314e71b",
  "edit-repair/checks/prior2": "2bdca66b4cf97d48",
  "edit-repair/both/prior0": "207cc20455e0cdf8",
  "edit-repair/both/prior2": "db01e90b4ba97afa",
  "chat/plain/prior0": "5414a5543efd59c0",
  "chat/plain/prior2": "236daddb265694a5",
  "chat/relations/prior0": "f31060c21fa79fb5",
  "chat/relations/prior2": "ad9b824c4b948371",
  "chat/checks/prior0": "e6bcbf98bd462c1b",
  "chat/checks/prior2": "cf3a70e62b54be18",
  "chat/both/prior0": "e1941327faadcf6c",
  "chat/both/prior2": "e705aa2c44136d89",
  "chat-scoped/plain/prior0": "7287d1635b175a9c",
  "chat-scoped/plain/prior2": "49477979ab351519",
  "chat-scoped/relations/prior0": "0e9fa606e23f7aef",
  "chat-scoped/relations/prior2": "c210b6c9b24f403a",
  "chat-scoped/checks/prior0": "95078a6e8cc37df1",
  "chat-scoped/checks/prior2": "bb7293568ae4f21e",
  "chat-scoped/both/prior0": "1f7d103becf08636",
  "chat-scoped/both/prior2": "4f64fc1b9855c150",
  "chat-repair/plain/prior0": "669660cba67d8043",
  "chat-repair/plain/prior2": "236daddb265694a5",
  "chat-repair/relations/prior0": "61eb184c9bde29a6",
  "chat-repair/relations/prior2": "ad9b824c4b948371",
  "chat-repair/checks/prior0": "8a2ee4cfd5261550",
  "chat-repair/checks/prior2": "cf3a70e62b54be18",
  "chat-repair/both/prior0": "1cf19ea1a000beff",
  "chat-repair/both/prior2": "e705aa2c44136d89",
};

describe("the system messages (model-prompt, The shortened system text)", () => {
  it.each(ROWS)("%s / %s / prior %d: word for word", (s, f, p) => {
    expect(system(s, f, p)).toBe(expectedSystem(s, f === "relations" || f === "both", f === "checks" || f === "both", p < 2, describeCatalog()));
  });
  it.each(ROWS)("%s / %s / prior %d: recorded hash", (s, f, p) => {
    const h = hash(system(s, f, p));
    if (process.env["RECORD"]) console.log(`RECORD  ${JSON.stringify(key(s, f, p))}: ${JSON.stringify(h)},`);
    else expect(h).toBe(RECORDED[key(s, f, p)]);
  });
  it("the hash table has exactly the 56 rows", () => {
    expect(Object.keys(RECORDED).sort()).toEqual(ROWS.map(([s, f, p]) => key(s, f, p)).sort());
    expect(ROWS).toHaveLength(56);
  });
});

describe("the rules are still there", () => {
  const once = (text: string, lines: string[]) => { for (const l of lines) expect(count(text, l), l).toBe(1); };
  it.each(Object.keys(FAMILIES))("generate, edit and their repairs (%s)", (f) => {
    for (const s of ["generate", "repair", "edit", "edit-repair"] as const) {
      const t = system(s, f, 0);
      once(t, [VIEW_LINE, POLARITY_LINE, FILTER_LINE, ...TABLE_LINES, CLARIFY_LINE, FORECAST_LINE, FILTER_ONLY_LINE]);
      expect(t).toContain("Example from another domain: delivery time is lower_is_better");
      expect(t).toContain('"question": <at most 200 characters>');
      expect(t).toContain("of at most 80 characters");
      expect(t.indexOf(FILTER_ONLY_LINE)).toBe(t.indexOf(FORECAST_LINE) + FORECAST_LINE.length + 1);
      for (const l of ASK_LINES) expect(count(t, l), `${s} ${l}`).toBe(s.endsWith("repair") ? 0 : 1);
      for (const l of JOIN_LINES) expect(count(t, l)).toBe(f === "relations" || f === "both" ? 1 : 0);
      for (const l of SIGNAL_LINES) expect(count(t, l)).toBe(f === "checks" || f === "both" ? 1 : 0);
    }
  });
  it.each(Object.keys(FAMILIES))("chat, scoped chat and chat-repair (%s)", (f) => {
    for (const s of ["chat", "chat-scoped", "chat-repair"] as const) {
      const t = system(s, f, 0);
      once(t, [VIEW_LINE, POLARITY_LINE, FILTER_LINE, ...TABLE_LINES, CHAT_DECIDE, CHAT_CLARIFY_LINE, CHAT_SIZE_LINE, CHAT_MISSING, CHAT_GENRE_EXAMPLE, CHAT_MUST, CHAT_WORDS, CHAT_HISTORY_ANSWER, CHAT_FORECAST_LINE, CHAT_FILTER_ONLY_LINE]);
      expect(t).toContain('{ "clarification": { "question": "There is no genre column. Which one do you want?", "options": ["Language", "Branch"] } }');
      expect(t).toContain('MUST be a "clarification"');
      expect(t.indexOf(CHAT_FILTER_ONLY_LINE)).toBe(t.indexOf(CHAT_FORECAST_LINE) + CHAT_FORECAST_LINE.length + 1);
      expect(count(t, "never answer with the widget alone")).toBe(s === "chat-scoped" ? 1 : 0);
      for (const l of ASK_LINES) expect(count(t, l)).toBe(s === "chat-repair" ? 0 : 1);
      for (const l of JOIN_LINES) expect(count(t, l)).toBe(f === "relations" || f === "both" ? 1 : 0);
      for (const l of SIGNAL_LINES) expect(count(t, l)).toBe(f === "checks" || f === "both" ? 1 : 0);
    }
  });
});

describe("no question allowed", () => {
  it.each(ROWS.filter(([, , p]) => p === 2))("%s / %s: no question line, the Do not ask line last before the catalog", (s, f) => {
    const t = system(s, f, 2);
    expect(t).not.toContain("clarification");
    for (const l of [...ASK_LINES, CLARIFY_LINE, FORECAST_LINE, FILTER_ONLY_LINE, CHAT_DECIDE, CHAT_CLARIFY_LINE, CHAT_SIZE_LINE, CHAT_MISSING, CHAT_GENRE_EXAMPLE, CHAT_MUST, CHAT_WORDS, CHAT_HISTORY_ANSWER, CHAT_FORECAST_LINE, CHAT_FILTER_ONLY_LINE]) expect(t).not.toContain(l);
    const last = s.startsWith("chat") ? CHAT_NO_QUESTION : s.startsWith("edit") ? NO_QUESTION_EDIT : NO_QUESTION_GENERATE;
    expect(count(t, last)).toBe(1);
    expect(t).toContain(`${last}\n\n${describeCatalog()}`);
    expect(t.endsWith(describeCatalog())).toBe(true);
  });
});

describe("named nothing of a seed", () => {
  const words = (text: string, list: string[]) => { for (const w of list) expect(text.toLowerCase(), w).not.toContain(w); };
  it("the ask lines and their example", () => words(ASK_LINES.join("\n"), ["metric", "host", "cpu", "memory", "disk", "lead", "customer", "lifetime", "stage", "infra", "crm", "helpdesk"]));
  it("the view, delta, records, table-example and clarification lines", () =>
    words([VIEW_LINE, ...TABLE_LINES, CLARIFY_LINE, CHAT_CLARIFY_LINE].join("\n"), ["lead", "stage", "created_at", "amount", "recent", "carrier", "shipment", "rpt_", "web_orders", "crm", "erp", "enterprise", "shop"]));
  it.each(ROWS)("%s / %s / prior %d: the whole message", (s, f, p) => words(system(s, f, p), ["ticket", "resolution", "helpdesk", "shop", "crm", "infra"]));
});

/** The lengths of the same inputs before prompt-diet (generate@19..26, chat@17..24 on main at f3e2aeb2; design, Context): plain, relations, data checks, both. */
const BEFORE: Record<Shape, { allowed: number[]; none: number[] }> = {
  generate: { allowed: [11743, 13918, 13446, 15621], none: [8725, 10900, 10428, 12603] },
  repair: { allowed: [10238, 12413, 11941, 14116], none: [8725, 10900, 10428, 12603] },
  edit: { allowed: [11741, 13916, 13444, 15619], none: [8732, 10907, 10435, 12610] },
  "edit-repair": { allowed: [10236, 12411, 11939, 14114], none: [8732, 10907, 10435, 12610] },
  chat: { allowed: [15136, 17374, 16839, 19077], none: [10520, 12758, 12223, 14461] },
  "chat-scoped": { allowed: [14855, 17093, 16558, 18796], none: [10239, 12477, 11942, 14180] },
  "chat-repair": { allowed: [13631, 15869, 15334, 17572], none: [10520, 12758, 12223, 14461] },
};
describe("every system message is shorter: generate, edit and their repairs at least 20 %, the chat kinds at least 18 %", () => {
  it.each(ROWS)("%s / %s / prior %d", (s, f, p) => {
    const before = BEFORE[s][p < 2 ? "allowed" : "none"][Object.keys(FAMILIES).indexOf(f)]!;
    expect(system(s, f, p).length).toBeLessThanOrEqual(before * (s.startsWith("chat") ? 0.82 : 0.80));
  });
  it("the measured lengths of generate and chat with a question allowed", () => {
    expect(Object.keys(FAMILIES).map((f) => system("generate", f, 0).length)).toEqual([9284, 10986, 10607, 12309]);
    expect(Object.keys(FAMILIES).map((f) => system("chat", f, 0).length)).toEqual([12300, 14032, 13623, 15355]);
  });
});

describe("ids (prompt-builder, Prompt versions of the shortened text)", () => {
  const KINDS = ["generate", "repair", "edit", "edit-repair", "chat", "chat-repair"] as const;
  const ids = (prior: number) => Object.keys(FAMILIES).map((f) => KINDS.map((k) => build(k, f, prior)));
  it("with a question allowed (0 and 1 earlier clarifications)", () => {
    for (const prior of [0, 1]) {
      const got = ids(prior);
      expect(got.map((r) => r.map((b) => b.id))).toEqual([95, 96, 97, 98].map((v) => KINDS.map((k) => `${k}@${k.startsWith("chat") ? v - 2 : v}`)));
      expect(got.flat().every((b) => b.clarificationAllowed)).toBe(true);
    }
  });
  it("with no question allowed", () => {
    const got = ids(2);
    expect(got.map((r) => r.map((b) => b.id))).toEqual([91, 92, 93, 94].map((v) => KINDS.map((k) => `${k}@${k.startsWith("chat") ? v - 2 : v}`)));
    expect(got.flat().some((b) => b.clarificationAllowed)).toBe(false);
  });
});
