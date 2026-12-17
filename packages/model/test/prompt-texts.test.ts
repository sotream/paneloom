import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { buildPrompt, describeCatalog, type BuildPromptInput, type SchemaInput } from "../src/index.js";
import { ASK_LINES, SNAPSHOT_LINE, CHAT_DECIDE, CHAT_SIZE_LINE, CHAT_MUST, CHAT_GENRE_EXAMPLE, CHAT_HISTORY_ANSWER, CHAT_MISSING, CHAT_NO_QUESTION, CHAT_WORDS, CLARIFY_LINE, CHAT_CLARIFY_LINE, FILTER_ONLY_LINE, CHAT_FILTER_ONLY_LINE, FORECAST_LINE, CHAT_FORECAST_LINE, JOIN_LINES, NO_QUESTION_EDIT, NO_QUESTION_GENERATE, SIGNAL_LINES, TABLE_LINES, VIEW_LINE, POLARITY_LINE, FILTER_LINE, expectedSystem, MERGED_LINES, type Shape } from "./prompt-lines.js";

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
  "generate/plain/prior0": "045e3b8b1aac6fec",
  "generate/plain/prior2": "a83a744b70e8b2a6",
  "generate/relations/prior0": "848c0799683e40f6",
  "generate/relations/prior2": "a6fdcc6589cf6ac9",
  "generate/checks/prior0": "c73ed9ccdc6f05c2",
  "generate/checks/prior2": "6b54d05836adb3fb",
  "generate/both/prior0": "68240e85fca5bccb",
  "generate/both/prior2": "fc8907dc4161ea41",
  "repair/plain/prior0": "26ea839874848ce4",
  "repair/plain/prior2": "a83a744b70e8b2a6",
  "repair/relations/prior0": "92f258f2a34e176b",
  "repair/relations/prior2": "a6fdcc6589cf6ac9",
  "repair/checks/prior0": "92f9495f31313db4",
  "repair/checks/prior2": "6b54d05836adb3fb",
  "repair/both/prior0": "6982d3147ac9b367",
  "repair/both/prior2": "fc8907dc4161ea41",
  "edit/plain/prior0": "64144c2bf1ea8518",
  "edit/plain/prior2": "f4f458116f73737c",
  "edit/relations/prior0": "74515cbcd554ee97",
  "edit/relations/prior2": "e741e3ccea1fabee",
  "edit/checks/prior0": "ded15aeda79a60ae",
  "edit/checks/prior2": "55a6d5d995a9e3f9",
  "edit/both/prior0": "ef1932d73611043a",
  "edit/both/prior2": "fc7ab384c2e0dfb9",
  "edit-repair/plain/prior0": "7bee5bc2303c63d5",
  "edit-repair/plain/prior2": "f4f458116f73737c",
  "edit-repair/relations/prior0": "c7a41a9c0603c9f2",
  "edit-repair/relations/prior2": "e741e3ccea1fabee",
  "edit-repair/checks/prior0": "3b6f351e84d6fb72",
  "edit-repair/checks/prior2": "55a6d5d995a9e3f9",
  "edit-repair/both/prior0": "86780ae58f1eaa60",
  "edit-repair/both/prior2": "fc7ab384c2e0dfb9",
  "chat/plain/prior0": "45a0095f3c0e7870",
  "chat/plain/prior2": "0ee362bac1c6001a",
  "chat/relations/prior0": "6460cef5cf9995c7",
  "chat/relations/prior2": "58a0caa362accf8e",
  "chat/checks/prior0": "5e52fe4256e6a457",
  "chat/checks/prior2": "caa7fb790d21acc8",
  "chat/both/prior0": "2f5effa65eca0dec",
  "chat/both/prior2": "d9158d9f7c7c4101",
  "chat-scoped/plain/prior0": "7e1071b7e59e83df",
  "chat-scoped/plain/prior2": "3c9f3c63b49c025d",
  "chat-scoped/relations/prior0": "5bdec85dfa626b94",
  "chat-scoped/relations/prior2": "f222435aaa10d5ff",
  "chat-scoped/checks/prior0": "25065450f50744f2",
  "chat-scoped/checks/prior2": "e83949ee4dc4b854",
  "chat-scoped/both/prior0": "a53411905236596f",
  "chat-scoped/both/prior2": "e303e4ecb352cffd",
  "chat-repair/plain/prior0": "5bb9caadd323d19e",
  "chat-repair/plain/prior2": "0ee362bac1c6001a",
  "chat-repair/relations/prior0": "d2e9f050180452be",
  "chat-repair/relations/prior2": "58a0caa362accf8e",
  "chat-repair/checks/prior0": "7bb33bd1e43bb8ee",
  "chat-repair/checks/prior2": "caa7fb790d21acc8",
  "chat-repair/both/prior0": "175360ad2c27a09c",
  "chat-repair/both/prior2": "d9158d9f7c7c4101",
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
      once(t, [...MERGED_LINES, SNAPSHOT_LINE, VIEW_LINE, POLARITY_LINE, FILTER_LINE, ...TABLE_LINES, CLARIFY_LINE, FORECAST_LINE, FILTER_ONLY_LINE]);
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
      once(t, [...MERGED_LINES, SNAPSHOT_LINE, VIEW_LINE, POLARITY_LINE, FILTER_LINE, ...TABLE_LINES, CHAT_DECIDE, CHAT_CLARIFY_LINE, CHAT_SIZE_LINE, CHAT_MISSING, CHAT_GENRE_EXAMPLE, CHAT_MUST, CHAT_WORDS, CHAT_HISTORY_ANSWER, CHAT_FORECAST_LINE, CHAT_FILTER_ONLY_LINE]);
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
  it("the merged lines and their example: a plant domain, no dataset word", () => words(MERGED_LINES.join("\n"), ["ticket", "status", "city", "kyiv", "market", "order", "helpdesk", "shop", "crm", "brand"]));
  it("the snapshot line and its example: a library, no seed table or column", () =>
    words(SNAPSHOT_LINE, ["mrr", "paying", "signup", "revenue", "balance", "region", "plan", "channel", "saas", "order", "ticket", "city", "lead", "metric", "daily_"]));
  it("the snapshot line comes after the merged lines and before the signal lines", () => {
    const t = system("generate", "checks", 0);
    expect(t.indexOf(MERGED_LINES[1]!)).toBeLessThan(t.indexOf(SNAPSHOT_LINE));
    expect(t.indexOf(SNAPSHOT_LINE)).toBeLessThan(t.indexOf(SIGNAL_LINES[0]!));
  });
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
/** The lengths after value-rules-in-prompt (plain, relations, data checks, both): each is 1 010 characters longer than after dashboard-name-once and widget-rows (the data line, the key line and their two separators). */
const AFTER: Record<Shape, { allowed: number[]; none: number[] }> = {
  generate: { allowed: [10889, 12591, 12212, 13914], none: [8121, 9823, 9444, 11146] },
  repair: { allowed: [9553, 11255, 10876, 12578], none: [8121, 9823, 9444, 11146] },
  edit: { allowed: [10872, 12574, 12195, 13897], none: [8113, 9815, 9436, 11138] },
  "edit-repair": { allowed: [9536, 11238, 10859, 12561], none: [8113, 9815, 9436, 11138] },
  chat: { allowed: [13716, 15448, 15039, 16771], none: [9583, 11315, 10906, 12638] },
  "chat-scoped": { allowed: [13421, 15153, 14744, 16476], none: [9288, 11020, 10611, 12343] },
  "chat-repair": { allowed: [12380, 14112, 13703, 15435], none: [9583, 11315, 10906, 12638] },
};
/** The lengths after snapshot-measures (plain, relations, data checks, both): each is 844 characters longer than after value-rules-in-prompt (the snapshot line and its separator). */
const SNAPSHOT: Record<Shape, { allowed: number[]; none: number[] }> = {
  generate: { allowed: [11733, 13435, 13056, 14758], none: [8965, 10667, 10288, 11990] },
  repair: { allowed: [10397, 12099, 11720, 13422], none: [8965, 10667, 10288, 11990] },
  edit: { allowed: [11716, 13418, 13039, 14741], none: [8957, 10659, 10280, 11982] },
  "edit-repair": { allowed: [10380, 12082, 11703, 13405], none: [8957, 10659, 10280, 11982] },
  chat: { allowed: [14560, 16292, 15883, 17615], none: [10427, 12159, 11750, 13482] },
  "chat-scoped": { allowed: [14265, 15997, 15588, 17320], none: [10132, 11864, 11455, 13187] },
  "chat-repair": { allowed: [13224, 14956, 14547, 16279], none: [10427, 12159, 11750, 13482] },
};
/** The lengths after dashboard-name-once, before value-rules-in-prompt (plain, relations, data checks, both): each is 330 characters longer than after filter-line-scope (the catalog description, 2 941 to 3 271); the unscoped chat and chat-repair rows are 98 longer again (the title sentence). */
const NAME_ONCE: Record<Shape, { allowed: number[]; none: number[] }> = {
  generate: { allowed: [9879, 11581, 11202, 12904], none: [7111, 8813, 8434, 10136] },
  repair: { allowed: [8543, 10245, 9866, 11568], none: [7111, 8813, 8434, 10136] },
  edit: { allowed: [9862, 11564, 11185, 12887], none: [7103, 8805, 8426, 10128] },
  "edit-repair": { allowed: [8526, 10228, 9849, 11551], none: [7103, 8805, 8426, 10128] },
  chat: { allowed: [12706, 14438, 14029, 15761], none: [8573, 10305, 9896, 11628] },
  "chat-scoped": { allowed: [12411, 14143, 13734, 15466], none: [8278, 10010, 9601, 11333] },
  "chat-repair": { allowed: [11370, 13102, 12693, 14425], none: [8573, 10305, 9896, 11628] },
};
/** The same lengths after filter-line-scope, before widget-rows. */
const SCOPE: Record<Shape, { allowed: number[]; none: number[] }> = {
  generate: { allowed: [9549, 11251, 10872, 12574], none: [6781, 8483, 8104, 9806] },
  repair: { allowed: [8213, 9915, 9536, 11238], none: [6781, 8483, 8104, 9806] },
  edit: { allowed: [9532, 11234, 10855, 12557], none: [6773, 8475, 8096, 9798] },
  "edit-repair": { allowed: [8196, 9898, 9519, 11221], none: [6773, 8475, 8096, 9798] },
  chat: { allowed: [12278, 14010, 13601, 15333], none: [8145, 9877, 9468, 11200] },
  "chat-scoped": { allowed: [12081, 13813, 13404, 15136], none: [7948, 9680, 9271, 11003] },
  "chat-repair": { allowed: [10942, 12674, 12265, 13997], none: [8145, 9877, 9468, 11200] },
};
const at = (table: typeof AFTER, s: Shape, f: string, p: number) => table[s][p < 2 ? "allowed" : "none"][Object.keys(FAMILIES).indexOf(f)]!;
describe("every system message is within 103 % of its length before prompt-diet (prompt-builder, Size bounds of snapshot-measures: the bound moved from 93.5 % to 103 %, no text was cut)", () => {
  it.each(ROWS)("%s / %s / prior %d", (s, f, p) => {
    expect(system(s, f, p).length).toBe(at(SNAPSHOT, s, f, p));
    expect(system(s, f, p).length).toBeLessThanOrEqual(at(BEFORE, s, f, p) * 1.03);
  });
  it("the bound is the lowest whole percent that holds: 102 % does not", () => {
    expect(ROWS.some(([s, f, p]) => system(s, f, p).length > at(BEFORE, s, f, p) * 1.02)).toBe(true);
  });
  it.each(ROWS)("%s / %s / prior %d: exactly the one line (844 characters) longer than after value-rules-in-prompt, which was the two lines longer than after dashboard-name-once", (s, f, p) => {
    expect(at(SNAPSHOT, s, f, p) - at(AFTER, s, f, p)).toBe(SNAPSHOT_LINE.length + 1);
    expect(at(AFTER, s, f, p) - at(NAME_ONCE, s, f, p)).toBe(MERGED_LINES.join("\n").length + 1);
    expect(at(AFTER, s, f, p) - at(SCOPE, s, f, p)).toBe((s === "chat" || s === "chat-repair" ? 428 : 330) + 1010);
  });
  it("the measured lengths with a question allowed: generate plain 11 733, scoped chat plain 14 265", () => {
    expect(system("generate", "plain", 0).length).toBe(11733);
    expect(system("chat-scoped", "plain", 0).length).toBe(14265);
    expect(describeCatalog()).toHaveLength(3271);
  });
});

describe("ids (prompt-builder, Prompt versions of the shortened text)", () => {
  const KINDS = ["generate", "repair", "edit", "edit-repair", "chat", "chat-repair"] as const;
  const ids = (prior: number) => Object.keys(FAMILIES).map((f) => KINDS.map((k) => build(k, f, prior)));
  it("with a question allowed (0 and 1 earlier clarifications)", () => {
    for (const prior of [0, 1]) {
      const got = ids(prior);
      expect(got.map((r) => r.map((b) => b.id))).toEqual([183, 184, 185, 186].map((v) => KINDS.map((k) => `${k}@${k.startsWith("chat") ? v + 2 : v}`)));
      expect(got.flat().every((b) => b.clarificationAllowed)).toBe(true);
    }
  });
  it("with no question allowed", () => {
    const got = ids(2);
    expect(got.map((r) => r.map((b) => b.id))).toEqual([179, 180, 181, 182].map((v) => KINDS.map((k) => `${k}@${k.startsWith("chat") ? v + 2 : v}`)));
    expect(got.flat().some((b) => b.clarificationAllowed)).toBe(false);
  });
});
