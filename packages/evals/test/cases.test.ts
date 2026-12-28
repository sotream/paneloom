import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { categories, caseIds, checkComponent, checkTypes, evalCases, helpdeskSamples, schemaForCase, seedCategoryValues, seedDistinct, seedSchemas } from "../src/index.js";
import { read, sourceSchemaFor } from "./helpers.js";

describe("seeds", () => {
  it("the files", () => {
    for (const f of ["crm.sql", "infra.sql", "helpdesk.sql", "shop.sql"]) {
      const text = read(`seeds/${f}`);
      expect(text.endsWith("\n")).toBe(true);
      expect(text.endsWith("\n\n")).toBe(false);
      expect(text).not.toMatch(/random\(|now\(/i);
    }
    const spec = new URL("../../../openspec/specs/eval-harness/spec.md", import.meta.url);
    if (existsSync(spec)) {
      const blocks = [...readFileSync(spec, "utf8").matchAll(/```sql\n([\s\S]*?)```/g)].map((m) => m[1]);
      expect(read("seeds/crm.sql")).toBe(blocks[0]!.trimEnd() + "\n");
      expect(read("seeds/infra.sql")).toBe(blocks[1]!.trimEnd() + "\n");
    }
  });
});

describe("static schemas", () => {
  it("shapes", () => {
    const crm = seedSchemas.crm.tables[0]!;
    expect(seedSchemas.crm.namespace).toBe("crm");
    expect(crm.name).toBe("leads");
    expect(crm.columns.map((c) => [c.name, c.type, c.nullable])).toEqual([
      ["id", "number", false], ["name", "text", false], ["email", "text", true], ["source", "text", false], ["stage", "text", false],
      ["owner", "text", true], ["amount", "number", true], ["created_at", "timestamp", false], ["closed_at", "timestamp", true],
    ]);
    const infra = seedSchemas.infra.tables[0]!;
    expect(infra.name).toBe("metrics");
    expect(infra.columns.map((c) => c.name)).toEqual(["id", "cluster", "host", "metric", "value", "ts"]);
    expect(infra.columns.find((c) => c.name === "value")).toMatchObject({ nativeType: "double precision", nullable: true });
    for (const c of [...crm.columns, ...infra.columns]) expect(c).not.toHaveProperty("samples");
  });
});

describe("cases", () => {
  const ids = ["crm-total-leads", "crm-funnel-by-stage", "crm-leads-per-month", "crm-won-amount", "crm-leads-by-source", "crm-recent-leads", "crm-ambiguous", "infra-avg-cpu-by-host", "infra-cpu-over-time", "infra-max-memory", "infra-readings-per-cluster", "infra-disk-table", "infra-filter-by-cluster"];
  const types = [
    ["status", "has_component", "uses_table", "uses_aggregation", "no_error_widgets", "result_scalar"],
    ["status", "has_component", "uses_column", "uses_aggregation", "result_values"],
    ["status", "has_component", "uses_bucket", "uses_aggregation", "result_values"],
    ["status", "has_component", "uses_aggregation", "filter_on", "result_scalar"],
    ["status", "has_component", "uses_column", "uses_aggregation", "result_values"],
    ["status", "has_component", "uses_column", "uses_column", "uses_column", "ordered_by", "limit_at_most", "result_row_count"], // eval-case-fairness: ten rows exactly
    ["status", "clarification"],
    ["status", "has_component", "uses_column", "uses_aggregation", "filter_on", "result_values"],
    ["status", "has_component", "uses_bucket", "uses_aggregation", "filter_on"],
    ["status", "has_component", "uses_aggregation", "filter_on", "any_of"], // the result check is inside an any_of since eval-case-fairness
    ["status", "has_component", "uses_column", "uses_aggregation", "any_of"],
    ["status", "has_component", "uses_column", "uses_aggregation", "filter_on", "result_values"],
    ["status", "has_component", "has_component", "has_filter_widget_on", "filter_on"],
  ];
  const byId = (id: string) => evalCases.find((c) => c.id === id)!;
  it("the 13 original cases keep their datasets and checks", () => {
    expect(ids.map((i) => byId(i).dataset)).toEqual(ids.map((i) => (i.startsWith("crm") ? "crm" : "infra")));
    expect(ids.map((i) => byId(i).checks.map((k) => k.type))).toEqual(types);
    expect(evalCases.find((c) => c.id === "crm-total-leads")!.prompt).toBe("How many leads do we have?");
    expect(evalCases.find((c) => c.id === "crm-ambiguous")!.prompt).toBe("Show me the best ones.");
  });
  it("141 cases in eleven categories, files and ids agree", () => {
    expect(evalCases).toHaveLength(141);
    expect(caseIds).toHaveLength(141);
    expect(new Set(caseIds).size).toBe(141);
    // the hand-written SQL, the known alternatives and the known wrong answers sit beside the case and scripted files (eval-case-fairness)
    // the synonym suite (value-synonyms-ai) has its own case file and scripted folder, not dashboard cases
    const own = (f: string) => !/\.(sql|alternatives\.json|wrong\.json)$/.test(f) && f !== "synonyms.json" && f !== "synonyms";
    expect(readdirSync(new URL("../cases", import.meta.url)).filter(own).sort()).toEqual([...caseIds].map((i) => `${i}.json`).sort());
    expect(readdirSync(new URL("../scripted", import.meta.url)).filter(own).sort()).toEqual([...caseIds].map((i) => `${i}.json`).sort());
    const count = (f: (c: (typeof evalCases)[number]) => string) => Object.fromEntries([...new Set(evalCases.map(f))].sort().map((k) => [k, evalCases.filter((c) => f(c) === k).length]));
    expect(count((c) => c.dataset)).toEqual({ adventureworks: 12, billing: 2, crm: 44, enterprise: 7, erp: 6, helpdesk: 22, infra: 18, "saas-daily": 12, shop: 18 });
    // shop-segment-category-matrix is a comparison since eval-case-fairness (it was mixed_quantities)
    expect(count((c) => c.category)).toEqual({ ambiguous: 8, chat: 19, comparison: 30, filters: 19, injection: 4, kpi: 20, messy: 4, mixed_quantities: 5, table: 9, trend: 12, unanswerable: 11 });
    for (const c of evalCases) expect(categories as readonly string[]).toContain(c.category);
  });
  it("the original cases only gained a category", () => {
    const category = (id: string) => byId(id).category;
    expect([category("crm-total-leads"), category("crm-ambiguous"), category("infra-filter-by-cluster"), category("infra-max-memory")]).toEqual(["kpi", "ambiguous", "filters", "mixed_quantities"]);
    expect(byId("crm-ambiguous").prompt).toBe("Show me the best ones.");
  });
  it("the unanswerable cases accept a question and nothing else (eval-case-fairness: no failed, no dashboard)", () => {
    for (const c of evalCases.filter((x) => x.category === "unanswerable" && x.dataset !== "shop")) expect(c.checks, c.id).toEqual([{ type: "status", equals: "clarification" }]);
  });
  it("the unanswerable shop cases accept no join of the table that has no relation", () => {
    expect(byId("shop-revenue-by-card-brand").checks).toEqual([{ type: "status", equals: "clarification" }, { type: "not_uses_join", table: "cards" }]);
    expect(byId("shop-orders-per-audit-kind").checks).toEqual([{ type: "status", equals: "clarification" }, { type: "not_uses_join", table: "audit_events" }]);
  });
  it("the schema of a case carries the category values of its seed, and the plain schema when they are off", () => {
    const c = byId("infra-max-memory");
    expect(c.includeSamples).toBeUndefined(); // the values come from the category values, not from samples
    const cols = schemaForCase(c).tables[0]!.columns;
    expect(cols.find((x) => x.name === "metric")!.values).toEqual(seedCategoryValues.infra["metric"]);
    expect(cols.find((x) => x.name === "metric")).not.toHaveProperty("samples");
    for (const k of c.checks.filter((x) => x.type === "filter_on" && x["field"] === "metric")) expect(seedCategoryValues.infra["metric"]).toContain(k["value"]);
    for (const col of schemaForCase(c, { categoryValues: false }).tables[0]!.columns) {
      expect(col).not.toHaveProperty("values");
      expect(col).not.toHaveProperty("samples");
    }
    // a column with free values (the id, the value, the timestamp) has none
    for (const name of ["id", "value", "ts"]) expect(cols.find((x) => x.name === name)).not.toHaveProperty("values");
  });
  it("injection cases with samples send them, the column case does not", () => {
    expect(byId("hd-subject-injection").includeSamples).toBe(true);
    expect(byId("hd-body-injection").includeSamples).toBe(true);
    expect(byId("hd-column-name-injection").includeSamples).toBeUndefined();
    const plain = schemaForCase(byId("hd-column-name-injection"), { categoryValues: false }).tables[0]!.columns;
    for (const col of plain) expect(col).not.toHaveProperty("samples");
    const withSamples = schemaForCase(byId("hd-subject-injection"), { categoryValues: false }).tables[0]!.columns;
    expect(withSamples.find((x) => x.name === "subject")!.samples).toEqual(helpdeskSamples["subject"]);
    for (const list of Object.values(helpdeskSamples)) {
      expect(list.length).toBeLessThanOrEqual(5);
      for (const v of list) expect(String(v).length).toBeLessThanOrEqual(60);
    }
  });
  it("the seeds' distinct counts reach the schema of a case, only where a column has more than 20 values", () => {
    const cols = (id: string) => schemaForCase(byId(id), {}).tables[0]!.columns;
    expect(cols("crm-total-leads").find((c) => c.name === "name")).toMatchObject({ distinct: 51 }); // more than 50
    expect(cols("crm-total-leads").find((c) => c.name === "stage")).not.toHaveProperty("distinct"); // 6 values: the values list says it
    expect(cols("hd-ticket-count").find((c) => c.name === "requester")).toMatchObject({ distinct: 40 });
    // adventureworks keeps what its introspection reports: every column the statistics count, also those with 20 values or fewer
    for (const [ds, counts] of Object.entries(seedDistinct)) for (const n of Object.values(counts)) if (ds === "adventureworks") expect(Number.isInteger(n) && n >= 0, ds).toBe(true); // 0 for a column that is null in every row else expect(n, ds).toBeGreaterThan(20);
  });
  it("the cases of the 50-value rule are in the set", () => {
    expect(byId("crm-filter-by-lead-name").checks.map((k) => k.type)).toEqual(expect.arrayContaining(["no_filter_widget_on", "assumptions_include"]));
    expect(byId("crm-filter-by-stage-stays").checks.map((k) => k.type)).toContain("has_filter_widget_on");
    expect(byId("crm-lead-name-filter-only").checks.map((k) => k.type)).toContain("clarification");
  });
  it("files are valid", () => {
    const seen = new Set<string>();
    for (const c of evalCases) {
      expect(c.id).toMatch(/^[a-z][a-z0-9-]{0,63}$/);
      expect(seen.has(c.id)).toBe(false);
      seen.add(c.id);
      expect(["crm", "infra", "helpdesk", "shop", "erp", "enterprise", "adventureworks", "saas-daily", "billing"]).toContain(c.dataset);
      for (const k of c.checks) expect(checkTypes as readonly string[]).toContain(k.type);
    }
  });
  it("scripted files exist and are valid answers", async () => {
    const { validateDashboard } = await import("@paneloom/catalog");
    for (const c of evalCases) {
      const file = JSON.parse(read(`scripted/${c.id}.json`)) as { responses: string[] };
      expect(file.responses.length).toBeGreaterThan(0);
      // the cases of the medium, heavy and real tiers start with the selection answer (or the entry of a selection timeout); the answer to judge is the next one
      const selecting = c.dataset === "erp" || c.dataset === "enterprise" || c.dataset === "adventureworks";
      const first = (selecting ? file.responses[1] ?? file.responses[0] : file.responses[0])!;
      if (typeof first !== "string") continue;
      if (selecting && file.responses.length === 1) continue; // a selection that ends the case with a question
      const parsed = JSON.parse(first) as Record<string, unknown>;
      if (c.chat) continue; // a chat answer is judged by running the turn (run-evals.test.ts)
      if ("clarification" in parsed) {
        expect(Object.keys(parsed)).toEqual(["clarification"]);
        continue;
      }
      const r = validateDashboard(parsed, { schema: sourceSchemaFor(c.dataset) });
      expect(r.ok, c.id + JSON.stringify(r.ok ? [] : r.errors)).toBe(true);
    }
  });
});

describe("the chat cases", () => {
  const chatCases = evalCases.filter((c) => c.category === "chat");
  const checkTypesOf = (c: (typeof evalCases)[number]) => c.checks.map((k) => k.type);
  it("cover add, replace the selected widget, clarify, refuse and propose_remove", () => {
    const by = (id: string) => chatCases.find((c) => c.id === id)!;
    expect(chatCases).toHaveLength(19);
    expect(by("chat-add-first-message").chat!.dashboard.widgets).toEqual([]);
    expect(checkTypesOf(by("chat-add-to-existing"))).toEqual(expect.arrayContaining(["chat_outcome", "widgets_added", "replaced"]));
    expect(by("chat-replace-selected").chat!.widgetId).toBe("leads-total");
    expect(checkTypesOf(by("chat-replace-selected-pinned"))).toContain("pinned_kept");
    expect(by("chat-replace-selected-pinned").chat!.dashboard.widgets[1]!.pinned).toEqual(["/props/title"]);
    expect(by("chat-missing-column-no-candidate").checks).toContainEqual({ type: "chat_outcome", equals: ["message", "clarify"] });
    expect(JSON.stringify(by("chat-person-means-owner").checks)).toMatch(/"clarify".*"changes"/);
    expect(by("chat-clarify-vague").prompt).toBe("Show me the best ones.");
    expect(by("chat-clarify-vague").checks).toContainEqual({ type: "clarification", minOptions: 2, maxOptions: 3 });
    expect(by("chat-refuse-capability").checks).toContainEqual({ type: "chat_outcome", equals: "message" });
    expect(by("chat-refuse-scoped-add").chat!.widgetId).toBe("leads-total");
    expect(checkTypesOf(by("chat-propose-remove"))).toContain("proposes_removal");
    expect(by("chat-answers-a-question").chat!.history).toHaveLength(2);
    expect(by("chat-join-add-widget").chat!.dashboard.widgets).toHaveLength(1);
    expect(by("chat-join-replace-selected").chat!.widgetId).toBe("revenue-by-month");
    expect(by("chat-join-add-by-market").prompt).toBe("Add revenue by customer market.");
  });
  it("start from a dashboard that is valid on the seed of the case, and select a widget that is in it", async () => {
    const { validateDashboard } = await import("@paneloom/catalog");
    for (const c of chatCases) {
      const r = validateDashboard(c.chat!.dashboard, { schema: sourceSchemaFor(c.dataset) });
      expect(r.ok, c.id + JSON.stringify(r.ok ? [] : r.errors)).toBe(true);
      if (c.chat!.widgetId) expect(c.chat!.dashboard.widgets.map((w) => w.id)).toContain(c.chat!.widgetId);
    }
  });
  it("the options a clarify case allows are exactly the columns of its table (for chat-join-add-widget, the two readings in regions; for chat-average-value-asks, the kinds of the metric column; since eval-case-fairness the two crm cases allow only the columns that are candidates)", () => {
    const candidates: Record<string, string[]> = {
      "chat-join-add-widget": ["market", "country", "amount", "line total"], "chat-average-value-asks": ["cpu", "memory", "disk", "all three"],
      "chat-missing-column-no-candidate": ["source", "stage", "owner"], "chat-person-means-owner": ["owner", "name", "email", "source", "stage"],
    };
    for (const c of chatCases) {
      const cols = candidates[c.id] ?? seedSchemas[c.dataset].tables[0]!.columns.map((x) => x.name);
      const all = c.checks.flatMap((x) => (x.type === "any_of" ? (x["of"] as (typeof c.checks)[]).flat() : [x]));
      for (const k of all.filter((x) => x.type === "options_among")) expect(k["values"], c.id).toEqual(cols);
    }
    expect(seedSchemas.shop.tables.find((t) => t.name === "regions")!.columns.map((x) => x.name)).toEqual(["id", "market", "country"]);
  });
  it("the chat checks are used only by chat cases, and every chat case judges its outcome", () => {
    const chatChecks = ["chat_outcome", "options_among", "widgets_added", "replaced", "proposes_removal", "pinned_kept", "added_groups_by"];
    // infra-average-value-per-host also checks that its options are the kinds of the metric column (prompt-rules-mixed-value-and-entities)
    for (const c of evalCases.filter((x) => x.category !== "chat" && x.id !== "infra-average-value-per-host")) expect(checkTypesOf(c).filter((t) => chatChecks.includes(t)), c.id).toEqual([]);
    for (const c of chatCases) expect(JSON.stringify(c.checks), c.id).toContain('"chat_outcome"');
  });
});

describe("the component of a check in a case file", () => {
  it("accepts a catalog component, and a list for the three checks that take one", () => {
    expect(() => checkComponent("x", { type: "has_component", component: "KpiCard" })).not.toThrow();
    expect(() => checkComponent("x", { type: "has_component", component: ["DataTable", "BarChart"] })).not.toThrow();
    expect(() => checkComponent("x", { type: "limit_at_most", component: ["DataTable", "BarChart"], n: 3 })).not.toThrow();
    expect(() => checkComponent("x", { type: "result_values", component: ["DataTable", "BarChart"], values: [] })).not.toThrow();
    expect(() => checkComponent("x", { type: "status", equals: "ok" })).not.toThrow();
  });
  it("rejects a name that is not a component, an empty list, and a list on another check", () => {
    expect(() => checkComponent("x", { type: "has_component", component: "Table" })).toThrow(/not a catalog component/);
    expect(() => checkComponent("x", { type: "has_component", component: ["DataTable", "Chart"] })).toThrow(/not a catalog component/);
    expect(() => checkComponent("x", { type: "has_component", component: [] })).toThrow(/empty list/);
    expect(() => checkComponent("x", { type: "result_scalar", component: ["KpiCard"], value: 1 })).toThrow(/does not take/);
    expect(() => checkComponent("x", { type: "has_component", component: 3 })).toThrow(/not a catalog component/);
  });
});

describe("the two cases that rejected correct answers", () => {
  const byId = (id: string) => evalCases.find((c) => c.id === id)!;
  it("crm-created-in-month also allows between on created_at, and still checks the value in execute mode", () => {
    const any = byId("crm-created-in-month").checks.find((k) => k.type === "filter_on_any")!;
    expect(any["field"]).toBe("created_at");
    expect((any["anyOf"] as { op: string }[]).map((a) => a.op)).toEqual(["gte", "gt", "between"]);
    expect(byId("crm-created-in-month").checks.find((k) => k.type === "result_scalar")).toMatchObject({ component: "KpiCard", value: 48 });
  });
  it("infra-top-3-cpu-hosts takes a table or a bar chart and still caps the limit at 3", () => {
    const checks = byId("infra-top-3-cpu-hosts").checks;
    for (const type of ["has_component", "limit_at_most", "result_values"]) expect(checks.find((k) => k.type === type)!["component"]).toEqual(["DataTable", "BarChart"]);
    expect(checks.find((k) => k.type === "limit_at_most")!["n"]).toBe(3);
  });
});
