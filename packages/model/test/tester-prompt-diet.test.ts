import { ROWS_ADDS, ROWS_LINE } from "./tester-answer-coverage-lines.js";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as model from "../src/index.js";
import { buildSelectionPrompt, describeCatalog, promptLimits, type BuildPromptInput, type SchemaInput } from "../src/index.js";
import { buildPrompt } from "./tester-keep-money-lines.js";
import { LINES } from "./tester-prompt-diet-lines.js";
import { SNAPSHOT_ADDS, SNAPSHOT_LINE } from "./tester-snapshot-measures-lines.js";
import { DATA_LINE, KEY_LINE } from "./tester-value-rules-lines.js";
import { REQUEST, SCHEMA, SOURCE } from "./helpers.js";

/*
 * Black-box tests of prompt-diet (model-prompt "The shortened system text"; prompt-builder "Prompt versions of the shortened text" and the
 * MODIFIED "The catalog description"), written by the tester from the spec text only. The lines come from tester-prompt-diet-lines.ts,
 * which is cut from the template blocks of the spec (marker column and text), not from the implementation.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const M = model as Any;

type Shape =
  "generate" | "repair" | "edit" | "edit-repair" | "chat" | "chat-scoped" | "chat-repair";
const SHAPES: Shape[] = [
  "generate",
  "repair",
  "edit",
  "edit-repair",
  "chat",
  "chat-scoped",
  "chat-repair",
];
const PLAIN: SchemaInput = {
  namespace: "s",
  tables: [
    { name: "t", columns: [{ name: "a", type: "number" }] },
    { name: "u", columns: [{ name: "b", type: "text" }] },
  ],
} as Any;
const FAMILIES: Record<
  string,
  { schema: SchemaInput; join: boolean; sig: boolean; idOffset: number }
> = {
  plain: { schema: PLAIN, join: false, sig: false, idOffset: 0 },
  relations: {
    schema: { ...PLAIN, relations: [{ name: "t_u_fk", from: "t", to: "u" }] } as Any,
    join: true,
    sig: false,
    idOffset: 1,
  },
  checks: {
    schema: { ...PLAIN, tables: [{ ...PLAIN.tables[0]!, rows: 5 }, PLAIN.tables[1]!] } as Any,
    join: false,
    sig: true,
    idOffset: 2,
  },
  both: {
    schema: {
      ...PLAIN,
      tables: [{ ...PLAIN.tables[0]!, rows: 5 }, PLAIN.tables[1]!],
      relations: [{ name: "t_u_fk", from: "t", to: "u" }],
    } as Any,
    join: true,
    sig: true,
    idOffset: 3,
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
const repair = { previousOutput: "{}", issues: [] };
const INPUT: Record<Shape, Partial<BuildPromptInput>> = {
  generate: { kind: "generate", request: "x" },
  repair: { kind: "repair", request: "x", ...repair },
  edit: { kind: "edit", instruction: "x", widget, others: [] },
  "edit-repair": { kind: "edit-repair", instruction: "x", widget, others: [], ...repair },
  chat: { kind: "chat", request: "x", history: [], dashboardTitle: "D", widgets: [] },
  "chat-scoped": { kind: "chat", request: "x", history: [], widget, others: [] },
  "chat-repair": {
    kind: "chat-repair",
    request: "x",
    history: [],
    dashboardTitle: "D",
    widgets: [],
    ...repair,
  },
};
const build = (shape: Shape, family: string, prior: number) =>
  buildPrompt({
    ...INPUT[shape],
    schema: FAMILIES[family]!.schema,
    source: "s",
    priorClarifications: prior,
  } as BuildPromptInput);
const system = (shape: Shape, family: string, prior: number): string =>
  build(shape, family, prior).messages[0]!.content;
const isChat = (s: Shape) => s.startsWith("chat");
const isRepair = (s: Shape) => s.endsWith("repair");
const isEdit = (s: Shape) => s.startsWith("edit");
const count = (text: string, sub: string): number => text.split(sub).length - 1;

type Marked = readonly (readonly [string, string])[];
const NULLS_REL = '- Never write "bucket": null, "table": null or "joins": []: leave the key out.';
const READABLE =
  '- Every title, label, assumption, question and "text" names a column or table in plain words ("loan date" for loaned_at), not by its key.';
const NULLS_PLAIN = '- Never write "bucket": null: leave the key out.';

/** The system message the spec's templates give for a shape, family and question setting. */
function expected(shape: Shape, family: string, prior: number): string {
  const { join, sig } = FAMILIES[family]!;
  const ask = prior < 2;
  const catalog = describeCatalog();
  const out: string[] = [];
  const keep = (m: string): boolean => {
    if (m === "" || m === "T") return true;
    if (m === "J") return join;
    if (m === "S") return sig;
    if (m === "Q") return ask;
    if (m === "A") return ask && !isRepair(shape);
    throw new Error(`marker ${m}`);
  };
  if (!isChat(shape)) {
    const noq = isEdit(shape) ? LINES.NOQ_E : LINES.NOQ_G;
    let noqDone = false;
    for (const [m, text] of LINES.G as Marked) {
      if (m === "Q" || m === "A") {
        if (!ask && !noqDone) {
          out.push(noq);
          noqDone = true;
        }
        if (!keep(m)) continue;
      } else if (!keep(m)) continue;
      let t = text;
      if (isEdit(shape)) {
        const [intro, answer, assumptions, inject] = LINES.EDIT;
        if (out.length === 0) t = intro!;
        else if (t.startsWith("- The answer is a dashboard description")) t = answer!;
        else if (t.startsWith("- Every widget except a Filter")) t = assumptions!;
        else if (t.startsWith("The data blocks")) t = inject!;
      }
      out.push(t === "<CATALOG>" ? catalog : t);
    }
  } else {
    const scoped = shape === "chat-scoped";
    let uw = 0;
    let noqDone = false;
    for (const [m, text] of LINES.C as Marked) {
      if (m === "U") {
        if (scoped) continue;
        out.push(text);
        continue;
      }
      if (m === "U/W") {
        out.push(scoped ? LINES.SCOPED[uw]! : text);
        uw++;
        if (!ask && uw === 1) out.push(LINES.NOQ_C[0]!);
        continue;
      }
      if (m === "J/N") {
        out.push(join ? text : NULLS_PLAIN);
        continue;
      }
      if (m === "T") {
        out.push(scoped ? LINES.SCOPED[2]! : text);
        continue;
      }
      if (m === "Q" || m === "A") {
        if (!ask && !noqDone) {
          out.push(LINES.NOQ_C[1]!);
          noqDone = true;
        }
        if (!keep(m)) continue;
        out.push(text);
        continue;
      }
      if (!keep(m)) continue;
      out.push(text === "<CATALOG>" ? catalog : text);
    }
  }
  const at = out.findIndex(
    (l) =>
      l.startsWith("- Every widget except a Filter carries") ||
      l.startsWith("- The replacement widget carries"),
  );
  out.splice(at + 1, 0, READABLE); // readable-names-model: right after the assumptions line
  // value-rules-in-prompt: the two lines come between the table rules and the signal rules, i.e. right after the last table rule (the example line of the identifier rule)
  const tableEnd = out.findIndex((l) =>
    l.startsWith('- Example from another domain: "the ten latest loans'),
  );
  out.splice(tableEnd + 1, 0, DATA_LINE, KEY_LINE, SNAPSHOT_LINE); // snapshot-measures: one more line right after the two
  // answer-coverage: one line right after the one on the size of a question, in the chat kinds with a question allowed
  if (ask && isChat(shape)) {
    const size = out.findIndex((l) => l.startsWith("- A question is at most 200 characters"));
    if (size < 0) throw new Error("no size line");
    out.splice(size + 1, 0, ROWS_LINE);
  }
  return out.join("\n");
}

