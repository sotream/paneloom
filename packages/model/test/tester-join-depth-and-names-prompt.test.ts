import { ROWS_ADDS, undoCoverage } from "./tester-answer-coverage-lines.js";
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { MAX_JOIN_DEPTH } from "@paneloom/catalog";
import * as model from "../src/index.js";
import { buildSelectionPrompt, selectionLimits, type BuildPromptInput, type PromptId, type SchemaInput } from "../src/index.js";
import { buildPrompt } from "./tester-keep-money-lines.js";
import { SNAPSHOT_ADDS, undoSnapshot } from "./tester-snapshot-measures-lines.js";
import { undoValueRules } from "./tester-value-rules-lines.js";

/*
 * Black-box tests of join-depth-and-names, written from the spec text only (model-prompt "The join lines state the depth limit and the name
 * through a join", MODIFIED "The shortened system text"; prompt-builder "Prompt versions of join depth and names", "Size bounds after join
 * depth and names", MODIFIED "The table selection prompt"). The pinned system-message hashes were re-recorded for readable-names-model (the select ones are of main at 57701068),
 * through the public API.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const M = model as Any;
const BASE =
  'To total or count the "many" side per row of the "one" side (each customer with the total of their orders), start from the "many" side and group by a column of the "one" side, joined even when it is the base table (members per referrer). Unmatched base rows stay as one empty group.';
const CHAIN =
  "- A join may go through a table already joined (a chain of at most 3 joins from the base) to a table it holds a key to; joins may be listed in any order, and columns reached by several chains are still one query.";
const VIA =
  '- Write "via" only for a pair that the relations mark with "via", copied from it. "as" (an alias) is needed to join one table twice or a table to itself; a join is named by its "as", else by its table.';
const OLD = [
  "(a chain) to a table that the base or a joined table holds a key to, by the relations;",
  'group by a column of the "one" side. Unmatched',
  'as" (lowercase letters, digits and "_", starting with a letter) is needed',
];
const ALIAS = 'An alias is lowercase letters, digits and "_", starting with a letter';
const SEL_LINE =
  "Check every name against the catalog before you answer, and answer once: never a second, corrected JSON value after the first.";
const CONTRACT =
  "Reply with exactly one JSON value and nothing else: no prose, no markdown, no code fences.";
const PLAIN: SchemaInput = {
  namespace: "s",
  tables: [
    { name: "t", columns: [{ name: "a", type: "number" }] },
    { name: "u", columns: [{ name: "b", type: "text" }] },
  ],
} as Any;
const REL = [{ name: "t_u_fk", from: "t", to: "u" }];
const FAM: Record<string, { schema: SchemaInput; rel: boolean; i: number }> = {
  plain: { schema: PLAIN, rel: false, i: 0 },
  relations: { schema: { ...PLAIN, relations: REL } as Any, rel: true, i: 1 },
  checks: {
    schema: { ...PLAIN, tables: [{ ...PLAIN.tables[0]!, rows: 5 }, PLAIN.tables[1]!] } as Any,
    rel: false,
    i: 2,
  },
  both: {
    schema: {
      ...PLAIN,
      tables: [{ ...PLAIN.tables[0]!, rows: 5 }, PLAIN.tables[1]!],
      relations: REL,
    } as Any,
    rel: true,
    i: 3,
  },
};
const widget = {
  id: "w1",
  component: "BarChart",
  props: { title: "x" },
  query: {
    source: "s",
    table: "t",
    measures: [],
    dimensions: [],
    filters: [],
    orderBy: [],
    limit: 10,
  },
  layout: { col: 0, row: 0, w: 4, h: 3 },
  confidence: 1,
};
const rep = { previousOutput: "{}", issues: [] };
const INPUT: Record<string, Partial<BuildPromptInput>> = {
  generate: { kind: "generate", request: "x" },
  repair: { kind: "repair", request: "x", ...rep },
  edit: { kind: "edit", instruction: "x", widget, others: [] },
  "edit-repair": { kind: "edit-repair", instruction: "x", widget, others: [], ...rep },
  chat: { kind: "chat", request: "x", history: [], dashboardTitle: "D", widgets: [] },
  "chat-scoped": { kind: "chat", request: "x", history: [], widget, others: [] },
  "chat-repair": {
    kind: "chat-repair",
    request: "x",
    history: [],
    dashboardTitle: "D",
    widgets: [],
    ...rep,
  },
};
const SHAPES = Object.keys(INPUT);
const build = (s: string, f: string, p: number) =>
  buildPrompt({
    ...INPUT[s],
    schema: FAM[f]!.schema,
    source: "s",
    priorClarifications: p,
  } as BuildPromptInput);
const sys = (s: string, f: string, p: number) => build(s, f, p).messages[0]!.content;
const cases = SHAPES.flatMap((s) =>
  Object.keys(FAM).flatMap((f) => [0, 1, 2].map((p) => [s, f, p] as const)),
);
const hash = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 16);
const count = (t: string, sub: string) => t.split(sub).length - 1;
// the generate filter-only line before and after filter-line-build-first (only the hashes of the earlier text are pinned here)
// dashboard-name-once: the Changes line sentence about the title, put back to the earlier text
const NEW_TITLE_SENTENCE =
  'Set "title" only when the dashboard has no widget yet and its title is "Untitled dashboard", or when the person asks to rename it; then say the new title in "text".';
const OLD_TITLE_SENTENCE = 'Set "title" only for a dashboard built from nothing or when asked.';
const OLD_GEN_LINE =
  '- When the request asks for nothing but a filter on a column with more than 50 distinct values (no measure and no other widget), reply with one clarification that says the column has more than 50 values and offers asking for one value in a chat message, such as "show only Dune". When it also asks for a measure or a widget, build that with no question and follow the Filter rule above: no Filter, and an assumption says the column has more than 50 values.';
const NEW_GEN_LINE =
  '- A filter on a column with more than 50 distinct values, asked for with a measure or a widget, gets no question of its own: build the rest with no Filter (follow the Filter rule above), and an assumption says the column has more than 50 values; leaving that Filter out needs no choice from the user ("loans and a filter by book title" is a KpiCard of loans), and every other reason to ask above still holds. When the request asks for nothing but such a filter (no measure and no other widget), reply with one clarification that says the column has more than 50 values and offers asking for one value in a chat message, such as "show only Dune".';
// widget-rows changes only the catalog description: the layout line and the sizes of the row components (+330 characters); put the text of filter-line-scope back
const NEW_LAYOUT =
  'Layout: widgets sit in rows of 1 to 4 that fill the 12 columns and share one height; widgets with the same "row" are one row, in the order of "col"; w is a widget\'s share of the 12 columns and h its row\'s height in rows; the app sets the sizes, so change w or h, or move a widget, only when the request asks; a new widget goes below the others unless the request names a place, and joins a row by taking its "row"; at most 24 widgets.';
const OLD_LAYOUT =
  "Layout: 12 columns, rows 0..199, sizes are columns x rows, widgets must not overlap, at most 24 widgets.";
const SIZES: [string, string][] = [
  [
    "  size 2x2 to 12x8; measures 1; dimensions 0 to 1",
    "  size 2x2 to 4x3; measures 1; dimensions 0 to 1",
  ],
  ["  size 3x3 to 12x8; measures 1 to 4;", "  size 4x3 to 12x8; measures 1 to 4;"],
  [
    "  size 3x3 to 12x8; measures 1; dimensions 1 (no bucket)",
    "  size 4x3 to 12x8; measures 1; dimensions 1 (no bucket)",
  ],
  ["  size 3x3 to 12x8; measures 0 to 12;", "  size 4x3 to 12x12; measures 0 to 12;"],
];
const undoRows = (t: string) =>
  SIZES.reduce((x, [n, o]) => x.replace(n, o), t.replace(NEW_LAYOUT, OLD_LAYOUT));
const PIN: Record<string, string> = {
  "generate/plain/0": "e651a4dc17842161",
  "generate/plain/2": "a802109c9462335f",
  "generate/checks/0": "dabe9e6d3a1a2cd3",
  "generate/checks/2": "f71c34600a247c3b",
  "repair/plain/0": "da1586fb08272da6",
  "repair/plain/2": "a802109c9462335f",
  "repair/checks/0": "2df01698862cb79b",
  "repair/checks/2": "f71c34600a247c3b",
  "edit/plain/0": "9312c8da7feb4483",
  "edit/plain/2": "8a56b1a138ad4c1f",
  "edit/checks/0": "ec0ca0a617989528",
  "edit/checks/2": "60bf8cae8ec7a158",
  "edit-repair/plain/0": "fc36c18e2f164bf3",
  "edit-repair/plain/2": "8a56b1a138ad4c1f",
  "edit-repair/checks/0": "1159d7beadbc7d42",
  "edit-repair/checks/2": "60bf8cae8ec7a158",
  "chat/plain/0": "7d4532df34705ce6",
  "chat/plain/2": "236daddb265694a5",
  "chat/checks/0": "5bddf4877b429896",
  "chat/checks/2": "9e2b5d4755e20caa",
  "chat-scoped/plain/0": "2730b73b9a9c773c",
  "chat-scoped/plain/2": "49477979ab351519",
  "chat-scoped/checks/0": "58d18cb1a5f4ee43",
  "chat-scoped/checks/2": "3048325879ab3b52",
  "chat-repair/plain/0": "571b2445bb84c634",
  "chat-repair/plain/2": "236daddb265694a5",
  "chat-repair/checks/0": "591c91523eedff6e",
  "chat-repair/checks/2": "9e2b5d4755e20caa",
  "select/0": "0f32aa55407b4ec2",
  "select/2": "6c01ecf63d23912d",
};

describe("the three join lines", () => {
  it.each(cases)("%s / %s / %i: word for word, once, in the relation families only", (s, f, p) => {
    const t = sys(s, f, p);
    const n = FAM[f]!.rel ? 1 : 0;
    expect(count(t, CHAIN)).toBe(n);
    expect(count(t, VIA)).toBe(n);
    expect(count(t, BASE)).toBe(n);
    expect(count(t, "a chain of at most 3 joins from the base")).toBe(n);
    for (const o of OLD) expect(t, o).not.toContain(o);
    if (n) {
      const L = t.split("\n");
      const j = L.findIndex((l) => l.startsWith("- The base"));
      expect(L[j]!.endsWith(BASE)).toBe(true);
      expect(L[j + 1]).toBe(CHAIN);
      expect(L[j + 2]).toBe(VIA);
    }
  });
  it("the 3 is MAX_JOIN_DEPTH of the catalog", () => {
    expect(MAX_JOIN_DEPTH).toBe(3);
    for (const s of SHAPES)
      for (const f of ["relations", "both"])
        expect(
          count(sys(s, f, 0), `a chain of at most ${MAX_JOIN_DEPTH} joins from the base`),
        ).toBe(1);
  });
  it("the added words are general", () => {
    const added =
      "joined even when it is the base table (members per referrer) a chain of at most 3 joins from the base";
    for (const w of [
      "employee",
      "manager",
      "staff",
      "product",
      "category",
      "subcategory",
      "shop",
      "sale",
    ])
      expect(added, w).not.toContain(w);
  });
  it.each(SHAPES.flatMap((s) => ["relations", "both"].map((f) => [s, f] as const)))(
    "%s / %s: the alias is still defined in the query line, and the via line says alias",
    (s, f) => {
      const t = sys(s, f, 0);
      expect(count(t, ALIAS)).toBeGreaterThanOrEqual(1);
      expect(t).toContain('"as" (an alias) is needed');
    },
  );
  const IDCOL =
    '- Any column of a joined table, its id too, carries "table": the name of the join, also in a filter; a column of the base has none. A Filter has no joins. Leave "joins" out when there is none.';
  const OLDCOL =
    'A column of a joined table carries "table": the name of the join, in a measure, a dimension or a filter;';
  it.each(cases)(
    "%s / %s / %i: the column line says the id of a joined table carries its table, once, in the relation families only",
    (s, f, p) => {
      const t = sys(s, f, p);
      expect(count(t, IDCOL)).toBe(FAM[f]!.rel ? 1 : 0);
      expect(t).not.toContain(OLDCOL);
    },
  );
  it("widget-rows changes only the layout line and the row sizes: 330 characters in every system message", () => {
    for (const [s, f, p] of cases) {
      const t = sys(s, f, p);
      expect(undoRows(t).length, `${s}/${f}/${p}`).toBe(t.length - 330);
    }
  });
  it("the plain and data-check messages are the pinned hashes (recorded for readable-names-model: new line after the assumptions line, chat text line shortened, chat room cut)", () => {
    for (const [k, v] of Object.entries(PIN)) {
      if (k.startsWith("select/")) continue;
      const [s, f, p] = k.split("/") as [string, string, string];
      // the data-check rows are pinned as the old text: put the old phrase back (count-unique-wording changes only that line)
      // full-run2-prompt-fixes: put its phrases back to the earlier text
      // filter-line-build-first: the generate filter-only line and the assumptions phrase are put back to the earlier text too
      const back = (t: string) =>
        undoRows(undoValueRules(undoSnapshot(undoCoverage(t))))
          .replace(NEW_TITLE_SENTENCE, OLD_TITLE_SENTENCE)
          .replace(NEW_GEN_LINE, OLD_GEN_LINE)
          .replace('"confidence", "assumptions" }', '"confidence" }')
          .replace(
            "what is excluded, a Filter left out by the Filter rule below;",
            "what is excluded;",
          )
          .replace(
            'reply instead with { "outcome": "clarification", "clarification"',
            'reply instead with { "clarification"',
          )
          .replace("reply with a clarification.", "reply with a question.");
      expect(
        hash(
          back(sys(s, f, Number(p))).replace(
            'with "unique" use count, not count_distinct.',
            'with "unique" count rows, not count_distinct.',
          ),
        ),
        k,
      ).toBe(v);
    }
  });
});

describe("ids", () => {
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
  it.each(T)("%s", (n, g, c) =>
    expect(M[n]).toEqual({
      generate: g,
      repair: g,
      edit: g,
      "edit-repair": g,
      chat: c,
      "chat-repair": c,
    }),
  );
  it("selectionPromptVersions", () => expect(M.selectionPromptVersions).toEqual({ select: 3 }));
  const kinds = ["generate", "repair", "edit", "edit-repair", "chat", "chat-repair"];
  it.each(Object.keys(FAM))("%s: ids with 0, 1 and 2 earlier clarifications", (f) => {
    const i = FAM[f]!.i;
    const allowed = [211, 212, 213, 214][i]!;
    const none = [211, 212, 213, 214][i]!;
    for (const p of [0, 1]) {
      const b = kinds.map((k) => build(k, f, p));
      expect(b.map((x) => x.id)).toEqual(
        kinds.map((k) => `${k}@${allowed - (k.startsWith("chat") ? -10 : -4)}`),
      );
      expect(b.every((x) => x.clarificationAllowed)).toBe(true);
    }
    const n = kinds.map((k) => build(k, f, 2));
    expect(n.map((x) => x.id)).toEqual(
      kinds.map((k) => `${k}@${none - (k.startsWith("chat") ? -2 : 0)}`),
    );
    expect(n.every((x) => x.clarificationAllowed === false)).toBe(true);
  });
  it("the scoped chat turn has the id of the unscoped one", () => {
    for (const f of Object.keys(FAM))
      for (const p of [0, 2]) expect(build("chat-scoped", f, p).id).toBe(build("chat", f, p).id);
  });
  it("PromptId holds the old ids and the new ones (checked by the compiler)", () => {
    const ids: PromptId[] = [
      "generate@1",
      "generate@72",
      "generate@74",
      "generate@76",
      "generate@78",
      "generate@79",
      "generate@80",
      "generate@81",
      "generate@82",
      "generate@83",
      "generate@84",
      "generate@85",
      "generate@86",
      "repair@78",
      "repair@79",
      "repair@82",
      "repair@83",
      "repair@86",
      "edit@78",
      "edit@79",
      "edit@82",
      "edit@83",
      "edit@86",
      "edit-repair@78",
      "edit-repair@79",
      "edit-repair@82",
      "edit-repair@83",
      "edit-repair@86",
      "chat@1",
      "chat@70",
      "chat@72",
      "chat@74",
      "chat@76",
      "chat@77",
      "chat@78",
      "chat@79",
      "chat@80",
      "chat@81",
      "chat@82",
      "chat@83",
      "chat@84",
      "chat-repair@76",
      "chat-repair@77",
      "chat-repair@80",
      "chat-repair@81",
      "chat-repair@84",
      "select@1",
      "select@2",
      "select@3",
    ];
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("lengths and bounds", () => {
  it("the measured lengths with a question allowed", () => {
    const f = Object.keys(FAM);
    expect(f.map((x) => sys("generate", x, 0).length)).toEqual([10889, 12591, 12212, 13914].map((n) => n + SNAPSHOT_ADDS));
    expect(f.map((x) => sys("chat", x, 0).length)).toEqual([13716, 15448, 15039, 16771].map((n) => n + SNAPSHOT_ADDS + ROWS_ADDS));
    expect(sys("edit", "relations", 0).length).toBe(11001 + 34 + 199 + 330 + 1010 + SNAPSHOT_ADDS);
    expect(sys("chat-scoped", "plain", 0).length).toBe(13421 + SNAPSHOT_ADDS + ROWS_ADDS);
  });
  it("bounds (+1 010 of value-rules-in-prompt, + the line of snapshot-measures): generate relations 10 994, both 12 322, edit relations 10 992, chat relations 14 198", () => {
    expect(sys("generate", "relations", 0).length).toBeLessThanOrEqual(
      11011 + 49 + 199 + 330 + 1010 + SNAPSHOT_ADDS,
    );
    expect(sys("generate", "both", 0).length).toBeLessThanOrEqual(12339 + 49 + 199 + 330 + 1010 + SNAPSHOT_ADDS);
    expect(sys("edit", "relations", 0).length).toBeLessThanOrEqual(11009 + 34 + 199 + 330 + 1010 + SNAPSHOT_ADDS);
    expect(sys("chat", "relations", 0).length).toBeLessThanOrEqual(14084 + 82 + 10 + 330 + 1010 + SNAPSHOT_ADDS + ROWS_ADDS);
  });
  it.each(SHAPES.flatMap((s) => ["relations", "both"].map((f) => [s, f] as const)))(
    "%s / %s: the relation message is the plain one plus its rows, 1 shorter than the empty-group length",
    (s, f) => {
      // The relation family adds the six join lines and the nulls variant; their size is the same as the plain+join text built with and without the three edits.
      const t = sys(s, f, 0);
      const before = t
        .replace(
          CHAIN,
          "- A join may go through a table already joined (a chain) to a table that the base or a joined table holds a key to, by the relations; joins may be listed in any order, and columns reached by several chains are still one query.",
        )
        .replace(
          VIA,
          VIA.replace("(an alias)", '(lowercase letters, digits and "_", starting with a letter)'),
        )
        .replace(
          BASE,
          BASE.replace(", joined even when it is the base table (members per referrer)", ""),
        );
      expect(before.length - t.length).toBe(1);
    },
  );
});

describe("the selection prompt", () => {
  const sc: SchemaInput = {
    tables: [{ name: "a", columns: [{ name: "b", type: "text" }] }],
  } as Any;
  const sel = (p: number) =>
    buildSelectionPrompt({
      request: "x",
      schema: sc,
      source: "s",
      priorClarifications: p,
    } as never);
  it.each([0, 2])("select@3, the line once, directly after the contract line (%i)", (p) => {
    const b = sel(p);
    expect(b.id).toBe("select@3");
    const L = b.messages[0]!.content.split("\n");
    expect(L.filter((l) => l === SEL_LINE)).toHaveLength(1);
    expect(L[L.indexOf(CONTRACT) + 1]).toBe(SEL_LINE);
    expect(SEL_LINE.length).toBe(126);
  });
  it.each([0, 2])("without the line it is the select@2 recorded from main (%i)", (p) => {
    const s = sel(p).messages[0]!.content;
    expect(s.length).toBe(s.replace(SEL_LINE + "\n", "").length + 127);
    expect(hash(s.replace(SEL_LINE + "\n", ""))).toBe(PIN[`select/${p}`]);
  });
  it("limits unchanged", () => {
    expect(selectionLimits.maxOutputTokens).toBe(256);
    expect(selectionLimits).toEqual({
      budgetChars: 20000,
      catalogColumnsPerTable: 40,
      chosenMax: 8,
      totalMax: 12,
      maxOutputTokens: 256,
      timeoutMs: 30000,
    });
  });
});
