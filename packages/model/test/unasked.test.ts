import { describe, expect, it } from "vitest";
import { buildPrompt, chatTurn, createScriptedProvider, editWidget, generateDashboard } from "../src/index.js";
import { EXAMPLE_DASHBOARD as D, REQUEST, SCHEMA, SOURCE, clone, edited, json } from "./helpers.js";

/* `unasked` is the code's own mark: never sent to a model, never taken from one. */
const filters = [{ field: "stage", op: "eq", value: "won" }];
const plain = clone(D);
for (const w of plain.widgets) w.query.filters = clone(filters) as never;
const marked = clone(plain);
for (const w of marked.widgets) w.unasked = [0];

describe("unasked is never sent", () => {
  const same = (build: (d: typeof D) => unknown) => expect(build(marked)).toEqual(build(plain));
  const base = { request: "Do it", instruction: "Do it", schema: SCHEMA, source: SOURCE, previousOutput: "{}", issues: [] };
  it("chat, scoped chat and edit messages are those of the same dashboard without it", () => {
    for (const kind of ["chat", "chat-repair"] as const) {
      same((d) => buildPrompt({ ...base, kind, dashboardTitle: d.title, widgets: d.widgets }));
      same((d) => buildPrompt({ ...base, kind, widget: d.widgets[0], others: d.widgets.slice(1) }));
    }
    for (const kind of ["edit", "edit-repair"] as const) same((d) => buildPrompt({ ...base, kind, widget: d.widgets[0], others: d.widgets.slice(1) }));
  });
  it("a dashboard near the size limit is cut at the same place", () => {
    // the marks would make the JSON longer than the limit for the full form
    for (let n = 1; n <= 12; n++) same((d) => buildPrompt({ ...base, kind: "chat", dashboardTitle: "T", widgets: Array.from({ length: n }, () => d.widgets).flat() }));
  });
});

describe("unasked from a model is dropped", () => {
  const provider = (answer: unknown) => createScriptedProvider({ responses: [json(answer)] as never });
  it("in generate, edit and chat, a wrong one too", async () => {
    const wrong = (w: object) => ({ ...clone(w), unasked: [7] });
    const g = await generateDashboard({ request: REQUEST, schema: SCHEMA, source: SOURCE, provider: provider({ ...clone(D), widgets: D.widgets.map(wrong) }) });
    expect(g.status === "ok" && g.dashboard.widgets.some((w) => "unasked" in w)).toBe(false);
    expect(g.status).toBe("ok");
    const e = await editWidget({ dashboard: marked, widgetId: D.widgets[0]!.id, instruction: "Change it", schema: SCHEMA, source: SOURCE, provider: provider(wrong(edited(plain.widgets[0]!, {}))) });
    expect(e.status === "ok" && "unasked" in e.widget).toBe(false);
    expect(e.status).toBe("ok");
    const c = await chatTurn({ message: "Do it", dashboard: marked, schema: SCHEMA, source: SOURCE, provider: provider({ outcome: "changes", text: "Done.", widgets: [wrong(plain.widgets[0]!)] }) });
    if (c.status !== "ok" || c.outcome !== "changes") throw new Error(c.status);
    expect(c.dashboard.widgets[0]).not.toHaveProperty("unasked");
    expect(c.dashboard.widgets[1]!.unasked).toEqual([0]);
  });
});