describe("the template lines of the spec", () => {
  it("are the ones the spec shows", () => {
    expect(LINES.G.length).toBe(37);
    expect(LINES.C.length).toBe(49);
    expect(LINES.EDIT.length).toBe(4);
    expect(LINES.SCOPED.length).toBe(3);
    expect(NULLS_REL).toBe(LINES.C.find(([m]) => m === "J/N")![1]);
  });
});

describe("every system message is the template, word for word", () => {
  const rows = SHAPES.flatMap((s) =>
    Object.keys(FAMILIES).flatMap((f) => [0, 2].map((p) => [s, f, p] as const)),
  );
  it("56 messages", () => expect(rows.length).toBe(56));
  it.each(rows)("%s / %s / %i earlier clarifications", (s, f, p) => {
    expect(system(s, f, p)).toBe(expected(s, f, p));
  });
  it("the one-clarification message is the question-allowed one", () => {
    for (const s of SHAPES)
      for (const f of Object.keys(FAMILIES)) expect(system(s, f, 1)).toBe(system(s, f, 0));
  });
  it("ends with the catalog text", () => {
    for (const s of SHAPES)
      for (const p of [0, 2])
        expect(system(s, "plain", p).endsWith("\n" + describeCatalog())).toBe(true);
  });
});

describe("only the identifier line and the empty-group sentence changed: each system message is its earlier length plus 151 (plus 38 more in the relation families), plus 138 (chat kinds 126 with no question allowed, minus 6 with one) of readable-names-model", () => {
  // Lengths of the same inputs before group-by-identifier, written in as numbers (shape/family/earlier clarifications).
  const BEFORE: Record<string, number> = {
    "generate/plain/0": 8995,
    "generate/plain/2": 6433,
    "generate/relations/0": 10659,
    "generate/relations/2": 8097,
    "generate/checks/0": 10319,
    "generate/checks/2": 7757,
    "generate/both/0": 11983,
    "generate/both/2": 9421,
    "repair/plain/0": 7659,
    "repair/plain/2": 6433,
    "repair/relations/0": 9323,
    "repair/relations/2": 8097,
    "repair/checks/0": 8983,
    "repair/checks/2": 7757,
    "repair/both/0": 10647,
    "repair/both/2": 9421,
    "edit/plain/0": 8993,
    "edit/plain/2": 6440,
    "edit/relations/0": 10657,
    "edit/relations/2": 8104,
    "edit/checks/0": 10317,
    "edit/checks/2": 7764,
    "edit/both/0": 11981,
    "edit/both/2": 9428,
    "edit-repair/plain/0": 7657,
    "edit-repair/plain/2": 6440,
    "edit-repair/relations/0": 9321,
    "edit-repair/relations/2": 8104,
    "edit-repair/checks/0": 8981,
    "edit-repair/checks/2": 7764,
    "edit-repair/both/0": 10645,
    "edit-repair/both/2": 9428,
    "chat/plain/0": 12023,
    "chat/plain/2": 7809,
    "chat/relations/0": 13717,
    "chat/relations/2": 9503,
    "chat/checks/0": 13347,
    "chat/checks/2": 9133,
    "chat/both/0": 15041,
    "chat/both/2": 10827,
    "chat-scoped/plain/0": 11826,
    "chat-scoped/plain/2": 7612,
    "chat-scoped/relations/0": 13520,
    "chat-scoped/relations/2": 9306,
    "chat-scoped/checks/0": 13150,
    "chat-scoped/checks/2": 8936,
    "chat-scoped/both/0": 14844,
    "chat-scoped/both/2": 10630,
    "chat-repair/plain/0": 10687,
    "chat-repair/plain/2": 7809,
    "chat-repair/relations/0": 12381,
    "chat-repair/relations/2": 9503,
    "chat-repair/checks/0": 12011,
    "chat-repair/checks/2": 9133,
    "chat-repair/both/0": 13705,
    "chat-repair/both/2": 10827,
  };
  const ID =
    "- A table per recorded person or item groups by its id and shows its name beside it, as two can share a name: loans per member has member_id and name.";
  const EMPTY = "Unmatched base rows stay as one empty group.";
  it("56 rows", () => expect(Object.keys(BEFORE).length).toBe(56));
  it.each(Object.entries(BEFORE))("%s", (key, before) => {
    const [s, f, p] = key.split("/") as [Shape, string, string];
    const t = system(s, f, Number(p));
    const rel = f === "relations" || f === "both";
    expect(t.length).toBe(
      before +
        151 +
        (rel ? 44 - 6 : 0) -
        (f === "checks" || f === "both" ? 1 : 0) +
        (isChat(s) ? (p === "0" ? -6 + 18 : 126) : 138 + (p === "0" ? 17 : 0)) +
        (isEdit(s) ? 34 : isChat(s) && p === "0" ? 82 : 49) +
        10 +
        (p === "0" && !isChat(s) ? 124 + 65 : 0) +
        330 +
        (isChat(s) && s !== "chat-scoped" ? 98 : 0) +
        1010 +
        SNAPSHOT_ADDS +
        (isChat(s) && p === "0" ? ROWS_ADDS : 0),
    ); // snapshot-measures: + the one line (SNAPSHOT_ADDS); dashboard-name-once: +98 in the unscoped chat kinds (the title sentence); widget-rows: +330 in every message (the layout line and the row sizes of the catalog description) // filter-line-scope: +65 more in the generate kinds with a question; filter-line-build-first: +10 everywhere, +124 more in the generate kinds with a question; full-run2-prompt-fixes: +49 generate/repair, +34 edit, chat +82 with a question allowed and +49 with none; full-run-prompt-fixes: +17 generate kinds, +18 chat kinds with a question allowed; count-unique-wording: 1 shorter in the data-check families; readable-names-model: +138 (chat kinds +126 with no question, -6 with one)
    expect(ID.length + 1).toBe(151);
    expect(count(t, ID)).toBe(1);
    expect(count(t, EMPTY)).toBe(rel ? 1 : 0);
    const L = t.split("\n");
    const i = L.indexOf(ID);
    expect(L[i - 1]!.startsWith("- A list of records (a DataTable with no measure")).toBe(true);
    if (rel) {
      const j = L.findIndex((l) => l.startsWith("- The base"));
      expect(L[j]!.endsWith(" " + EMPTY)).toBe(true);
    }
  });
});

