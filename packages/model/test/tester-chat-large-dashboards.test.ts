import { describe, expect, it } from "vitest";
import { buildPrompt, chatRoom, chatTurn, createScriptedProvider, promptLimits } from "../src/index.js";
import { EXAMPLE_DASHBOARD, SCHEMA, SOURCE, clone, json } from "./helpers.js";

/*
 * Black-box tests written by the tester from openspec/changes/chat-on-large-dashboards (prompt-builder, chat-panel) only.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const columns = Array.from({ length: 21 }, (_, i) => ({ name: `col_${String(i).padStart(2, "0")}_of_leads`, type: "text" as const }));
const schema = { namespace: "crm", tables: [{ name: "leads", kind: "table" as const, columns }] };
const W0 = EXAMPLE_DASHBOARD.widgets[0]!;
const card = (id: string, i: number) => ({ ...clone(W0), id, layout: { col: (i % 4) * 3, row: Math.floor(i / 4) * 2, w: 3, h: 2 } });
const dash = (n: number) => ({ version: 2, title: "Big", widgets: Array.from({ length: n }, (_, i) => card(`w${i}`, i)) }) as Any;
const padded = (n: number, pad: number) =>
  Array.from({ length: n }, (_, i) => ({ id: `w${i}`, component: "KpiCard", props: { title: "t".repeat(pad) }, layout: { col: 0, row: i, w: 3, h: 1 }, query: { source: "crm", table: "leads", note: "f".repeat(pad) } }));
const history = Array.from({ length: 12 }, (_, i) => ({ role: (i % 2 ? "assistant" : "user") as "user" | "assistant", text: `turn-${i}| ${"h".repeat(380)}` }));
const base = { request: "add one", schema, source: SOURCE, dashboardTitle: "Big", history };
const repair = { ...base, kind: "chat-repair" as const, previousOutput: "p".repeat(6000), issues: [{ code: "required", path: "/x", message: "m" }] };
const all = (p: { messages: { content: string }[] }) => p.messages.map((m) => m.content).join("\n");

describe("prompt-builder: the chat budget grows with a big dashboard", () => {
  it("24 widgets, one table of 21 columns, 12 turns: the prompt and its repair hold every column, at most 39 000", () => {
    for (const p of [buildPrompt({ ...base, kind: "chat", widgets: padded(24, 190) } as Any), buildPrompt({ ...repair, widgets: padded(24, 190) } as Any)]) {
      expect(p.stats.tablesIncluded).toBe(1);
      for (const c of columns) expect(all(p)).toContain(c.name);
      expect(all(p).length).toBeLessThanOrEqual(39_000);
    }
  });

  it("a small dashboard keeps the budget of 24 500", () => {
    const p = buildPrompt({ ...base, kind: "chat", widgets: padded(2, 100) } as Any);
    expect(p.stats.chars).toBeLessThanOrEqual(promptLimits.chatBudgetChars);
    expect(promptLimits.chatBudgetChars).toBe(24_500);
    expect(chatRoom.maxChars).toBe(39_000);
  });

  it("a very large dashboard: the oldest turns go, the last 2 stay, the dashboard is whole", () => {
    const p = buildPrompt({ ...base, kind: "chat", widgets: padded(24, 390) } as Any);
    const text = all(p);
    expect(text).not.toContain("turn-0|");
    expect(text).toContain("turn-10|");
    expect(text).toContain("turn-11|");
    expect(text).toContain('"w23"');
    expect(p.stats.tablesIncluded).toBe(1);
    expect(p.stats.chars).toBeLessThanOrEqual(39_000);
  });

  it("in a repair the previous answer is cut after the history, keeping at least 1 000 characters", () => {
    const p = buildPrompt({ ...repair, widgets: padded(24, 390) } as Any);
    const previous = p.messages.find((m) => m.role === "assistant")!.content;
    expect(previous.length).toBeGreaterThanOrEqual(1000);
    expect(previous.length).toBeLessThan(6000);
    expect(all(p)).toContain("turn-11|");
    expect(all(p)).not.toContain("turn-0|");
  });
});

const fresh = (n: number, broken = 0) => Array.from({ length: n }, (_, i) => ({ ...card(`n${i}`, 48 + i), ...(i >= n - broken ? { component: "Nope" } : {}) }));
const changes = (widgets: unknown[]) => json({ outcome: "changes", text: "Done.", widgets });
const turn = async (dashboard: Any, ...responses: string[]) => {
  const provider = createScriptedProvider({ responses: responses as Any });
  const r = (await chatTurn({ message: "Add widgets", dashboard, schema: SCHEMA, source: SOURCE, provider })) as Any;
  return { r, provider };
};

describe("chat-panel: partial answers and the limit", () => {
  it("12 widgets of which 3 are broken, twice: 9 stored, not marked repaired", async () => {
    const list = changes(fresh(12, 3));
    const { r } = await turn(dash(4), list, list);
    expect(r).toMatchObject({ status: "ok", outcome: "changes", text: "Added 9 of 12 widgets. 3 could not be built." });
    expect(r.dashboard.widgets).toHaveLength(13);
    expect(r.repaired ?? false).toBe(false);
  });

  it("a broken replacement, or only broken new widgets, store nothing", async () => {
    for (const bad of [changes([{ ...card("w0", 0), component: "Nope" }, ...fresh(1)]), changes(fresh(2, 2))]) {
      expect((await turn(dash(4), bad, bad)).r.status).toBe("failed");
    }
  });

  it("20 widgets and 12 more: the first 4; a full dashboard: words, nothing changes", async () => {
    const more = (await turn(dash(20), changes(fresh(12)))).r;
    expect(more.text).toBe("Added 4 of 12 widgets. A dashboard can hold up to 24.");
    expect(more.dashboard.widgets.slice(-4).map((w: Any) => w.id)).toEqual(["n0", "n1", "n2", "n3"]);
    const full = (await turn(dash(24), changes(fresh(3)))).r;
    expect(full).toMatchObject({ status: "ok", outcome: "message", text: "A dashboard can hold up to 24 widgets. Remove one to add another." });
  });

  it("no table fits beside the dashboard: prompt_too_large and no call", async () => {
    const huge = dash(24);
    for (const w of huge.widgets) {
      w.assumptions = Array.from({ length: 6 }, () => "a".repeat(160));
      w.query.filters = Array.from({ length: 20 }, () => ({ field: "stage", op: "eq", value: "v".repeat(60) }));
    }
    const { r, provider } = await turn(huge);
    expect(r).toMatchObject({ status: "failed", error: { code: "prompt_too_large" } });
    expect(provider.calls).toHaveLength(0);
  });
});
