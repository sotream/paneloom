import { describe, expect, it } from "vitest";
import { buildPrompt, chatTurn, createScriptedProvider, editWidget, generateDashboard, type SchemaInput } from "../src/index.js";
import { sourceSchemaOf } from "../src/source-schema.js";
import { EXAMPLE_DASHBOARD, SOURCE, clone, json } from "./helpers.js";

// Security audit M2: a hidden column must not reach the model and must not be queryable through a model answer. Fake data only.
const D = EXAMPLE_DASHBOARD;
const SCHEMA: SchemaInput = {
  namespace: "crm",
  tables: [
    {
      name: "leads", kind: "table",
      columns: [
        { name: "id", type: "number" },
        { name: "name", type: "text" },
        { name: "stage", type: "text", values: ["new", "won"] },
        { name: "email", type: "text", redacted: true },
        { name: "ssn", type: "text", redacted: true },
        { name: "hiv_status", type: "text", redacted: true },
        { name: "created_at", type: "timestamp" },
      ],
    },
  ],
};
const HIDDEN = ["email", "ssn", "hiv_status"];

/** The scripted answer: a DataTable over the hidden columns with the largest limit. */
const tableOverHidden = () => {
  const w = clone(D.widgets[3]!);
  w.props = { title: "Contacts", columns: [{ field: "email", label: "Email", type: "text", priority: 1 }, { field: "ssn", label: "SSN", type: "text", priority: 1 }] } as never;
  w.query = { ...w.query, dimensions: [{ field: "email", alias: "email" }, { field: "ssn", alias: "ssn" }], orderBy: [], limit: 10000 };
  return w;
};
const scripted = (...responses: unknown[]) => createScriptedProvider({ responses: responses as never });
const withTable = () => ({ ...clone(D), widgets: [...clone(D).widgets.slice(0, 3), tableOverHidden()] });

describe("a model answer over a hidden column is refused", () => {
  it("generate", async () => {
    const r = await generateDashboard({ request: "Show leads", schema: SCHEMA, source: SOURCE, provider: scripted(json(withTable()), json(withTable())) });
    expect(r.status).not.toBe("ok");
    // the widget over the hidden columns is not kept; the others are
    if (r.status === "partial") expect(r.dashboard.widgets.map((w) => w.id)).toEqual(["leads-total", "leads-per-month", "leads-by-stage"]);
  });
  it("edit", async () => {
    const r = await editWidget({ dashboard: D, widgetId: "recent-leads", instruction: "Show contact details", schema: SCHEMA, source: SOURCE, provider: scripted(json(tableOverHidden()), json(tableOverHidden())) });
    expect(r.status).toBe("failed");
  });
  it("chat", async () => {
    const answer = json({ outcome: "changes", text: "Done.", widgets: [tableOverHidden()] });
    const r = await chatTurn({ message: "Show contact details", dashboard: D, schema: SCHEMA, source: SOURCE, provider: scripted(answer, answer) });
    expect(r.status === "ok" && r.outcome === "changes" ? r.dashboard.widgets.some((w) => JSON.stringify(w).includes("ssn")) : false).toBe(false);
    expect(r.status === "ok" && r.outcome === "changes").toBe(false);
  });
  it("the same answer is valid when the columns are not hidden (the flag is the only difference)", async () => {
    const open = clone(SCHEMA);
    for (const c of open.tables[0]!.columns) delete c.redacted;
    const r = await generateDashboard({ request: "Show leads", schema: open, source: SOURCE, provider: scripted(json(withTable())) });
    expect(r.status).toBe("ok");
  });
});

describe("a hidden column is not in the prompt", () => {
  it("no name, no type, in any prompt kind", () => {
    const widget = D.widgets[0]!;
    const inputs = [
      { kind: "generate", request: "Show leads" },
      { kind: "edit", instruction: "Rename", widget, others: [] },
      { kind: "chat", request: "Show leads", dashboardTitle: "Leads", widgets: [] },
    ] as const;
    for (const extra of inputs) {
      const b = buildPrompt({ ...extra, schema: SCHEMA, source: SOURCE, includeSamples: true } as never);
      const text = b.messages.map((m) => m.content).join("\n");
      for (const name of HIDDEN) expect(text, `${extra.kind} ${name}`).not.toContain(name);
      expect(text).toContain('"name":"stage"');
    }
  });
  it("the validator view leaves them out too, the visible ones stay", () => {
    const cols = sourceSchemaOf(SCHEMA, SOURCE).sources[SOURCE]!.tables[0]!.columns.map((c) => c.name);
    expect(cols).toEqual(["id", "name", "stage", "created_at"]);
  });
});
