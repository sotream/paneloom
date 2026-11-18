import { describe, expect, it } from "vitest";
import { postgresDialect, type Schema } from "@paneloom/data";
import { FOR_AI_OPENING, SQL_NOTE, buildForAi, buildForAiParts, fillParams, literal, sqlForReading, whatItShows, widgetTitle, type CopyInput } from "../src/copy.js";

describe("literal", () => {
  it("writes every parameter type", () => {
    expect(literal("abc")).toBe("'abc'");
    expect(literal("O'Neil")).toBe("'O''Neil'");
    expect(literal("a''b")).toBe("'a''''b'");
    expect(literal(42)).toBe("42");
    expect(literal(-1.5)).toBe("-1.5");
    expect(literal(true)).toBe("true");
    expect(literal(false)).toBe("false");
    expect(literal(null)).toBe("NULL");
    expect(literal("2026-01-01")).toBe("'2026-01-01'");
    expect(literal("2026-01-01T10:00:00Z")).toBe("'2026-01-01T10:00:00Z'");
    expect(literal(["a", "b'c"])).toBe("('a', 'b''c')");
    expect(literal([1, 2])).toBe("(1, 2)");
    expect(literal([true, false])).toBe("(true, false)");
  });
});

describe("fillParams", () => {
  it("fills each placeholder, in order and out of order", () => {
    expect(fillParams('SELECT 1 WHERE "a" = $2 AND "b" > $1', [5, "x"])).toBe("SELECT 1 WHERE \"a\" = 'x' AND \"b\" > 5");
    expect(fillParams("LIMIT $1", [10])).toBe("LIMIT 10");
    expect(fillParams("date_trunc($1::text, \"t\")", ["month"])).toBe("date_trunc('month'::text, \"t\")");
  });
  it("doubles quotes in strings", () => {
    expect(fillParams('"name" = $1', ["O'Neil"])).toBe("\"name\" = 'O''Neil'");
  });
  it("reads lists as IN and NOT IN", () => {
    expect(fillParams('"s" = ANY($1)', [["a", "b"]])).toBe('"s" IN (\'a\', \'b\')');
    expect(fillParams('"s" <> ALL($1)', [[1, 2]])).toBe('"s" NOT IN (1, 2)');
  });
  it("leaves $n inside a quoted identifier alone", () => {
    expect(fillParams('SELECT "cost $1" AS "x""$2" WHERE "a" = $1', [7])).toBe('SELECT "cost $1" AS "x""$2" WHERE "a" = 7');
  });
  it("does not fill again inside a filled value", () => {
    expect(fillParams('"a" = $1 AND "b" = $2', ["$2", "z"])).toBe("\"a\" = '$2' AND \"b\" = 'z'");
  });
  it("leaves a placeholder without a parameter", () => {
    expect(fillParams("LIMIT $3", [1])).toBe("LIMIT $3");
  });
});

describe("a `?` dialect", () => {
  // the shape of the MySQL dialect that group 2 adds: backtick quotes, `?` placeholders, `\\` doubled in a literal
  const my = { ...postgresDialect, name: "mysql" as const, quote: (n: string) => `\`${n}\``, literal: (v: unknown) => `'${String(v).replace(/[\\']/g, "$&$&")}'` };
  it("fills `?` in order and leaves one inside a backtick name alone", () => {
    expect(fillParams("SELECT `a?` FROM t WHERE `k` IN (?, ?) AND `n` = ?", ["a'b", "c\\d", 7], my)).toBe("SELECT `a?` FROM t WHERE `k` IN ('a''b', 'c\\\\d') AND `n` = '7'");
    expect(fillParams("LIMIT ?", [], my)).toBe("LIMIT ?");
  });
  it("hides the namespace with the dialect's quote", () => {
    expect(sqlForReading({ sql: "SELECT 1 FROM `csv_x`.`t` LIMIT 1", params: [] }, "csv_x", my)).toBe("SELECT\n  1\nFROM `t`\nLIMIT 1");
  });
});

