import { describe, expect, it } from "vitest";
import * as model from "../src/index.js";
import { promptLimits, type BuildPromptInput, type SchemaInput } from "../src/index.js";
import { buildPrompt } from "./tester-keep-money-lines.js";
import { SCHEMA, SOURCE } from "./helpers.js";

/* Black-box tests of filter-rule-and-case-fixes (model-prompt "The prompt says when not to build a Filter"; prompt-builder "Prompt versions of
 * the filter-only rule" and "Limits and input checks"), from the spec text only. Lines are copied word for word from the spec.
 * prompt-diet: the lines and ids of model-prompt "The shortened system text" and prompt-builder "Prompt versions of the shortened text". */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const M = model as Any;

const GEN =
  '- A filter on a column with more than 50 distinct values, asked for with a measure or a widget, gets no question of its own: build the rest with no Filter (follow the Filter rule above), and an assumption says the column has more than 50 values; leaving that Filter out needs no choice from the user ("loans and a filter by book title" is a KpiCard of loans), and every other reason to ask above still holds. When the request asks for nothing but such a filter (no measure and no other widget), reply with one clarification that says the column has more than 50 values and offers asking for one value in a chat message, such as "show only Dune".';
const CHAT =
  "- A request for nothing but a filter on a column with more than 50 distinct values (no measure, no other widget) gets one question that says the column has more than 50 values and offers asking for one value in the chat. When it also asks for a measure or a widget, build that and follow the Filter rule above: no Filter, and an assumption says the column has more than 50 values.";

const PLAIN = SCHEMA;
const REL: SchemaInput = {
  ...SCHEMA,
  tables: [
    ...SCHEMA.tables,
    { name: "owners", kind: "table", columns: [{ name: "id", type: "number" }] },
  ],
  relations: [{ name: "l_o_fk", from: "leads", to: "owners" }],
} as Any;
const SIG: SchemaInput = {
  ...SCHEMA,
  tables: SCHEMA.tables.map((t) => ({
    ...t,
    rows: 40,
    columns: t.columns.map((c, i) => (i === 0 ? { ...c, unique: true } : c)),
  })),
} as Any;
const BOTH: SchemaInput = { ...REL, tables: REL.tables.map((t) => ({ ...t, rows: 40 })) } as Any;
const FAMILIES: [string, SchemaInput, number][] = [
  ["plain", PLAIN, 0],
  ["relations", REL, 1],
  ["signals", SIG, 2],
  ["both", BOTH, 3],
];

const widget = {
  id: "w1",
  component: "BarChart",
  props: { title: "T" },
  query: {
    source: SOURCE,
    table: "leads",
    measures: [],
    dimensions: [],
    filters: [],
    orderBy: [],
    limit: 10,
  },
};
const others = [{ id: "w2", component: "KpiCard", layout: { col: 0, row: 4, w: 3, h: 2 } }];
const repair = {
  previousOutput: '{"x":1}',
  issues: [
    {
      code: "unknown_column",
      path: "/widgets/0/query/measures/0/field",
      message: "No such column.",
    },
  ],
};
const KINDS: Record<string, Partial<BuildPromptInput>> = {
  generate: { kind: "generate", request: "Leads per month" },
  repair: { kind: "repair", request: "Leads per month", ...repair },
  edit: { kind: "edit", instruction: "Rename it", widget, others },
  "edit-repair": { kind: "edit-repair", instruction: "Rename it", widget, others, ...repair },
  chat: {
    kind: "chat",
    request: "Add a chart",
    history: [],
    dashboardTitle: "D",
    widgets: [widget],
  },
  "chat-repair": {
    kind: "chat-repair",
    request: "Add a chart",
    history: [],
    dashboardTitle: "D",
    widgets: [widget],
    ...repair,
  },
};
const kinds = Object.keys(KINDS);
const isChat = (k: string) => k.startsWith("chat");
const build = (kind: string, schema: SchemaInput, prior: number) =>
  buildPrompt({
    ...KINDS[kind]!,
    schema,
    source: SOURCE,
    priorClarifications: prior,
  } as BuildPromptInput);
const lines = (kind: string, schema: SchemaInput, prior: number) =>
  build(kind, schema, prior).messages[0]!.content.split("\n");
const lineFor = (k: string) => (isChat(k) ? CHAT : GEN);

