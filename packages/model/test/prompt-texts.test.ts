import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { buildPrompt, describeCatalog, type BuildPromptInput, type SchemaInput } from "../src/index.js";
import { ASK_LINES, CHAT_DECIDE, CHAT_SIZE_LINE, CHAT_MUST, CHAT_GENRE_EXAMPLE, CHAT_HISTORY_ANSWER, CHAT_MISSING, CHAT_NO_QUESTION, CHAT_WORDS, CLARIFY_LINE, CHAT_CLARIFY_LINE, FILTER_ONLY_LINE, CHAT_FILTER_ONLY_LINE, FORECAST_LINE, CHAT_FORECAST_LINE, JOIN_LINES, NO_QUESTION_EDIT, NO_QUESTION_GENERATE, SIGNAL_LINES, TABLE_LINES, VIEW_LINE, POLARITY_LINE, FILTER_LINE, expectedSystem, MERGED_LINES, type Shape } from "./prompt-lines.js";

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
  "generate/plain/prior0": "af0a42508ad814d1",
  "generate/plain/prior2": "d51553b7a1d3f3a9",
  "generate/relations/prior0": "c68da0d8696cb847",
  "generate/relations/prior2": "e6d79c064a6a5297",
  "generate/checks/prior0": "01c424b4947fde87",
  "generate/checks/prior2": "95a6224c30740f13",
  "generate/both/prior0": "5cd88aa4d8f91bc5",
  "generate/both/prior2": "d716ba3b19b9fb26",
  "repair/plain/prior0": "92ed24bb3343fa7b",
  "repair/plain/prior2": "d51553b7a1d3f3a9",
  "repair/relations/prior0": "1b361f99e58f52d2",
  "repair/relations/prior2": "e6d79c064a6a5297",
  "repair/checks/prior0": "c33d38f9ae82d7d9",
  "repair/checks/prior2": "95a6224c30740f13",
  "repair/both/prior0": "71e77edf6650e01f",
  "repair/both/prior2": "d716ba3b19b9fb26",
  "edit/plain/prior0": "0ecc25d254735fce",
  "edit/plain/prior2": "678bf204d6c8fe68",
  "edit/relations/prior0": "fbd52ea6c448f05b",
  "edit/relations/prior2": "cc7f967b8f01bc58",
  "edit/checks/prior0": "e2111439a76d99a4",
  "edit/checks/prior2": "a0daaddfad2e4742",
  "edit/both/prior0": "71f7862874bd9ad4",
  "edit/both/prior2": "5c0a31ff482cbae8",
  "edit-repair/plain/prior0": "1bc913a1cd13147c",
  "edit-repair/plain/prior2": "678bf204d6c8fe68",
  "edit-repair/relations/prior0": "12d38b0742bd5547",
  "edit-repair/relations/prior2": "cc7f967b8f01bc58",
  "edit-repair/checks/prior0": "4e662636e467f82b",
  "edit-repair/checks/prior2": "a0daaddfad2e4742",
  "edit-repair/both/prior0": "83c54a0ba3102d10",
  "edit-repair/both/prior2": "5c0a31ff482cbae8",
  "chat/plain/prior0": "bbfd6c2b6bd04bf8",
  "chat/plain/prior2": "95436183912e6632",
  "chat/relations/prior0": "7a2c83e9e476250c",
  "chat/relations/prior2": "2a4fc68abf9c0ae9",
  "chat/checks/prior0": "42abad17e7239d9f",
  "chat/checks/prior2": "21c8a6147b897247",
  "chat/both/prior0": "26093856f035223f",
  "chat/both/prior2": "a520b4c2849c9c21",
  "chat-scoped/plain/prior0": "aa6d7d89785f8775",
  "chat-scoped/plain/prior2": "0699142d4f9b5bce",
  "chat-scoped/relations/prior0": "733941913662dd7c",
  "chat-scoped/relations/prior2": "1874d057e3cdccbd",
  "chat-scoped/checks/prior0": "e2bf753545cc7a96",
  "chat-scoped/checks/prior2": "82ffe1460602c67d",
  "chat-scoped/both/prior0": "7a33c9d86520d4f0",
  "chat-scoped/both/prior2": "ee88071e5a4c3235",
  "chat-repair/plain/prior0": "10d34b18329c82cd",
  "chat-repair/plain/prior2": "95436183912e6632",
  "chat-repair/relations/prior0": "42f2daea890dfed5",
  "chat-repair/relations/prior2": "2a4fc68abf9c0ae9",
  "chat-repair/checks/prior0": "9044151caea1d939",
  "chat-repair/checks/prior2": "21c8a6147b897247",
  "chat-repair/both/prior0": "28f028c35c69e340",
  "chat-repair/both/prior2": "a520b4c2849c9c21",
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
      once(t, [...MERGED_LINES, VIEW_LINE, POLARITY_LINE, FILTER_LINE, ...TABLE_LINES, CLARIFY_LINE, FORECAST_LINE, FILTER_ONLY_LINE]);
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
      once(t, [...MERGED_LINES, VIEW_LINE, POLARITY_LINE, FILTER_LINE, ...TABLE_LINES, CHAT_DECIDE, CHAT_CLARIFY_LINE, CHAT_SIZE_LINE, CHAT_MISSING, CHAT_GENRE_EXAMPLE, CHAT_MUST, CHAT_WORDS, CHAT_HISTORY_ANSWER, CHAT_FORECAST_LINE, CHAT_FILTER_ONLY_LINE]);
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
const VALUE_RULES: Record<Shape, { allowed: number[]; none: number[] }> = {
  generate: { allowed: [10889, 12591, 12212, 13914], none: [8121, 9823, 9444, 11146] },
  repair: { allowed: [9553, 11255, 10876, 12578], none: [8121, 9823, 9444, 11146] },
  edit: { allowed: [10872, 12574, 12195, 13897], none: [8113, 9815, 9436, 11138] },
  "edit-repair": { allowed: [9536, 11238, 10859, 12561], none: [8113, 9815, 9436, 11138] },
  chat: { allowed: [13716, 15448, 15039, 16771], none: [9583, 11315, 10906, 12638] },
  "chat-scoped": { allowed: [13421, 15153, 14744, 16476], none: [9288, 11020, 10611, 12343] },
  "chat-repair": { allowed: [12380, 14112, 13703, 15435], none: [9583, 11315, 10906, 12638] },
};
/** The lengths after spellings-key-as-stored (plain, relations, data checks, both): each is 34 characters longer than after value-rules-in-prompt (VALUE_RULES above), the key line with its new tail. */
const AFTER: Record<Shape, { allowed: number[]; none: number[] }> = {
  generate: { allowed: [10923, 12625, 12246, 13948], none: [8155, 9857, 9478, 11180] },
  repair: { allowed: [9587, 11289, 10910, 12612], none: [8155, 9857, 9478, 11180] },
  edit: { allowed: [10906, 12608, 12229, 13931], none: [8147, 9849, 9470, 11172] },
  "edit-repair": { allowed: [9570, 11272, 10893, 12595], none: [8147, 9849, 9470, 11172] },
  chat: { allowed: [13750, 15482, 15073, 16805], none: [9617, 11349, 10940, 12672] },
  "chat-scoped": { allowed: [13455, 15187, 14778, 16510], none: [9322, 11054, 10645, 12377] },
  "chat-repair": { allowed: [12414, 14146, 13737, 15469], none: [9617, 11349, 10940, 12672] },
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
describe("every system message is within 94 % of its length before prompt-diet (prompt-builder, Size bounds after spellings-key-as-stored: the bound moved to 94 %, no text was cut)", () => {
  it.each(ROWS)("%s / %s / prior %d", (s, f, p) => {
    expect(system(s, f, p).length).toBe(at(AFTER, s, f, p));
    expect(system(s, f, p).length).toBeLessThanOrEqual(at(BEFORE, s, f, p) * 0.94);
  });
  it.each(ROWS)("%s / %s / prior %d: exactly the two lines (1 044 characters) longer than after dashboard-name-once", (s, f, p) => {
    expect(at(AFTER, s, f, p) - at(NAME_ONCE, s, f, p)).toBe(MERGED_LINES.join("\n").length + 1);
    expect(at(AFTER, s, f, p) - at(SCOPE, s, f, p)).toBe((s === "chat" || s === "chat-repair" ? 428 : 330) + 1044);
    expect(at(AFTER, s, f, p) - at(VALUE_RULES, s, f, p)).toBe(34);
  });
  it("the measured lengths with a question allowed: generate plain 10 923, scoped chat plain 13 455", () => {
    expect(system("generate", "plain", 0).length).toBe(10923);
    expect(system("chat-scoped", "plain", 0).length).toBe(13455);
    expect(describeCatalog()).toHaveLength(3271);
  });
});

describe("ids (prompt-builder, Prompt versions of the shortened text)", () => {
  const KINDS = ["generate", "repair", "edit", "edit-repair", "chat", "chat-repair"] as const;
  const ids = (prior: number) => Object.keys(FAMILIES).map((f) => KINDS.map((k) => build(k, f, prior)));
  it("with a question allowed (0 and 1 earlier clarifications)", () => {
    for (const prior of [0, 1]) {
      const got = ids(prior);
      expect(got.map((r) => r.map((b) => b.id))).toEqual([175, 176, 177, 178].map((v) => KINDS.map((k) => `${k}@${k.startsWith("chat") ? v + 2 : v}`)));
      expect(got.flat().every((b) => b.clarificationAllowed)).toBe(true);
    }
  });
  it("with no question allowed", () => {
    const got = ids(2);
    expect(got.map((r) => r.map((b) => b.id))).toEqual([171, 172, 173, 174].map((v) => KINDS.map((k) => `${k}@${k.startsWith("chat") ? v + 2 : v}`)));
    expect(got.flat().some((b) => b.clarificationAllowed)).toBe(false);
  });
});
