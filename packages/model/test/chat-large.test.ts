import { describe, expect, it } from "vitest";
import { buildPrompt, chatRoom, chatTurn, createScriptedProvider, promptLimits, type ChatResult } from "../src/index.js";
import { EXAMPLE_DASHBOARD, SCHEMA, SOURCE, clone, json } from "./helpers.js";

const W0 = EXAMPLE_DASHBOARD.widgets[0]!;
const card = (id: string, i: number) => ({ ...clone(W0), id, layout: { col: (i % 4) * 3, row: Math.floor(i / 4) * 2, w: 3, h: 2 } });
const dash = (n: number) => ({ version: 2, title: "Big", widgets: Array.from({ length: n }, (_, i) => card(`w${i}`, i)) }) as typeof EXAMPLE_DASHBOARD;
const fresh = (n: number, broken = 0) => Array.from({ length: n }, (_, i) => ({ ...card(`n${i}`, 48 + i), ...(i >= n - broken ? { component: "Nope" } : {}) }));
const changes = (widgets: unknown[]) => json({ outcome: "changes", text: "Done.", widgets });
const turn = (size: number, ...responses: unknown[]) => {
  const provider = createScriptedProvider({ responses: responses as never });
  return { provider, result: chatTurn({ message: "Add widgets", dashboard: dash(size), schema: SCHEMA, source: SOURCE, provider }) };
};
const summary = (r: ChatResult) => (r.status === "ok" && r.outcome === "changes" ? { text: r.text, dropped: r.dropped, widgets: r.dashboard.widgets.length } : r);

describe("valid new widgets are kept", () => {
  it("three broken of twelve, in the answer and its repair", async () => {
    const r = await turn(4, changes(fresh(12, 3)), changes(fresh(12, 3))).result;
    expect(summary(r)).toEqual({ text: "Added 9 of 12 widgets. 3 could not be built.", dropped: 3, widgets: 13 });
  });

  it("a repair that fails as a whole keeps the first answer; one that lists fewer says so", async () => {
    expect(summary(await turn(4, changes(fresh(3, 1)), "no json").result)).toMatchObject({ text: "Added 2 of 3 widgets. 1 could not be built.", widgets: 6 });
    expect(summary(await turn(4, changes(fresh(3, 1)), changes(fresh(1))).result)).toMatchObject({ text: "Added 1 of 3 widgets. 2 could not be built.", widgets: 5 });
  });

  it("a broken replacement, or nothing but broken widgets, fails as before", async () => {
    for (const bad of [changes([{ ...card("w0", 0), component: "Nope" }, ...fresh(1)]), changes(fresh(2, 2))]) {
      expect((await turn(4, bad, bad).result).status).toBe("failed");
    }
  });
});

describe("new widgets past the limit", () => {
  it("the first ones are added", async () => {
    expect(summary(await turn(20, changes(fresh(12))).result)).toEqual({ text: "Added 4 of 12 widgets. A dashboard can hold up to 24.", dropped: 8, widgets: 24 });
    expect(summary(await turn(20, changes(fresh(30))).result)).toMatchObject({ text: "Added 4 of 30 widgets. A dashboard can hold up to 24." });
  });

  it("broken and past the limit: both are said", async () => {
    const list = changes([...fresh(3), { ...card("x", 60), component: "Nope" }, ...Array.from({ length: 2 }, (_, i) => card(`y${i}`, 70 + i))]);
    expect(summary(await turn(20, list, list).result)).toMatchObject({ text: "Added 3 of 6 widgets. 1 could not be built. A dashboard can hold up to 24.", dropped: 3 });
  });

  it("a full dashboard changes nothing, in words", async () => {
    const r = await turn(24, changes(fresh(2))).result;
    expect(r).toMatchObject({ status: "ok", outcome: "message", text: "A dashboard can hold up to 24 widgets. Remove one to add another." });
  });
});

describe("a big dashboard", () => {
  const columns = Array.from({ length: 21 }, (_, i) => ({ name: `column_number_${i}`, type: "text" as const }));
  const schema = { namespace: "crm", tables: [{ name: "leads", kind: "table" as const, columns }] };
  const widgets = (n: number, pad: number) => Array.from({ length: n }, (_, i) => ({ id: `w${i}`, component: "KpiCard", props: { title: "t".repeat(pad) }, layout: { col: 0, row: i, w: 3, h: 1 }, query: { source: "crm", table: "leads", filters: "f".repeat(pad) } }));
  const history = Array.from({ length: 12 }, (_, i) => ({ role: "user" as const, text: `turn-${i} ${"h".repeat(380)}` }));
  const base = { request: "add one", schema, source: SOURCE, dashboardTitle: "Big", history };
  const previousOutput = "p".repeat(9000);
  const repair = { ...base, kind: "chat-repair" as const, previousOutput, issues: [{ code: "required", path: "/x", message: "m" }] };

  it("24 widgets and their repair keep every column", () => {
    for (const p of [buildPrompt({ ...base, kind: "chat", widgets: widgets(24, 180) }), buildPrompt({ ...repair, widgets: widgets(24, 180) })]) {
      expect(p.stats.tablesIncluded).toBe(1);
      expect(p.messages[1]!.content).toContain("column_number_20");
      expect(p.stats.chars).toBeGreaterThan(promptLimits.chatBudgetChars);
      expect(p.stats.chars).toBeLessThanOrEqual(chatRoom.maxChars);
    }
  });

  it("old history gives way first, then the previous answer", () => {
    // the size of one widget grows until history, then the previous answer, is cut
    const p = buildPrompt({ ...repair, widgets: widgets(24, 310) });
    expect(p.stats.tablesIncluded).toBe(1);
    const user = p.messages[1]!.content;
    expect(user).not.toContain("turn-0 ");
    expect(user).toContain("turn-11 ");
    expect(user).toContain("turn-10 ");
    const q = buildPrompt({ ...repair, widgets: widgets(24, 370) });
    const kept = q.messages[2]!.content;
    expect(q.messages[1]!.content).not.toContain("turn-9 ");
    expect(q.messages[1]!.content).toContain("turn-10 ");
    expect(kept.endsWith("[cut]")).toBe(true);
    expect(kept.length).toBeGreaterThanOrEqual(chatRoom.keepPreviousChars);
    expect(kept.length).toBeLessThan(promptLimits.previousOutputChars);
  });

  it("no chat call is made with a schema that holds no table", async () => {
    const huge = dash(24);
    for (const w of huge.widgets) w.assumptions = Array.from({ length: 6 }, () => "a".repeat(160));
    for (const w of huge.widgets) (w.query as { filters: unknown[] }).filters = Array.from({ length: 20 }, () => ({ field: "stage", op: "eq", value: "v".repeat(60) }));
    const provider = createScriptedProvider({ responses: [] });
    const r = await chatTurn({ message: "Do it", dashboard: huge, schema: SCHEMA, source: SOURCE, provider });
    expect(r).toMatchObject({ status: "failed", error: { code: "prompt_too_large" } });
    expect(provider.calls).toHaveLength(0);
  });
});