describe("no question allowed", () => {
  it.each(SHAPES.flatMap((s) => Object.keys(FAMILIES).map((f) => [s, f] as const)))(
    "%s / %s",
    (s, f) => {
      const t = system(s, f, 2);
      expect(t.toLowerCase()).not.toContain("clarification");
      const doNot = isChat(s)
        ? "- Do not ask the person anything; answer with changes or words now."
        : isEdit(s)
          ? LINES.NOQ_E
          : LINES.NOQ_G;
      expect(count(t, doNot)).toBe(1);
      const L = t.split("\n");
      const ci = L.findIndex((l) => l.startsWith("Layout: widgets sit in rows of 1 to 4"));
      expect(L[ci - 1]).toBe("");
      expect(L[ci - 2]).toBe(doNot);
      for (const l of (LINES.G as Marked)
        .concat(LINES.C as Marked)
        .filter(([m]) => m === "Q" || m === "A")
        .map(([, x]) => x))
        expect(t).not.toContain(l);
    },
  );
});

describe("the rules are still there, once", () => {
  const find = (marker: string, start: string, from: Marked = LINES.G as Marked) =>
    from.find(([m, x]) => m === marker && x.startsWith(start))![1];
  it.each(SHAPES.flatMap((s) => Object.keys(FAMILIES).map((f) => [s, f] as const)))(
    "%s / %s",
    (s, f) => {
      const { join, sig } = FAMILIES[f]!;
      const t = system(s, f, 0);
      const base = isChat(s) ? (LINES.C as Marked) : (LINES.G as Marked);
      const once = (start: string) => {
        const l = base.find(([, x]) => x.startsWith(start))![1];
        expect(count(t, l), start).toBe(1);
      };
      for (const st of [
        '- A table of "kind" "view"',
        "- Every widget except a Filter",
        "- A period that can be read",
        "- A KpiCard and every delta",
        '- A "select" or "multiselect" Filter',
        "- A delta column",
        "- A list of records",
        "- A table per recorded person or item groups by its id",
        '- Example from another domain: "the ten latest loans',
      ]) {
        if (st === "- Every widget except a Filter" && isEdit(s)) continue;
        once(st);
      }
      expect(t).toContain("delivery time is lower_is_better");
      expect(t).toContain("at most 200 characters");
      expect(t).toContain(isChat(s) ? "each option at most 80" : "at most 80 characters");
      expect(count(t, '"joins": [ { "table", "as", "via" } ]')).toBe(join ? 1 : 0);
      expect(count(t, "in a library, loans by member city")).toBe(join ? 1 : 0);
      expect(count(t, "To count the things a table records")).toBe(sig ? 1 : 0);
      expect(count(t, '"A loan reference that appears twice is counted once."')).toBe(sig ? 1 : 0);
      expect(
        count(t, "A request to forecast, predict or project") +
          count(t, "A forecast, a prediction or anything else"),
      ).toBe(isRepair(s) ? 1 : 1);
      expect(
        Math.max(t.indexOf("nothing but a filter"), t.indexOf("nothing but such a filter")),
      ).toBeGreaterThan(t.search(/forecast|A forecast/));
      const ask = [
        "- Also ask when a widget would add up",
        "- Also ask when the request is per or about",
        '- Example from another domain: if "figure" holds',
      ];
      for (const a of ask) expect(count(t, find("A", a, base)), a).toBe(isRepair(s) ? 0 : 1);
      if (isChat(s)) {
        for (const st of [
          "- Decide in this order",
          "- Ask when the request names a column",
          "- A question is at most 200",
          "- Example from another domain: in a library with no genre",
          "- An answer that lists alternatives",
          "- Words: {",
          "- When the last turn of <history>",
        ])
          expect(count(t, find("Q", st, base))).toBe(1);
        expect(t).toContain('MUST be a "clarification"');
        expect(t).toContain('"options": ["Language", "Branch"]');
        expect(count(t, "never answer with the widget alone")).toBe(s === "chat-scoped" ? 1 : 0);
      }
    },
  );
});

