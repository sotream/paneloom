import { ROWS_LINE } from "./tester-answer-coverage-lines.js";
import { describe, expect, it } from "vitest";
import * as model from "../src/index.js";
import { buildSelectionPrompt, chatTurn, generateDashboard, loadModelConfig, parseModelOutput, promptLimits, type BuildPromptInput, type SchemaInput } from "../src/index.js";
import { buildPrompt } from "./tester-keep-money-lines.js";
import { D, bigSchema, isSelection, pick, scripted, tbl } from "./tester-select-helpers.js";
import { REQUEST, SCHEMA, SOURCE, json } from "./helpers.js";

/*
 * Black-box tests of prompt-rules-mixed-value-and-entities (model-prompt: the three ADDED requirements; prompt-builder: "Prompt versions of
 * the question and widget rules", "Limits and input checks"; ollama-client: numCtx 16384; table-selection: "The schema of step 2"),
 * written by the tester from the spec text only. The rule lines are copied word for word from the spec.
 * prompt-diet: the lines and ids of model-prompt "The shortened system text" (the size of a question is in the clarification shape line,
 * SIZE and CHAT_SIZE) and prompt-builder "Prompt versions of the shortened text".
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const M = model as Any;

const SIZE =
  '- If the answer cannot be given without a choice from the user, reply instead with { "clarification": { "question": <at most 200 characters>, "options": [<2 to 4 strings of at most 80 characters, each one choice in a few words that does not explain it>] } }. Ask when the request names no measure or criterion that the schema can answer (for example "the best ones" without saying best by what); otherwise do not ask.';
const CHAT_SHAPE =
  '- If the request cannot be done without a choice from the person, reply instead with { "outcome": "clarification", "clarification": { "question": <string>, "options": [<2 or 3 strings>] } } and nothing else. The chosen option comes back as the next message.';
const CHAT_SIZE =
  "- A question is at most 200 characters and each option at most 80: an option names one choice in a few words and does not explain it.";
const ASK = [
  "- Also ask when a widget would add up, average or rank a number column that holds different kinds of quantity, told apart by another column whose values name what each row measures, and the request names no kind: the options are those kinds. Never mix kinds or pick one yourself. A request that names a kind is answered, counting rows is not affected. A column that only gives the unit of one quantity (grams or kilograms) is not such a column: answer, and show the unit.",
  "- Also ask when the request is per or about a kind of thing that no table of the schema records and no column identifies. Never let the rows of another table, the rows with one status, or a name column stand in for that thing. The question says what the data does not hold; the options are what it can show instead. A thing the schema has under another name, or a column that plainly means it, is answered.",
  '- Example from another domain: if "figure" holds temperature, rainfall or wind speed, told apart by "kind", "average figure per station" asks "Which figure?" with those three options, while "average rainfall per station" is answered. In a clinic with only an appointments table and no patient column, "cost per patient" is a question that says there is no patient in the data and offers cost per doctor or per month; finished appointments are not patients.',
];
const VIEW =
  '- A table of "kind" "view" is a stored query: when a view holds every column and row the request needs, query the view, not its base tables.';
const TABLE = [
  '- A delta column shows the change of its field against "previous" (an alias that needs no column of its own), not the value; its alias gets no second, plain column.',
  '- A list of records (a DataTable with no measure, a dimension per column) shows a date as stored, with no "bucket": a bucket groups rows by period for counts and totals, not to show when one record happened.',
  "- A table per recorded person or item groups by its id and shows its name beside it, as two can share a name: loans per member has member_id and name.",
  '- Example from another domain: "the ten latest loans with title and date" has the dimensions title and loaned_at (no bucket), ordered by loaned_at desc, limit 10; "late days against the average late days, per branch" has one delta column (field late_days, "previous" avg_late_days) and no other column late_days.',
];
const ALL = [SIZE, CHAT_SHAPE, CHAT_SIZE, ...ASK, VIEW, ...TABLE];
const QUERY = "- A query is {";

// the families: plain, relations, data checks, both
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
const FAMILIES: [string, SchemaInput, number, number][] = [
  ["plain", PLAIN, 0, 0],
  ["relations", REL, 1, 1],
  ["signals", SIG, 2, 2],
  ["both", BOTH, 3, 3],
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
const build = (kind: string, schema: SchemaInput, priorClarifications: number) =>
  buildPrompt({ ...KINDS[kind]!, schema, source: SOURCE, priorClarifications } as BuildPromptInput);
const sysLines = (kind: string, schema: SchemaInput, prior: number) =>
  build(kind, schema, prior).messages[0]!.content.split("\n");
const count = (lines: string[], l: string) => lines.filter((x) => x === l).length;
const strip = (text: string, lines: string[]) =>
  lines.reduce((t, l) => t.split(l + "\n").join(""), text);
const isChat = (k: string) => k.startsWith("chat");
const ASKING = ["generate", "edit", "chat"];

describe("ids and version tables", () => {
  const T: [string, number[]][] = [
    ["promptVersions", [211, 213]],
    ["joinPromptVersions", [212, 214]],
    ["signalPromptVersions", [213, 215]],
    ["signalJoinPromptVersions", [214, 216]],
    ["clarifyPromptVersions", [215, 221]],
    ["clarifyJoinPromptVersions", [216, 222]],
    ["clarifySignalPromptVersions", [217, 223]],
    ["clarifySignalJoinPromptVersions", [218, 224]],
  ];
  it.each(T)("%s", (name, [g, c]) => {
    expect(M[name]).toEqual({
      generate: g,
      repair: g,
      edit: g,
      "edit-repair": g,
      chat: c,
      "chat-repair": c,
    });
  });
  it.each(FAMILIES)("%s family: ids with 0, 1 and 2 earlier clarifications", (_n, schema, fam) => {
    for (const prior of [0, 1]) {
      const b = kinds.map((k) => build(k, schema, prior));
      expect(b.map((x) => x.id)).toEqual(
        kinds.map((k) => `${k}@${[211, 212, 213, 214][fam]! - (isChat(k) ? -10 : -4)}`),
      );
      expect(b.every((x) => x.clarificationAllowed === true)).toBe(true);
    }
    const none = kinds.map((k) => build(k, schema, 2));
    expect(none.map((x) => x.id)).toEqual(
      kinds.map((k) => `${k}@${[211, 212, 213, 214][fam]! - (isChat(k) ? -2 : 0)}`),
    );
    expect(none.every((x) => x.clarificationAllowed === false)).toBe(true);
  });
  it("ids 11 to 14 (chat 9 to 12) are never built", () => {
    const seen = new Set<string>();
    for (const [, s] of FAMILIES)
      for (const k of kinds) for (const p of [0, 2]) seen.add(build(k, s, p).id);
    for (const id of seen) {
      const [k, v] = id.split("@");
      expect(Number(v) >= 15 || (isChat(k!) && Number(v) >= 13)).toBe(true);
    }
  });
  it("select@3 carries none of the lines", () => {
    const s = buildSelectionPrompt({ request: REQUEST, schema: SCHEMA, source: SOURCE } as never);
    expect(s.id).toBe("select@3");
    const text = s.messages.map((m) => m.content).join("\n");
    for (const l of ALL) expect(text).not.toContain(l);
    expect(M.selectionPromptVersions).toEqual({ select: 3 });
  });
});

describe("the lines, word for word and in place", () => {
  describe.each(FAMILIES)("%s family", (_n, schema) => {
    it.each(kinds)("%s with a question allowed", (k) => {
      const L = sysLines(k, schema, 0);
      for (const l of [VIEW, ...TABLE]) expect(count(L, l), l.slice(0, 40)).toBe(1);
      expect(count(L, isChat(k) ? CHAT_SHAPE : SIZE)).toBe(1);
      expect(count(L, isChat(k) ? CHAT_SIZE : "x-none")).toBe(isChat(k) ? 1 : 0);
      expect(count(L, isChat(k) ? SIZE : CHAT_SHAPE)).toBe(0);
      for (const l of ASK) expect(count(L, l)).toBe(ASKING.includes(k) ? 1 : 0);
      // the clarification shape (with the size of a question) and the ask lines
      const si = L.indexOf(isChat(k) ? CHAT_SHAPE : SIZE);
      if (isChat(k)) {
        expect(L[si - 1]!.startsWith("- Decide in this order")).toBe(true);
      } else {
        expect(L[si - 1]).toBe("");
      }
      if (ASKING.includes(k)) {
        if (isChat(k)) {
          const ai = L.findIndex((x) =>
            x.startsWith(
              "- Ask when the request names a column, a table or a measure that the schema does not have",
            ),
          );
          expect(L[si + 1]).toBe(CHAT_SIZE);
          expect(L[si + 2]).toBe(ROWS_LINE);
          expect(ai).toBe(si + 3);
          expect(ai).toBeGreaterThan(-1);
          expect(L.slice(ai + 1, ai + 4)).toEqual(ASK);
        } else {
          expect(L.slice(si + 1, si + 4)).toEqual(ASK);
        }
      }
    });
    it.each(kinds)("%s: the view and table lines, with 0 and 2 earlier clarifications", (k) => {
      for (const prior of [0, 2]) {
        const L = sysLines(k, schema, prior);
        const vi = L.findIndex((x) => x.startsWith(QUERY));
        expect(vi).toBeGreaterThan(-1);
        expect(L[vi + 1]).toBe(VIEW);
        const fi = L.findIndex((x) => x.startsWith('- A "select" or "multiselect" Filter'));
        expect(fi).toBeGreaterThan(-1);
        expect(L.slice(fi + 1, fi + 1 + TABLE.length)).toEqual(TABLE);
        for (const l of [VIEW, ...TABLE]) expect(count(L, l)).toBe(1);
      }
    });
    it.each(kinds)(
      "%s with no question allowed: no size line, no ask lines, no clarification",
      (k) => {
        const text = build(k, schema, 2)
          .messages.map((m) => m.content)
          .join("\n");
        for (const l of [SIZE, CHAT_SHAPE, CHAT_SIZE, ...ASK]) expect(text).not.toContain(l);
        expect(text.toLowerCase()).not.toContain("clarification");
        expect(text).not.toContain("Also ask when");
      },
    );
    it.each(kinds)(
      "%s: with the lines removed the question-allowed text equals the one-clarification text and the rest is stable",
      (k) => {
        const a = strip(build(k, schema, 0).messages[0]!.content, ALL);
        const b = strip(build(k, schema, 1).messages[0]!.content, ALL);
        expect(a).toBe(b);
      },
    );
  });
  it("a repair's system text is its generate's without the three lines, and the same with no question allowed", () => {
    for (const [, s] of FAMILIES) {
      for (const [r, g] of [
        ["repair", "generate"],
        ["edit-repair", "edit"],
        ["chat-repair", "chat"],
      ] as const) {
        const rs = build(r, s, 0).messages[0]!.content;
        const gs = build(g, s, 0).messages[0]!.content;
        expect(rs).toBe(strip(gs, ASK));
        expect(rs).toContain(isChat(r) ? CHAT_SHAPE : SIZE);
        if (isChat(r)) expect(rs).toContain(CHAT_SIZE);
        expect(build(r, s, 2).messages[0]!.content).toBe(build(g, s, 2).messages[0]!.content);
      }
    }
  });
});

describe("general, not tailored", () => {
  const ask = ASK.join("\n");
  it("no seed word in the three ask lines", () => {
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
      expect(ask.toLowerCase(), w).not.toContain(w);
  });
  it("no seed word in the view, table and size lines", () => {
    const t = [SIZE, CHAT_SHAPE, CHAT_SIZE, VIEW, ...TABLE].join("\n").toLowerCase();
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
  it("the view and table lines do not say clarification; the lines the prompt holds are the ones above", () => {
    expect([VIEW, ...TABLE].join("\n").toLowerCase()).not.toContain("clarification");
    // what the built message holds in the places of the lines equals the spec text (guards against a near copy)
    const L = sysLines("generate", PLAIN, 0);
    const i = L.indexOf(SIZE);
    expect(L.slice(i, i + 4)).toEqual([SIZE, ...ASK]);
  });
  it("the ask lines are not in sharedRules: they never appear in a message that allows no question", () => {
    for (const k of kinds)
      expect(build(k, PLAIN, 2).messages[0]!.content).not.toContain(ASK[0]!.slice(0, 30));
  });
  it("describeCatalog is unchanged by the lines", () => {
    const c = M.describeCatalog?.() ?? undefined;
    if (typeof c === "string") for (const l of ALL) expect(c).not.toContain(l);
  });
});

describe("the size line against the parser", () => {
  const c = (q: string, o: string[]) =>
    parseModelOutput(JSON.stringify({ clarification: { question: q, options: o } }));
  it("200 and 80 are valid", () => {
    expect(c("Q".repeat(200), ["a".repeat(80), "b"]).ok).toBe(true);
  });
  it("201 and 81 are invalid_clarification", () => {
    for (const r of [c("Q".repeat(201), ["a", "b"]), c("Q", ["a".repeat(81), "b"])])
      expect(r.ok === false && r.error.code).toBe("invalid_clarification");
  });
});

describe("budget and limits", () => {
  it("promptLimits", () => {
    expect(promptLimits).toMatchObject({
      requestChars: 2000,
      instructionChars: 1000,
      budgetChars: 24500,
      tablesMax: 50,
      columnsPerTableMax: 60,
      samplesPerColumn: 5,
      sampleChars: 60,
      previousOutputChars: 6000,
      issuesMax: 50,
    });
  });
  it("selectionLimits keeps its budget of 20000", () => {
    expect(M.selectionLimits.budgetChars).toBe(20000);
  });
  it("big schemas are cut at 24500", () => {
    const schema: SchemaInput = {
      tables: Array.from({ length: 80 }, (_, i) =>
        tbl(
          `t${i}`,
          Array.from({ length: 70 }, (_, c) => `col_${c}`),
        ),
      ),
    } as Any;
    const b = build("generate", schema, 0);
    expect(b.stats.chars).toBeLessThanOrEqual(24500);
    expect(b.stats.chars).toBeGreaterThan(20000);
    expect(b.stats.tablesIncluded + b.stats.tablesOmitted).toBe(80);
    expect(b.stats.truncated).toBe(true);
  });
  it("a table cut by the larger text: the lines count toward the budget", () => {
    const mk = (n: number): SchemaInput =>
      ({
        tables: Array.from({ length: n }, (_, i) =>
          tbl(
            `tab_${i}`,
            Array.from({ length: 12 }, (_, c) => `column_${c}`),
          ),
        ),
      }) as Any;
    const omitted = (n: number, prior: number) =>
      build("generate", mk(n), prior).stats.tablesOmitted;
    let n = 1;
    while (n < 400 && omitted(n, 2) === 0) n++;
    // a schema that fits with no question allowed but loses a table with the question lines added (the lines are 2 000+ characters)
    let found = false;
    for (let m = 1; m <= n; m++) if (omitted(m, 2) === 0 && omitted(m, 0) > 0) found = true;
    expect(found).toBe(true);
    for (let m = 1; m <= n; m++) expect(omitted(m, 0)).toBeGreaterThanOrEqual(omitted(m, 2));
  });
  it("that cut starts selection in the flow", async () => {
    const mk = (n: number): SchemaInput =>
      ({
        tables: Array.from({ length: n }, (_, i) =>
          tbl(
            `tab_${i}`,
            Array.from({ length: 12 }, (_, c) => `column_${c}`),
          ),
        ),
      }) as Any;
    let m = 1;
    while (
      m < 400 &&
      !(
        build("generate", mk(m), 2).stats.tablesOmitted === 0 &&
        build("generate", mk(m), 0).stats.tablesOmitted > 0
      )
    )
      m++;
    expect(m).toBeLessThan(400);
    const p = scripted(pick("tab_0"), json(D));
    await generateDashboard({
      request: REQUEST,
      schema: mk(m),
      source: SOURCE,
      provider: p,
    } as never);
    expect(p.calls.some(isSelection)).toBe(true);
  });
});

describe("Ollama default context", () => {
  it("numCtx defaults to 16384", () => {
    const r = loadModelConfig({});
    expect(r.ok && r.config.ollama.numCtx).toBe(16384);
    const e = loadModelConfig({ OLLAMA_NUM_CTX: "" });
    expect(e.ok && e.config.ollama.numCtx).toBe(16384);
    const o = loadModelConfig({ OLLAMA_NUM_CTX: "4096" });
    expect(o.ok && o.config.ollama.numCtx).toBe(4096);
  });
});

describe("step 2 keeps chosen and pinned tables by cutting columns", () => {
  const wide = (name: string, n: number): SchemaInput["tables"][number] =>
    ({
      name,
      kind: "table",
      columns: [
        { name: "id", type: "number" },
        { name: `${name}_ref_id`, type: "number" },
        ...Array.from({ length: n }, (_, c) => ({
          name: `a_rather_long_column_name_number_${c}`,
          type: "text" as const,
        })),
        { name: "revenue", type: "number" },
      ],
    }) as Any;
  const fillers = Array.from({ length: 40 }, (_, i) => wide(`filler_${i}`, 10));
  const schema: SchemaInput = {
    tables: [...fillers, wide("orders", 58), wide("customers", 58), wide("regions", 58)],
  };
  const block = (content: string) =>
    JSON.parse(content.split("<schema>\n")[1]!.split("\n</schema>")[0]!) as {
      tables: { name: string; columns: { name: string }[] }[];
    };
  const chosen = ["orders", "customers", "regions"];

  it("generate: the three chosen tables are in the step-2 prompt, columns cut, keys and matches kept, truncated", async () => {
    const full = build(
      "generate",
      {
        tables: [
          wide("orders", 58),
          wide("customers", 58),
          wide("regions", 58),
          wide("n1", 20),
          wide("n2", 20),
        ],
      },
      0,
    );
    expect(full.stats.tablesIncluded).toBeLessThanOrEqual(5);
    const p = scripted(
      pick(...chosen),
      json({ clarification: { question: "Which?", options: ["a", "b"] } }),
    );
    const r = (await generateDashboard({
      request: "Revenue by orders",
      schema,
      source: SOURCE,
      provider: p,
    } as never)) as Any;
    expect(r.selection?.tables.slice(0, 3)).toEqual(chosen);
    const step2 = (p.calls as Any[])[1].messages;
    const b = block(step2.find((m: Any) => m.content.includes("<schema>\n")).content);
    const names = b.tables.map((t) => t.name);
    for (const t of chosen) expect(names).toContain(t);
    for (const t of b.tables.filter((x) => chosen.includes(x.name))) {
      const cols = t.columns.map((c) => c.name);
      expect(cols).toContain("id");
      expect(cols).toContain(`${t.name}_ref_id`);
      expect(cols).toContain("revenue"); // the request token "revenue" matches
    }
    expect(r.trace.promptTruncated).toBe(true);
  });

  it("a wide chosen table keeps the columns that match the request", async () => {
    const t = wide("orders", 150);
    t.columns.splice(110, 0, { name: "overtime_hours", type: "number" } as Any);
    const p = scripted(
      pick("orders"),
      json({ clarification: { question: "Which?", options: ["a", "b"] } }),
    );
    await generateDashboard({
      request: "Average overtime hours",
      schema: { tables: [...fillers, t] },
      source: SOURCE,
      provider: p,
    } as never);
    const b = block(
      (p.calls as Any[])[1].messages.find((m: Any) => m.content.includes("<schema>\n")).content,
    );
    const cols = b.tables.find((x) => x.name === "orders")!.columns.map((c) => c.name);
    expect(cols).toContain("overtime_hours");
    expect(cols.length).toBeLessThanOrEqual(60);
  });

  it("the repair of step 2 also keeps the chosen tables", async () => {
    const p = scripted(
      pick(...chosen),
      "not json at all",
      json({ clarification: { question: "Which?", options: ["a", "b"] } }),
    );
    await generateDashboard({
      request: "Revenue by orders",
      schema,
      source: SOURCE,
      provider: p,
      options: {},
    } as never).catch(() => undefined);
    const calls = p.calls as Any[];
    expect(calls.length).toBeGreaterThanOrEqual(3);
    for (const c of calls.slice(1)) {
      const msg = c.messages.find((m: Any) => m.content.includes("<schema>\n"));
      const names = block(msg.content).tables.map((t) => t.name);
      for (const t of chosen) expect(names).toContain(t);
    }
  });

  it("chat: the dashboard's pinned table is never left out", async () => {
    const dash = {
      ...D,
      widgets: D.widgets.map((w) => ({ ...w, query: { ...w.query, table: "customers" } })),
    } as Any;
    const p = scripted(
      pick("orders", "regions"),
      json({ clarification: { question: "Which?", options: ["a", "b"] } }),
    );
    await chatTurn({
      message: "Add revenue by orders",
      dashboard: dash,
      schema,
      source: SOURCE,
      provider: p,
    } as never);
    const calls = p.calls as Any[];
    const names = block(
      calls[1].messages.find((m: Any) => m.content.includes("<schema>\n")).content,
    ).tables.map((t) => t.name);
    for (const t of ["customers", "orders", "regions"]) expect(names).toContain(t);
  });

  it("bigSchema helper sanity: a chosen table named in the selection reaches step 2", async () => {
    const p = scripted(pick("leads"), json(D));
    await generateDashboard({
      request: REQUEST,
      schema: bigSchema(120),
      source: SOURCE,
      provider: p,
    } as never);
    expect((p.calls as Any[]).length).toBe(2);
  });
});