describe("sqlForReading", () => {
  const compiled = { sql: 'SELECT count(*) AS "n" FROM "csv_ab12cd34"."leads" WHERE "name" = $1 LIMIT $2', params: ["O'Neil", 5] as const };
  it("is SQL only in the display form, with no technical qualifier for a CSV source", () => {
    const sql = sqlForReading(compiled, "csv_ab12cd34");
    expect(sql).toBe(`SELECT\n  count(*) AS "n"\nFROM "leads"\nWHERE "name" = 'O''Neil'\nLIMIT 5`);
    expect(sql).not.toContain("for reading");
    expect(sql).not.toContain("csv_ab12cd34");
  });
  it("keeps the qualifier when none is hidden", () => {
    expect(sqlForReading({ sql: 'SELECT 1 FROM "crm"."leads" LIMIT $1', params: [1] })).toBe('SELECT\n  1\nFROM "crm"."leads"\nLIMIT 1');
  });
  it("does not touch a column named like the qualifier", () => {
    const sql = sqlForReading({ sql: 'SELECT "csv_x" AS "a" FROM "csv_x"."t" LIMIT $1', params: [1] }, "csv_x");
    expect(sql).toBe('SELECT\n  "csv_x" AS "a"\nFROM "t"\nLIMIT 1');
  });
});

const schema: Schema = {
  namespace: "crm",
  truncated: false,
  tables: [
    {
      name: "leads", kind: "table",
      columns: [
        { name: "id", type: "number", nativeType: "int4", nullable: false, samples: [111222333] },
        { name: "email", type: "text", nativeType: "text", nullable: true, samples: ["CANARY-SAMPLE@example.com"] },
        { name: "stage", type: "text", nativeType: "text", nullable: true },
      ],
    },
    { name: "notes", kind: "table", columns: [{ name: "email", type: "text", nativeType: "text", nullable: true }, { name: "body", type: "text", nativeType: "text", nullable: true }] },
  ],
};

const QUERY = {
  source: "crm", table: "leads", measures: [{ agg: "count" as const, alias: "leads" }],
  dimensions: [{ field: "created_at", bucket: "month" as const, alias: "month" }],
  filters: [{ field: "created_at", op: "between" as const, value: ["2026-01-01", "2026-06-30"] as [string, string] }, { field: "stage", op: "eq" as const, value: "won" }],
  orderBy: [{ by: "month", dir: "asc" as const }], limit: 12,
};

const input = (over: Partial<CopyInput> = {}): CopyInput => ({
  widget: { id: "w1", component: "LineChart", props: { title: "Leads by stage" }, query: QUERY, assumptions: ["Latest month is Nov 2026", "Higher is better"] },
  sql: "SELECT 1",
  sourceName: "My CRM",
  schema,
  redactColumns: [],
  requests: [{ kind: "request", text: "Show leads per stage" }, { kind: "edit", text: "Make it a bar chart\nplease" }],
  ...over,
});

describe("buildForAi", () => {
  it("starts with the fixed opening line, for an editor and for a viewer", () => {
    const line = "Help me understand and check this dashboard widget. Its query and schema are below; no data is included.";
    expect(FOR_AI_OPENING).toBe(line);
    expect(buildForAi(input()).startsWith(`${line}\n\n`)).toBe(true);
    expect(buildForAi(input({ requests: [] })).startsWith(`${line}\n\nWidget:`)).toBe(true);
  });
  it("has a What it shows block built from the query, between the title and the assumptions, and the reading note before the SQL", () => {
    const t = buildForAi(input());
    const shows = whatItShows(QUERY);
    expect(shows[0]).toBe("- Period: created_at from 2026-01-01 to 2026-06-30");
    expect(shows.map((l) => l.split(":")[0])).toEqual(["- Period", "- Filters", "- Aggregation", "- Grouping", "- Sort", "- Limit"]);
    expect(t).toContain(`Widget: Leads by stage\nWhat it shows:\n${shows.join("\n")}\nAI assumptions (check):`);
    expect(t).toContain(`\n${SQL_NOTE}\nSQL:\nSELECT 1\n`);
    expect(t.indexOf("What it shows:")).toBeLessThan(t.indexOf("AI assumptions (check):"));
  });
  it("leaves a part out when it is empty", () => {
    const lines = whatItShows({ ...QUERY, filters: [], orderBy: [], dimensions: [] });
    expect(lines.map((l) => l.split(":")[0])).toEqual(["- Aggregation", "- Limit"]);
  });
  it("is ordered: requests, title, assumptions, sql, source, schema", () => {
    const t = buildForAi(input());
    const at = (s: string) => t.indexOf(s);
    const order = ["Request: Show leads per stage", "Edit instruction: Make it a bar chart please", "Widget: Leads by stage", "- Latest month is Nov 2026", "SELECT 1", "Source: My CRM", "table leads"];
    order.forEach((s, i) => {
      expect(at(s), s).toBeGreaterThanOrEqual(0);
      if (i > 0) expect(at(s), s).toBeGreaterThan(at(order[i - 1]!));
    });
    expect(t).toContain("  id: number");
  });
  it("has the request lines whoever asks, and none when the dashboard has no stored request", () => {
    const t = buildForAi(input());
    expect(t).toContain("Request: Show leads per stage");
    expect(t).toContain("Edit instruction: Make it a bar chart please");
    const none = buildForAi(input({ requests: [] }));
    expect(none).not.toContain("Request:");
    expect(none).not.toContain("Edit instruction:");
    expect(none).not.toContain("\n\n\n");
  });
  it("leaves out redacted columns, bare or per table", () => {
    const t = buildForAi(input({ redactColumns: ["email", "leads.stage"] }));
    expect(t).not.toContain("email");
    expect(t).not.toContain("stage:");
    expect(t).toContain("  body: text");
    const one = buildForAi(input({ redactColumns: ["notes.email"] }));
    expect(one).toContain("  email: text");
    expect(one.match(/email/g)).toHaveLength(1);
  });
  it("holds no sample value, whatever the schema carries", () => {
    const t = buildForAi(input());
    expect(t).not.toContain("CANARY-SAMPLE");
    expect(t).not.toContain("111222333");
  });
  it("without assumptions or requests has no empty sections", () => {
    const t = buildForAi(input({ widget: { id: "w1", component: "LineChart", props: { title: "T" }, query: QUERY }, requests: [] }));
    expect(t.startsWith(`${FOR_AI_OPENING}\n\nWidget: T\nWhat it shows:\n`)).toBe(true);
    expect(t).toContain(`\n\n${SQL_NOTE}\nSQL:`);
    expect(t).not.toContain("Choices");
  });
  it("shows a source name as stored", () => {
    expect(buildForAi(input({ sourceName: "<b>${x}</b>" }))).toContain("Source: <b>${x}</b>");
  });
});