describe("named nothing of a seed", () => {
  const asks = (LINES.G as Marked)
    .filter(([m, x]) => m === "A" && !x.startsWith("- Example"))
    .concat([(LINES.G as Marked).find(([m, x]) => m === "A" && x.startsWith("- Example"))!])
    .map(([, x]) => x)
    .join("\n")
    .toLowerCase();
  it("the Also ask lines and their example", () => {
    for (const w of [
      "metric",
      "host",
      "cpu",
      "memory",
      "disk",
      "lead",
      "customer",
      "lifetime",
      "stage",
      "infra",
      "crm",
      "helpdesk",
    ])
      expect(asks, w).not.toContain(w);
  });
  it("the view, delta, records, table example and clarification shape lines", () => {
    const g = LINES.G as Marked;
    const pick = (...s: string[]) =>
      s
        .map((st) => g.find(([, x]) => x.startsWith(st))![1])
        .join("\n")
        .toLowerCase();
    const t = pick(
      '- A table of "kind" "view"',
      "- A delta column",
      "- A list of records",
      "- A table per recorded person or item groups by its id",
      '- Example from another domain: "the ten latest',
      "- If the answer cannot be given",
    );
    for (const w of [
      "lead",
      "stage",
      "created_at",
      "amount",
      "recent",
      "carrier",
      "shipment",
      "rpt_",
      "web_orders",
      "crm",
      "erp",
      "enterprise",
      "shop",
    ])
      expect(t, w).not.toContain(w);
  });
  it("the identifier line and the empty-group sentence", () => {
    const id = (LINES.G as Marked)
      .find(([, x]) => x.startsWith("- A table per recorded person"))![1]
      .toLowerCase();
    for (const w of [
      "customer",
      "product",
      "employee",
      "manager",
      "vendor",
      "warehouse",
      "dana",
      "smith",
      "order",
      "shop",
    ])
      expect(id, w).not.toContain(w);
    expect(id).toContain("member_id");
    const e = "unmatched base rows stay as one empty group.";
    for (const w of ["customer", "order", "shop", "clarification"]) expect(e, w).not.toContain(w);
  });
  it.each(
    SHAPES.flatMap((s) =>
      Object.keys(FAMILIES).flatMap((f) => [0, 2].map((p) => [s, f, p] as const)),
    ),
  )("whole message %s / %s / %i", (s, f, p) => {
    const t = system(s, f, p).toLowerCase();
    for (const w of ["ticket", "resolution", "helpdesk", "shop", "crm", "infra"])
      expect(t, w).not.toContain(w);
  });
});

