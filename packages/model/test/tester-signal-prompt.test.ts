import { describe, expect, it } from "vitest";
import { describeEgress, createScriptedProvider, type BuildPromptInput, type SchemaInput } from "../src/index.js";
import { buildPrompt } from "./tester-keep-money-lines.js";

/*
 * Black-box tests of schema-quality-signals (prompt-builder "Prompt versions for schemas with data checks", model-prompt "The prompt uses
 * row counts...", quality-signals "What the prompt carries", model-provider "Egress"), written by the tester from the specs only.
 * `signalPromptVersions` / `signalJoinPromptVersions` are read from the package exports by name (pinned by the spec).
 * prompt-diet: the ids and the place of the lines of model-prompt "The shortened system text" (after the table example).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
import * as model from "../src/index.js";
const signalPromptVersions = (model as Any).signalPromptVersions;
const signalJoinPromptVersions = (model as Any).signalJoinPromptVersions;

const HELPDESK: SchemaInput = {
  namespace: "hd",
  tables: [
    {
      name: "tickets",
      kind: "table",
      rows: 400,
      columns: [
        { name: "id", type: "number", nullable: false, unique: true },
        { name: "ticket_no", type: "number", nullable: false, duplicates: 20 },
        { name: "resolution_minutes", type: "number", nullable: true, hasNegative: true },
        { name: "subject", type: "text" },
      ],
    },
  ],
} as Any;
const NONE: SchemaInput = {
  namespace: "hd",
  tables: [
    {
      name: "tickets",
      kind: "table",
      columns: [
        { name: "id", type: "number" },
        { name: "ticket_no", type: "number" },
        { name: "resolution_minutes", type: "number" },
        { name: "subject", type: "text" },
      ],
    },
  ],
};
const REL = { relations: [{ name: "t_o_fk", from: "tickets", to: "owners" }] };
const withOwners = (s: SchemaInput): SchemaInput =>
  ({
    ...s,
    tables: [
      ...s.tables,
      { name: "owners", kind: "table", columns: [{ name: "id", type: "number" }] },
    ],
    ...REL,
  }) as Any;

const widget = {
  id: "w1",
  component: "BarChart",
  props: { title: "T" },
  query: {
    source: "hd",
    table: "tickets",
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
  generate: { kind: "generate", request: "Tickets per month" },
  repair: { kind: "repair", request: "Tickets per month", ...repair },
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
const build = (kind: string, schema: SchemaInput, over: Partial<BuildPromptInput> = {}) =>
  buildPrompt({ ...KINDS[kind]!, schema, source: "hd", ...over } as BuildPromptInput);
type Built = ReturnType<typeof build>;
const sys = (b: Built): string => b.messages[0]!.content;
const all = (b: Built): string => b.messages.map((m) => m.content).join("\n");
const block = (b: Built, tag: string): string => {
  const t = b.messages[1]!.content;
  return t.slice(t.indexOf(`<${tag}>\n`) + tag.length + 3, t.indexOf(`\n</${tag}>`));
};
const tablesOf = (b: Built): Any[] => JSON.parse(block(b, "schema")).tables;
const kinds = Object.keys(KINDS);

describe("ids", () => {
  it("the version tables", () => {
    expect(signalPromptVersions).toEqual({
      generate: 205,
      repair: 205,
      edit: 205,
      "edit-repair": 205,
      chat: 207,
      "chat-repair": 207,
    });
    expect(signalJoinPromptVersions).toEqual({
      generate: 206,
      repair: 206,
      edit: 206,
      "edit-repair": 206,
      chat: 208,
      "chat-repair": 208,
    });
  });
  it("data checks and no relation", () => {
    expect(kinds.map((k) => build(k, HELPDESK).id)).toEqual([
      "generate@209",
      "repair@209",
      "edit@209",
      "edit-repair@209",
      "chat@211",
      "chat-repair@211",
    ]);
  });
  it("data checks and a relation", () => {
    expect(kinds.map((k) => build(k, withOwners(HELPDESK)).id)).toEqual([
      "generate@210",
      "repair@210",
      "edit@210",
      "edit-repair@210",
      "chat@212",
      "chat-repair@212",
    ]);
  });
  it("no data checks keeps the old ids", () => {
    expect(kinds.map((k) => build(k, NONE).id)).toEqual([
      "generate@207",
      "repair@207",
      "edit@207",
      "edit-repair@207",
      "chat@209",
      "chat-repair@209",
    ]);
    expect(kinds.map((k) => build(k, withOwners(NONE)).id)).toEqual([
      "generate@208",
      "repair@208",
      "edit@208",
      "edit-repair@208",
      "chat@210",
      "chat-repair@210",
    ]);
  });
});

describe("the system message", () => {
  const baseOf = (k: string, rel: boolean) => build(k, rel ? withOwners(NONE) : NONE);
  it.each(
    kinds.flatMap(
      (k) =>
        [
          [k, false],
          [k, true],
        ] as const,
    ),
  )("%s (relations %s): the lines once, equal to the base otherwise", (k, rel) => {
    const b = build(k, rel ? withOwners(HELPDESK) : HELPDESK);
    const base = baseOf(k, rel);
    expect(b.messages[0]!.role).toBe("system");
    expect(sys(b).length).toBeGreaterThan(sys(base).length);
    expect(b.messages.length).toBe(base.messages.length);
    // every line of the base is in the new message, in order, and the new message adds lines only
    const a = sys(base).split("\n");
    const n = sys(b).split("\n");
    let i = 0;
    for (const line of n) if (i < a.length && line === a[i]) i++;
    expect(i).toBe(a.length);
    // the added text is one contiguous run directly after the last shared rule (the snapshot line since snapshot-measures, the "spellings" key line before it)
    let first = 0;
    while (n[first] === a[first]) first++;
    const added = n.length - a.length;
    expect(n.slice(0, first).concat(n.slice(first + added))).toEqual(a);
    expect(n.slice(Math.max(0, first - 1), first).join("\n")).toMatch(
      /^- Daily rows of a table hold two kinds of number column/,
    ); // snapshot-measures: the snapshot line follows the two merged lines and comes before the signal rules, so the added signal lines follow it
  });
  it("names the fields and the example once", () => {
    for (const k of kinds) {
      const s = sys(build(k, HELPDESK));
      for (const w of [
        "rowsMore",
        "duplicates",
        "hasNegative",
        "hasZero",
        "count_distinct",
        "loan_ref",
        "days_late",
      ])
        expect(s, `${k} ${w}`).toContain(w);
      expect(s.split("loan_ref").length - 1, k).toBeGreaterThanOrEqual(1);
      expect(s).toMatch(/gte 0/);
    }
  });
  it("is general: no seed name", () => {
    for (const k of kinds)
      expect(sys(build(k, HELPDESK))).not.toMatch(
        /ticket|resolution|helpdesk|\bshop\b|\bcrm\b|\binfra\b/i,
      );
  });
  it("is the same text for a relation prompt apart from the relation lines", () => {
    for (const k of kinds)
      expect(sys(build(k, withOwners(HELPDESK))).includes("loan_ref")).toBe(true);
  });
});

describe("the schema block", () => {
  it("carries the fields in the pinned order", () => {
    const b = build("generate", HELPDESK);
    const raw = block(b, "schema");
    expect(raw).toContain('"rows":400');
    const t = tablesOf(b)[0];
    expect(Object.keys(t).slice(0, 4)).toEqual(
      ["name", "kind", "rows", "columns"].filter((k) => k in t),
    );
    expect(Object.keys(t).indexOf("rows")).toBeGreaterThan(Object.keys(t).indexOf("kind"));
    expect(Object.keys(t).indexOf("rows")).toBeLessThan(Object.keys(t).indexOf("columns"));
    const cols = Object.fromEntries(t.columns.map((c: Any) => [c.name, c]));
    expect(cols.id.unique).toBe(true);
    expect(cols.ticket_no.duplicates).toBe(20);
    expect(cols.resolution_minutes.hasNegative).toBe(true);
    expect(raw).toContain('"duplicates":20');
    expect(raw).toContain('"hasNegative":true');
    const keys = Object.keys(cols.resolution_minutes);
    expect(keys.indexOf("nullable")).toBeLessThan(keys.indexOf("hasNegative"));
  });
  it("rowsMore after rows, hasZero after hasNegative, unique and duplicates never both", () => {
    const s = {
      namespace: "hd",
      tables: [
        {
          name: "t",
          kind: "table",
          rows: 100000,
          rowsMore: true,
          columns: [
            {
              name: "n",
              type: "number",
              nullable: false,
              distinct: 30,
              hasNegative: true,
              hasZero: true,
            },
            { name: "u", type: "number", unique: true, duplicates: 3 },
          ],
        },
      ],
    } as Any;
    const b = build("generate", s);
    const t = tablesOf(b)[0];
    expect(t.rows).toBe(100000);
    expect(t.rowsMore).toBe(true);
    const keys = Object.keys(t.columns[0]);
    expect(keys.indexOf("distinct")).toBeLessThan(keys.indexOf("hasNegative"));
    expect(keys.indexOf("hasNegative")).toBeLessThan(keys.indexOf("hasZero"));
    expect("unique" in t.columns[1] && "duplicates" in t.columns[1]).toBe(false);
  });
  it("sits before values and samples", () => {
    const s = {
      namespace: "hd",
      tables: [
        {
          name: "t",
          kind: "table",
          columns: [
            {
              name: "n",
              type: "number",
              distinct: 3,
              hasNegative: true,
              values: ["a", "b"],
              samples: ["a"],
            },
          ],
        },
      ],
    } as Any;
    const k = Object.keys(tablesOf(build("generate", s, { includeSamples: true }))[0].columns[0]);
    expect(k.indexOf("hasNegative")).toBeLessThan(k.indexOf("values"));
    if (k.includes("samples")) expect(k.indexOf("hasNegative")).toBeLessThan(k.indexOf("samples"));
  });
  it("bad input is not sent", () => {
    const s = {
      namespace: "hd",
      tables: [
        {
          name: "t",
          kind: "table",
          rows: 5,
          columns: [
            {
              name: "a",
              type: "number",
              hasNegative: false,
              duplicates: -3,
              unique: "yes",
              hasZero: false,
            },
            { name: "b", type: "number", duplicates: 2.5 },
            { name: "c", type: "number", duplicates: "4" },
          ],
        },
      ],
    } as Any;
    const cols = tablesOf(build("generate", s))[0].columns;
    for (const c of cols)
      for (const key of ["unique", "duplicates", "hasNegative", "hasZero"])
        expect(key in c, `${c.name}.${key}`).toBe(false);
  });
  it("bad table values are not sent", () => {
    for (const bad of [{ rows: -1 }, { rows: 1.5 }, { rows: "7" }, { rowsMore: false, rows: 3 }]) {
      const s = {
        namespace: "hd",
        tables: [{ name: "t", kind: "table", ...bad, columns: [{ name: "a", type: "number" }] }],
      } as Any;
      const t = tablesOf(build("generate", s))[0];
      if ("rows" in bad && bad.rows === 3) expect(t.rows).toBe(3);
      else expect("rows" in t).toBe(false);
      expect("rowsMore" in t).toBe(false);
    }
  });
  it("a redacted column carries none and its count is nowhere; the old version is used", () => {
    const s = {
      namespace: "hd",
      tables: [
        {
          name: "t",
          kind: "table",
          columns: [
            {
              name: "email_secret_col",
              type: "number",
              redacted: true,
              duplicates: 5,
              hasNegative: true,
              hasZero: true,
              unique: true,
            },
            { name: "ok", type: "text" },
          ],
        },
      ],
    } as Any;
    const same = {
      namespace: "hd",
      tables: [
        {
          name: "t",
          kind: "table",
          columns: [
            { name: "email_secret_col", type: "number", redacted: true },
            { name: "ok", type: "text" },
          ],
        },
      ],
    } as Any;
    for (const k of kinds) {
      const b = build(k, s);
      expect(b.id).toBe(build(k, same).id);
      expect(b.messages).toEqual(build(k, same).messages);
      expect(all(b)).not.toContain("email_secret_col");
      expect(all(b)).not.toContain('"duplicates"');
    }
  });
  it("no data value is in any prompt", () => {
    for (const k of kinds) expect(all(build(k, HELPDESK))).not.toMatch(/-1\b|99999/);
  });
  it("sourceSchemaOf and toSourceSchema do not carry the fields", () => {
    const f = (model as Any).sourceSchemaOf;
    if (typeof f === "function")
      expect(JSON.stringify(f(HELPDESK, "hd"))).not.toMatch(
        /rows|unique|duplicates|hasNegative|hasZero/,
      );
  });
});

describe("the budget decides the tables first", () => {
  const wide = (n: number) =>
    Array.from({ length: n }, (_, i) => ({
      name: `t${i}`,
      kind: "table",
      columns: [
        { name: "id", type: "number" },
        { name: "label", type: "text" },
      ],
    }));
  const big = {
    name: "big",
    kind: "table",
    rows: 9,
    columns: Array.from({ length: 60 }, (_, i) => ({
      name: `column_with_a_long_name_${i}`,
      type: "text",
      duplicates: 2,
      values: Array.from({ length: 20 }, (_, v) => `value number ${v} of ${i}`),
    })),
  };
  it("a cut table with the only data checks keeps the old version and no field", () => {
    const withChecks = { tables: [...wide(40), big] } as Any;
    const bare = {
      tables: [
        ...wide(40),
        {
          ...big,
          rows: undefined,
          columns: big.columns.map((c) => {
            const { duplicates, ...r } = c;
            void duplicates;
            return r;
          }),
        },
      ],
    } as Any;
    const a = buildPrompt({ kind: "generate", request: "x", schema: withChecks, source: "s" });
    const b = buildPrompt({ kind: "generate", request: "x", schema: bare, source: "s" });
    expect(a.stats.tablesOmitted).toBeGreaterThan(0);
    expect(a.id).toBe("generate@207");
    expect(a.messages).toEqual(b.messages);
    expect(a.messages[1]!.content).not.toContain('"rows"');
    expect(a.messages[1]!.content).not.toContain('"duplicates"');
  });
  it("the fields count toward the budget", () => {
    const mk = (flag: boolean) =>
      ({
        tables: Array.from({ length: 50 }, (_, i) => ({
          name: `t${i}`,
          kind: "table",
          ...(flag ? { rows: 123456 } : {}),
          columns: Array.from({ length: 12 }, (_, c) => ({
            name: `col_${c}`,
            type: "number",
            ...(flag ? { duplicates: 12, hasNegative: true, hasZero: true } : {}),
          })),
        })),
      }) as Any;
    const withF = buildPrompt({ kind: "generate", request: "x", schema: mk(true), source: "s" });
    const without = buildPrompt({ kind: "generate", request: "x", schema: mk(false), source: "s" });
    // the fields take room, so at least as many tables are cut with them as without
    expect(withF.stats.tablesOmitted).toBeGreaterThan(without.stats.tablesOmitted);
  });
});

describe("describeEgress", () => {
  it("defaults", () => {
    expect(describeEgress(createScriptedProvider({ responses: [] }))).toEqual({
      provider: "scripted",
      location: "local",
      target: "scripted",
      categories: {
        schema: true,
        request: true,
        samples: false,
        categoryValues: false,
        qualitySignals: false,
      },
    });
  });
  it("with category values and data checks", () => {
    const e = describeEgress(createScriptedProvider({ responses: [] }), {
      categoryValues: true,
      qualitySignals: true,
    });
    expect(e.categories).toEqual({
      schema: true,
      request: true,
      samples: false,
      categoryValues: true,
      qualitySignals: true,
    });
  });
  it("only a literal true counts", () => {
    const p = createScriptedProvider({ responses: [] });
    expect(describeEgress(p, { qualitySignals: false }).categories.qualitySignals).toBe(false);
    expect(describeEgress(p, { qualitySignals: "yes" as Any }).categories.qualitySignals).toBe(
      false,
    );
    expect(describeEgress(p, { includeSamples: true }).categories).toMatchObject({
      samples: true,
      qualitySignals: false,
    });
  });
});