describe("buildForAiParts", () => {
  const filtered = input({ dashboardFilters: ["Stage is won"] });
  it("forAi is unchanged and is the text of buildForAi", () => {
    expect(buildForAiParts(filtered).forAi).toBe(buildForAi(filtered));
    expect(buildForAi(filtered)).toContain("Dashboard filter (chosen by the person viewing the dashboard, not part of the widget): Stage is won");
  });
  it("splits the opening, the generation requests and the filters from the widget, which keeps the edit instructions", () => {
    const { parts } = buildForAiParts(filtered);
    expect(parts.opening).toBe(FOR_AI_OPENING);
    expect(parts.requests).toEqual(["Request: Show leads per stage"]);
    expect(parts.filters).toEqual(["Stage is won"]);
    expect(parts.widget.startsWith("Edit instruction: Make it a bar chart please\nWidget: Leads by stage\n")).toBe(true);
    expect(parts.widget).not.toContain(FOR_AI_OPENING);
    expect(parts.widget).not.toContain("Request:");
    expect(parts.widget).not.toContain("Dashboard filter");
    expect(parts.widget).toContain("SQL:\nSELECT 1");
  });
  it("also gives the source name and the schema lines, which end `widget` and `forAi` as before", () => {
    const { forAi, parts } = buildForAiParts(filtered);
    expect(parts.source).toBe("My CRM");
    expect(parts.schema.startsWith("table leads")).toBe(true);
    expect(parts.widget.endsWith(`\n\nSource: ${parts.source}\n\nSchema:\n${parts.schema}`)).toBe(true);
    expect(forAi.endsWith(`Schema:\n${parts.schema}`)).toBe(true);
  });
  it("holds no sample and no redacted column, as the text does", () => {
    const { parts } = buildForAiParts(input({ redactColumns: ["email"] }));
    const all = JSON.stringify(parts);
    expect(all).not.toContain("CANARY-SAMPLE");
    expect(all).not.toContain("email:");
  });
  it("has no request or filter lines when there are none", () => {
    const { parts } = buildForAiParts(input({ requests: [] }));
    expect(parts.requests).toEqual([]);
    expect(parts.filters).toEqual([]);
    expect(parts.widget.startsWith("Widget:")).toBe(true);
  });
});

describe("widgetTitle", () => {
  it("is the title, then the label, then the id", () => {
    expect(widgetTitle({ id: "a", props: { title: "T" } })).toBe("T");
    expect(widgetTitle({ id: "a", props: { label: "L", control: "select" } })).toBe("L");
    expect(widgetTitle({ id: "a", props: {} } as never)).toBe("a");
  });
});