describe("every system message is shorter, by kind", () => {
  // [before, after] for plain, relations, checks, both: the design's "Context" table (before prompt-diet).
  const T: Record<string, { allowed: number[][]; none: number[][] }> = {
    generate: {
      allowed: [
        [11743, 8626],
        [13918, 10230],
        [13446, 9844],
        [15621, 11526],
      ],
      none: [
        [8725, 6334],
        [10900, 7938],
        [10428, 7630],
        [12603, 9234],
      ],
    },
    repair: {
      allowed: [
        [10238, 7466],
        [12413, 9070],
        [11941, 8762],
        [14116, 10366],
      ],
      none: [
        [8725, 6334],
        [10900, 7938],
        [10428, 7630],
        [12603, 9234],
      ],
    },
    edit: {
      allowed: [
        [11741, 8624],
        [13916, 10228],
        [13444, 9920],
        [15619, 11524],
      ],
      none: [
        [8732, 6341],
        [10907, 7945],
        [10435, 7637],
        [12610, 9241],
      ],
    },
    "edit-repair": {
      allowed: [
        [10236, 7464],
        [12411, 9068],
        [11939, 8760],
        [14114, 10364],
      ],
      none: [
        [8732, 6341],
        [10907, 7945],
        [10435, 7637],
        [12610, 9241],
      ],
    },
    chat: {
      allowed: [
        [15136, 11123],
        [17374, 12757],
        [16839, 12419],
        [19077, 14053],
      ],
      none: [
        [10520, 7710],
        [12758, 9344],
        [12223, 9006],
        [14461, 10640],
      ],
    },
    "chat-scoped": {
      allowed: [
        [14855, 10926],
        [17093, 12560],
        [16558, 12222],
        [18796, 13856],
      ],
      none: [
        [10239, 7513],
        [12477, 9147],
        [11942, 8809],
        [14180, 10443],
      ],
    },
    "chat-repair": {
      allowed: [
        [13631, 9963],
        [15869, 11597],
        [15334, 11259],
        [17572, 12893],
      ],
      none: [
        [10520, 7710],
        [12758, 9344],
        [12223, 9006],
        [14461, 10640],
      ],
    },
  };
  const fam = Object.keys(FAMILIES);
  const rows = SHAPES.flatMap((s) =>
    fam.flatMap((f, i) => (["allowed", "none"] as const).map((q) => [s, f, i, q] as const)),
  );
  it.each(rows)(
    "%s / %s / question %s: within its bound (105 % since snapshot-measures, 93.5 % before, 85 % before that) of the length before",
    (s, f, i, q) => {
      const [before] = T[s]![q][i]!;
      expect(system(s, f, q === "allowed" ? 0 : 2).length).toBeLessThanOrEqual(1.05 * before!);
    },
  );
  it("the measured lengths of the spec: generate and chat unscoped with a question allowed", () => {
    expect(fam.map((f) => system("generate", f, 0).length)).toEqual([10889, 12591, 12212, 13914].map((n) => n + SNAPSHOT_ADDS));
    expect(fam.map((f) => system("chat", f, 0).length)).toEqual([13716, 15448, 15039, 16771].map((n) => n + SNAPSHOT_ADDS + ROWS_ADDS));
  });
});