describe("version tables", () => {
  const T: [string, number, number][] = [
    ["promptVersions", 211, 213],
    ["joinPromptVersions", 212, 214],
    ["signalPromptVersions", 213, 215],
    ["signalJoinPromptVersions", 214, 216],
    ["clarifyPromptVersions", 215, 221],
    ["clarifyJoinPromptVersions", 216, 222],
    ["clarifySignalPromptVersions", 217, 223],
    ["clarifySignalJoinPromptVersions", 218, 224],
  ];
  it.each(T)("%s", (name, g, c) => {
    expect(M[name]).toEqual({
      generate: g,
      repair: g,
      edit: g,
      "edit-repair": g,
      chat: c,
      "chat-repair": c,
    });
  });
});

describe("ids", () => {
  it.each(FAMILIES)("%s: question allowed gives @75(chat -2)", (_n, schema, fam) => {
    const b = kinds.map((k) => build(k, schema, 0));
    expect(b.map((x) => x.id)).toEqual(
      kinds.map((k) => `${k}@${[211, 212, 213, 214][fam]! - (isChat(k) ? -10 : -4)}`),
    );
    expect(b.every((x) => x.clarificationAllowed === true)).toBe(true);
  });
  it.each(FAMILIES)(
    "%s: no question allowed gives @71, 83, 87, 88 (chat -2)",
    (_n, schema, fam) => {
      const b = kinds.map((k) => build(k, schema, 2));
      expect(b.map((x) => x.id)).toEqual(
        kinds.map((k) => `${k}@${[211, 212, 213, 214][fam]! - (isChat(k) ? -2 : 0)}`),
      );
      expect(b.every((x) => x.clarificationAllowed === false)).toBe(true);
    },
  );
});

describe("the filter-only line", () => {
  it.each(
    FAMILIES.flatMap(([n, s]) => kinds.map((k) => [n, k, s] as [string, string, SchemaInput])),
  )("%s / %s: once where a question is allowed, absent otherwise", (_n, k, s) => {
    const l = lines(k, s, 0);
    expect(l.filter((x) => x === lineFor(k))).toHaveLength(1);
    expect(l.filter((x) => x === (isChat(k) ? GEN : CHAT))).toHaveLength(0);
    expect(lines(k, s, 2).some((x) => x.includes("asks for nothing but a filter"))).toBe(false);
    expect(lines(k, s, 2).some((x) => x.includes("only for a filter"))).toBe(false);
  });
  it("the old wording is gone", () => {
    for (const k of kinds)
      expect(lines(k, PLAIN, 0).some((x) => x.includes("is only for a filter on a column"))).toBe(
        false,
      );
  });
  it("names no table, column or dataset of the seeds", () => {
    for (const k of kinds) {
      const l = lineFor(k).replace(' such as "show only Dune"', "");
      for (const w of ["lead", "ticket", "helpdesk", "crm", "infra", "shop", "ticket_no"])
        expect(l.toLowerCase()).not.toContain(w);
    }
  });
  it("sits right after the forecast line (the line before it mentions a forecast)", () => {
    for (const k of kinds) {
      const l = lines(k, PLAIN, 0);
      const i = l.indexOf(lineFor(k));
      expect(i).toBeGreaterThan(0);
      expect(l[i - 1]!.toLowerCase()).toMatch(/forecast/);
    }
  });
});

describe("limits", () => {
  it("budgetChars and chatBudgetChars are 24500", () => {
    expect((promptLimits as Any).budgetChars).toBe(24500);
    expect((promptLimits as Any).chatBudgetChars).toBe(24500);
    expect(promptLimits).toMatchObject({
      requestChars: 2000,
      instructionChars: 1000,
      tablesMax: 50,
      columnsPerTableMax: 60,
      previousOutputChars: 6000,
      issuesMax: 50,
    });
  });
  it("a big schema is cut to at most 24500", () => {
    const cols = Array.from({ length: 70 }, (_, i) => ({ name: `c${i}`, type: "text" }));
    const schema = {
      ...SCHEMA,
      tables: Array.from({ length: 80 }, (_, i) => ({
        name: `t${i}`,
        kind: "table",
        columns: cols,
      })),
    } as Any;
    const p = build("generate", schema, 0);
    expect(p.stats.chars).toBeLessThanOrEqual(24500);
    expect(p.stats.truncated).toBe(true);
    expect(p.stats.tablesIncluded + p.stats.tablesOmitted).toBe(80);
  });
});