describe("the generated direction line in the copied text", () => {
  const kpi = (over: object) => input({ widget: { id: "w1", component: "KpiCard", props: { title: "Leads", polarity: "higher_is_better" }, query: QUERY, ...over } as never });
  it("follows the stored assumptions, as the same helper strings", () => {
    expect(buildForAi(kpi({ assumptions: ["Counts leads."] }))).toContain("AI assumptions (check):\n- Counts leads.\n- Higher is better\n");
  });
  it("shows the section with only the generated line, and hides the legacy sentence", () => {
    const t = buildForAi(kpi({ props: { title: "Leads" }, assumptions: ["Direction unclear: a rise is not marked as good or bad."] }));
    expect(t).toContain("AI assumptions (check):\n- Direction unclear: a rise is not marked as good or bad\n");
    expect(t.match(/Direction unclear/g)).toHaveLength(1);
  });
  it("a chart with no assumptions has no section", () => {
    expect(buildForAi(input({ widget: { id: "w1", component: "BarChart", props: { title: "T" }, query: QUERY } as never }))).not.toContain("AI assumptions (check):");
  });
  it("the Filters line holds only the widget's own query filters", () => {
    const t = buildForAi(kpi({}));
    expect(t).toContain("- Filters: stage is won");
    expect(t).not.toMatch(/dashboard filter/i);
  });
});

describe("the copied choices are grouped by who made them, and never carry a name", () => {
  const kpi = (over: object) => input({ widget: { id: "w1", component: "KpiCard", props: { title: "Won leads", polarity: "lower_is_better" }, query: QUERY, ...over } as never });
  it("both groups, the user's first, with the exact headings and no suffix", () => {
    const t = buildForAi(kpi({ assumptions: ["Counts leads."], pinned: ["/props/polarity", "/props/title"] }));
    expect(t).toContain("Set by the user (keep):\n- Lower is better\n- Title: Won leads\nAI assumptions (check):\n- Counts leads.\n");
    expect(t).not.toContain("(AI)");
    expect(t).not.toContain("set by a person");
    expect(t).not.toContain("Choices:");
  });
  it("the example of the review", () => {
    const t = buildForAi(kpi({ props: { title: "Leads", polarity: "higher_is_better" }, assumptions: ["A lead counts in the month it was created"], pinned: ["/props/polarity"] }));
    expect(t).toContain("Set by the user (keep):\n- Higher is better\nAI assumptions (check):\n- A lead counts in the month it was created\n");
  });
  it("only the AI group when nothing is pinned, and only the user group when there is no assumption and the direction is pinned", () => {
    const ai = buildForAi(kpi({ assumptions: ["Counts leads."] }));
    expect(ai).toContain("AI assumptions (check):\n- Counts leads.\n- Lower is better\n");
    expect(ai).not.toContain("Set by the user (keep):");
    const user = buildForAi(kpi({ pinned: ["/props/polarity"] }));
    expect(user).toContain("Set by the user (keep):\n- Lower is better\n");
    expect(user).not.toContain("AI assumptions (check):");
  });
  it("a pinned sort is the user's", () => {
    const t = buildForAi(input({ widget: { id: "w1", component: "BarChart", props: { title: "T", categoryOrder: "natural" }, query: { ...QUERY, orderBy: [] }, pinned: ["/query/orderBy", "/props/categoryOrder"] } as never }));
    expect(t).toContain("Set by the user (keep):\n- Sort: Natural order\n");
    expect(t).not.toContain("AI assumptions (check):");
  });
  it("no rows, no headings; the period row never appears", () => {
    const t = buildForAi(input({ widget: { id: "w1", component: "BarChart", props: { title: "T" }, query: QUERY } as never }));
    expect(t).not.toContain("Set by the user");
    expect(t).not.toContain("AI assumptions");
    expect(t).not.toMatch(/Period: Created at/);
  });
  it("no name of anyone", () => {
    expect(buildForAi(kpi({ pinned: ["/props/title"] }))).not.toMatch(/Ana|Ada|Set by [A-Z]/);
  });
});

describe("whatItShows with joins", () => {
  it("has a Joins line first, without a key column or a relation name, and none without a join", () => {
    const joined = { ...QUERY, joins: [{ table: "customers" }, { table: "addresses", as: "billing", via: "orders_billing_fk" }] };
    const lines = whatItShows(joined);
    expect(lines[0]).toBe("- Joins: customers, addresses (as billing)");
    expect(lines.join("\n")).not.toMatch(/orders_billing_fk|_id/);
    expect(whatItShows(QUERY).some((l) => l.startsWith("- Joins"))).toBe(false);
  });
});