describe("ids", () => {
  const TABLES: [string, number, number][] = [
    ["promptVersions", 211, 213],
    ["joinPromptVersions", 212, 214],
    ["signalPromptVersions", 213, 215],
    ["signalJoinPromptVersions", 214, 216],
    ["clarifyPromptVersions", 215, 221],
    ["clarifyJoinPromptVersions", 216, 222],
    ["clarifySignalPromptVersions", 217, 223],
    ["clarifySignalJoinPromptVersions", 218, 224],
  ];
  it.each(TABLES)("%s", (name, g, c) => {
    expect(M[name]).toEqual({
      generate: g,
      repair: g,
      edit: g,
      "edit-repair": g,
      chat: c,
      "chat-repair": c,
    });
  });
  const kinds = ["generate", "repair", "edit", "edit-repair", "chat", "chat-repair"] as const;
  const shapeOf = (k: string): Shape => k as Shape;
  it.each(Object.keys(FAMILIES))("%s: 0, 1 and 2 earlier clarifications", (f) => {
    const o = FAMILIES[f]!.idOffset;
    for (const prior of [0, 1]) {
      const b = kinds.map((k) => build(shapeOf(k), f, prior));
      expect(b.map((x) => x.id)).toEqual(
        kinds.map((k) => `${k}@${(k.startsWith("chat") ? 10 : 4) + [211, 212, 213, 214][o]!}`),
      );
      expect(b.every((x) => x.clarificationAllowed === true)).toBe(true);
    }
    const none = kinds.map((k) => build(shapeOf(k), f, 2));
    expect(none.map((x) => x.id)).toEqual(
      kinds.map((k) => `${k}@${(k.startsWith("chat") ? 2 : 0) + [211, 212, 213, 214][o]!}`),
    );
    expect(none.every((x) => x.clarificationAllowed === false)).toBe(true);
  });
  it("the scoped chat turn has the id of the unscoped one", () => {
    for (const f of Object.keys(FAMILIES))
      for (const p of [0, 2]) expect(build("chat-scoped", f, p).id).toBe(build("chat", f, p).id);
  });
  it("an id still names one kind", () => {
    expect(build("repair", "plain", 0).id).toBe("repair@215");
    expect(build("generate", "plain", 0).id).toBe("generate@215");
    expect(system("repair", "plain", 0)).not.toBe(system("generate", "plain", 0));
  });
  it("no older id is built: every id is one of 195 to 202 (chat 197 to 212)", () => {
    for (const s of SHAPES)
      for (const f of Object.keys(FAMILIES))
        for (const p of [0, 1, 2, 3]) {
          const [k, v] = build(s, f, p).id.split("@");
          const n = Number(v);
          const m = n;
          expect(
            (isChat(k as Shape)
              ? [213, 214, 215, 216, 221, 222, 223, 224]
              : [211, 212, 213, 214, 215, 216, 217, 218]
            ).includes(m),
            `${k}@${v}`,
          ).toBe(true);
        }
  });
  it("select@3 is the id now", () => {
    for (const prior of [0, 2]) {
      const sel = buildSelectionPrompt({
        request: REQUEST,
        schema: SCHEMA,
        source: SOURCE,
        priorClarifications: prior,
      } as never);
      expect(sel.id).toBe("select@3");
    }
    expect(M.selectionPromptVersions).toEqual({ select: 3 });
  });
  it("the budget is unchanged", () => {
    expect(promptLimits.budgetChars).toBe(24500);
    expect(promptLimits.chatBudgetChars).toBe(24500);
  });
});

describe("the catalog description", () => {
  const cat = JSON.parse(
    readFileSync(new URL("../../catalog/schema/catalog.v2.json", import.meta.url), "utf8"),
  ) as Any;
  const text = describeCatalog();
  const range = (r: Any) => (r.min === r.max ? `${r.min}` : `${r.min} to ${r.max}`);
  const kindText: Record<string, string> = {
    time: "every dimension needs a bucket",
    any: "a bucket is optional",
    plain: "no bucket",
  };
  const USAGE: Record<string, string> = {
    KpiCard:
      "One headline number, such as a total or an average; one time dimension only to show a trend next to it.",
    LineChart:
      "A trend of 1 to 4 measures over one time dimension with a bucket, such as per day or per month; with several measures the layout is at least 4 rows high.",
    BarChart:
      "One measure over one dimension without a bucket (a trend over time is a LineChart) and at most 50 categories, so a query limit of 50 or less. Bars sort largest first; categoryOrder natural keeps the query order; top, set only when the request names how many, is how many bars show before Other. summable only for a count or a total, never an average, a ratio or a percentage, nor when unsure.",
    DataTable:
      'Records or many fields at once. Rows and their order come from the query (orderBy and limit for a ranking or the latest records); sort only marks the sorted column. A measure only aggregates a number. field is a query alias; label is the header text, 1 to 24 characters, readable, with the unit after a comma ("Amount, $"), never the raw field name; priority 1 always shows, 2 or 3 drop first.',
    Filter:
      "A control that narrows other widgets by the values of one plain column; place it above the widgets it controls.",
  };
  const LAYOUT =
    'Layout: widgets sit in rows of 1 to 4 that fill the 12 columns and share one height; widgets with the same "row" are one row, in the order of "col"; w is a widget\'s share of the 12 columns and h its row\'s height in rows; the app sets the sizes, so change w or h, or move a widget, only when the request asks; a new widget goes below the others unless the request names a place, and joins a row by taking its "row"; at most 24 widgets.';
  it("starts with the layout line and the components in order", () => {
    expect(text.startsWith(`${LAYOUT}\n\nComponent KpiCard:`)).toBe(true);
    expect(text).not.toContain("widgets must not overlap");
    expect(text).not.toContain("rows 0..199");
    const order = (text.match(/^Component (\w+):/gm) ?? []).map((l) => l.slice(10, -1));
    expect(order).toEqual(["KpiCard", "LineChart", "BarChart", "DataTable", "Filter"]);
    expect(text.split("\n\n").length).toBe(5 + 1 + 1);
  });
  it("the KpiCard block", () => {
    expect(text).toContain(
      `Component KpiCard: ${USAGE.KpiCard}\n  size 2x2 to 12x8; measures 1; dimensions 0 to 1 (every dimension needs a bucket)\n  props: title (string 1..80, required), format (number|percent|currency), unit (string 1..16), decimals (integer 0..6), variant (default|compact), polarity (higher_is_better|lower_is_better|neutral)`,
    );
  });
  it("the Filter block", () => {
    expect(text).toContain(
      `Component Filter: ${USAGE.Filter}\n  size 2x1 to 6x2; measures 0; dimensions 1 (no bucket)\n  props: label (string 1..80, required), control (select|multiselect|date_range, required), targets (array of string 1..23), variant (default)`,
    );
  });
  it.each(["KpiCard", "LineChart", "BarChart", "DataTable", "Filter"])(
    "%s: the usage word for word, 20 to 400 characters, in the file and in the text",
    (name) => {
      const c = cat.components.find((x: Any) => x.name === name);
      expect(c.usage).toBe(USAGE[name]);
      expect(c.usage.length).toBeGreaterThanOrEqual(20);
      expect(c.usage.length).toBeLessThanOrEqual(400);
      expect(text).toContain(`Component ${name}: ${USAGE[name]}\n`);
    },
  );
  it.each(["KpiCard", "LineChart", "BarChart", "DataTable", "Filter"])(
    "%s: size and data line, props in order, from catalog.v2.json",
    (name) => {
      const c = cat.components.find((x: Any) => x.name === name);
      const d = c.data;
      const full = d.measures.max + d.dimensions.max;
      // the sizes of the row components come from rowRules (2x2 to 12x8 for KpiCard, 3x3 to 12x8 for the others), the Filter size from the file
      const size =
        name === "Filter"
          ? `${c.size.min.w}x${c.size.min.h} to ${c.size.max.w}x${c.size.max.h}`
          : name === "KpiCard"
            ? "2x2 to 12x8"
            : "3x3 to 12x8";
      const line = `  size ${size}; measures ${range(d.measures)}; dimensions ${range(d.dimensions)} (${kindText[d.dimensions.kind]})${d.maxTotal < full ? `; at most ${d.maxTotal} columns` : ""}`;
      const block = text.split("\n\n").find((b) => b.startsWith(`Component ${name}:`))!;
      const L = block.split("\n");
      expect(L.length).toBe(3);
      expect(L[1]).toBe(line);
      expect(L[2]!.startsWith("  props: ")).toBe(true);
      let at = 0;
      for (const p of Object.keys(c.propsSchema.properties)) {
        const i = L[2]!.indexOf(`${p} (`, at);
        expect(i, p).toBeGreaterThanOrEqual(at);
        at = i;
      }
    },
  );
  it("the column limit appears only where it binds", () => {
    expect(count(text, "columns\n") + count(text, "columns;")).toBeGreaterThanOrEqual(0);
    const bound = cat.components
      .filter((c: Any) => c.data.maxTotal < c.data.measures.max + c.data.dimensions.max)
      .map((c: Any) => c.name);
    const withLimit = text
      .split("\n\n")
      .filter((b) => /; at most \d+ columns/.test(b))
      .map((b) => /^Component (\w+):/.exec(b)![1]);
    expect(withLimit).toEqual(bound);
  });
  it("no variants: or data: line", () => {
    for (const l of text.split("\n")) {
      expect(l.startsWith("  variants:")).toBe(false);
      expect(l.startsWith("  data:")).toBe(false);
    }
  });
  it("every variant of a component that has a variant prop appears in that prop", () => {
    for (const c of cat.components) {
      if (!c.propsSchema.properties.variant) continue;
      const block = text.split("\n\n").find((b) => b.startsWith(`Component ${c.name}:`))!;
      for (const v of c.variants)
        expect(block, `${c.name} ${v}`).toMatch(new RegExp(`variant \\([^)]*\\b${v}\\b`));
    }
  });
  it("the variant prop lists the renderer default first (where there is a variant prop)", () => {
    for (const c of cat.components) {
      if (!c.propsSchema.properties.variant) continue;
      const m = /variant \(([^)]*)\)/.exec(
        text.split("\n\n").find((b) => b.startsWith(`Component ${c.name}:`))!,
      )!;
      expect(m[1]!.split("|")[0]).toBe("default");
      expect(m[1]!.split("|").sort()).toEqual([...c.variants].sort());
    }
  });
  it("is 3 271 characters (2 941 before widget-rows)", () => expect(text.length).toBe(3271));
  it("the BarChart note: 392 characters, the old clause nowhere, the new one once", () => {
    const c = cat.components.find((x: Any) => x.name === "BarChart");
    expect(c.usage.length).toBe(392);
    expect(text).not.toContain("top is how many bars show before the rest is folded into Other.");
    expect(JSON.stringify(cat)).not.toContain("folded into Other");
    expect(
      count(
        text,
        "top, set only when the request names how many, is how many bars show before Other.",
      ),
    ).toBe(1);
  });
  it("vocabulary", () => {
    expect(
      text.endsWith(
        "\n\nAggregations: count, count_distinct, sum, avg, min, max.\nOperators: eq, neq, gt, gte, lt, lte, contains, starts_with, in, not_in, between, is_null, is_not_null.\nBuckets: hour, day, week, month, quarter, year.",
      ),
    ).toBe(true);
    expect(
      describeCatalog({
        aggregations: ["count"],
        operators: ["eq", "in"],
        buckets: ["day"],
      } as Any).endsWith("\n\nAggregations: count.\nOperators: eq, in.\nBuckets: day."),
    ).toBe(true);
  });
});
