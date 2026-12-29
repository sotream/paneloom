import { buildPrompt, describeCatalog } from "@paneloom/model";
import { REPLACED, undoKeepMoney } from "../../model/test/tester-keep-money-lines.js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, D, json, SRC_URL, startService, type Service } from "./api-harness.js";

/*
 * Black-box tests of change remove-widget (#912), backend half: the chat route with a widget selected. Written from the change's
 * chat-panel delta ("A removal asked for with a widget selected", "A refusal with a widget selected"), design.md and docs/api.md
 * only. The model is the harness's scripted fake (no billed call); `s.fake.requests` counts model calls.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
let s: Service;
let sourceId = "";
let n = 0;
const FIXED =
  "I can only change the selected widget. To add or change another one, clear the selection with × and ask again. To remove this one, use “Remove widget” in Edit.";
const W = D.widgets as Any[];
const target = W[0]!; // KpiCard "Leads"
const ttl = (w: Any) => w.props.title as string;

beforeAll(async () => {
  await createFixtures();
  s = await startService();
  const src = await s.api("POST", "/api/v1/sources", {
    name: "CRM",
    key: "crm",
    type: "postgres",
    url: SRC_URL,
    schema: "crm",
  });
  sourceId = src.body.id;
}, 120_000);
afterAll(async () => {
  await s?.stop();
});

const newDash = async () => {
  const r = await s.api("POST", "/api/v1/dashboards", {
    sourceId,
    dashboard: { ...D, title: `Remove ${++n}` },
  });
  expect(r.status).toBe(201);
  return r.body as { id: string; version: number };
};
const say = (id: string, body: Record<string, unknown>, token?: string) =>
  s.api("POST", `/api/v1/dashboards/${id}/chat`, body, token ? { token } : {});
const thread = async (id: string) =>
  (await s.api("GET", `/api/v1/dashboards/${id}/chat`)).body as {
    version: number;
    messages: Any[];
  };
const dashOf = async (id: string) => (await s.api("GET", `/api/v1/dashboards/${id}`)).body;
const calls = () => s.fake.requests.length;
const chatRuns = async () =>
  (((await s.api("GET", "/api/v1/runs?kind=chat")).body.runs ?? []) as Any[]).length;
/** A scoped turn on the current version. */
const scoped = async (id: string, message: string, w: Any = target) =>
  say(id, { message, baseVersion: (await dashOf(id)).version, widgetId: w.id });

describe("A removal asked for with a widget selected: answered without the model", () => {
  const WORDS = [
    "Delete",
    "remove it",
    "Hide this widget please",
    `remove ${ttl(target)}`,
    "drop",
    "get rid of it",
    "REMOVE!!!",
    "Remove the selected widget.",
    "please, delete this",
    "hide",
    `Delete the ${ttl(target)} widget`,
    "get rid of this widget",
  ];
  for (const words of WORDS)
    it(`"${words}" gives a propose_remove for the selected widget and no model call`, async () => {
      const d = await newDash();
      s.script([json({ outcome: "message", text: "MODEL WAS CALLED" })]);
      const c0 = calls();
      const r = await scoped(d.id, words);
      expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
      expect(calls(), "no model call").toBe(c0);
      expect(r.body).toMatchObject({ status: "ok", outcome: "propose_remove", version: d.version });
      expect(r.body.assistant.outcome).toBe("propose_remove");
      expect(r.body.assistant.detail.widgets).toEqual([
        { id: target.id, title: ttl(target), type: target.component },
      ]);
      expect(typeof r.body.assistant.text).toBe("string");
      expect(r.body.assistant.text).not.toContain("MODEL WAS CALLED");
      // stored the same way
      const t = await thread(d.id);
      expect(t.messages).toHaveLength(2);
      expect(t.messages[0]).toMatchObject({ role: "user", text: words, widgetId: target.id });
      expect(t.messages[1]).toMatchObject({
        role: "assistant",
        outcome: "propose_remove",
        detail: { widgets: [{ id: target.id, title: ttl(target), type: target.component }] },
      });
    });

  it("every widget type: the proposal names that widget's type", async () => {
    const d = await newDash();
    for (const w of W.filter((x) => x.props?.title)) {
      const r = await scoped(d.id, "remove", w);
      expect(r.body.assistant.detail.widgets, w.id).toEqual([
        { id: w.id, title: ttl(w), type: w.component },
      ]);
    }
  });

  it("nothing is removed at once: the version and the widgets are unchanged; the proposal's button path (PUT without the widget) then stores one version", async () => {
    const d = await newDash();
    const r = await scoped(d.id, "delete");
    expect(r.body.outcome).toBe("propose_remove");
    const cur = await dashOf(d.id);
    expect(cur.version).toBe(d.version);
    expect(cur.dashboard.widgets.map((w: Any) => w.id)).toContain(target.id);
    const put = await s.api("PUT", `/api/v1/dashboards/${d.id}`, {
      baseVersion: cur.version,
      dashboard: {
        ...cur.dashboard,
        widgets: cur.dashboard.widgets.filter((w: Any) => w.id !== target.id),
      },
      appliesMessageId: r.body.assistant.id,
    });
    expect(put.status).toBe(200);
    expect(put.body.version).toBe(d.version + 1);
  });

  it("the turn writes one chat audit entry with no model, and counts as a message for the rate limit", async () => {
    const d = await newDash();
    const before = await chatRuns();
    const r = await scoped(d.id, "remove");
    expect(r.status).toBe(200);
    expect(await chatRuns()).toBe(before + 1);
    const runs = ((await s.api("GET", "/api/v1/runs?kind=chat")).body.runs ?? []) as Any[];
    const newest = runs[0];
    expect(JSON.stringify(newest)).not.toMatch(/"prompt/i); // no prompt ids
  });

  it("an unknown widgetId is 404 widget_not_found and stores nothing; a stale baseVersion is 409 and stores nothing", async () => {
    const d = await newDash();
    const c0 = calls();
    const a = await say(d.id, {
      message: "remove",
      baseVersion: d.version,
      widgetId: "no-such-widget",
    });
    expect(a.status).toBe(404);
    expect(JSON.stringify(a.body)).toContain("widget_not_found");
    const b = await say(d.id, {
      message: "remove",
      baseVersion: d.version + 5,
      widgetId: target.id,
    });
    expect(b.status).toBe(409);
    expect((await thread(d.id)).messages).toHaveLength(0);
    expect(calls()).toBe(c0);
  });

  it("a viewer token cannot send the turn (403) and nothing is stored", async () => {
    const d = await newDash();
    const t = await s.api("POST", "/api/v1/tokens", { name: "Reader", role: "viewer" });
    expect(t.status).toBe(201);
    const r = await say(
      d.id,
      { message: "remove", baseVersion: d.version, widgetId: target.id },
      t.body.token,
    );
    expect(r.status).toBe(403);
    expect((await thread(d.id)).messages).toHaveLength(0);
  });
});

describe("More than a removal goes to the model as before", () => {
  const LONGER = [
    "remove the legend",
    "hide the zero rows",
    `remove ${ttl(W[1])}`,
    "delete the rows older than 2020",
    "remove it and add a table",
    "do not remove it",
    "borrar este widget",
    "видали",
  ];
  for (const words of LONGER)
    it(`"${words}" with a widget selected reaches the model and makes no proposal`, async () => {
      const d = await newDash();
      s.script([json({ outcome: "message", text: "Handled by the model." })]);
      const c0 = calls();
      const r = await scoped(d.id, words);
      expect(r.status).toBe(200);
      expect(calls(), "the model was called once").toBe(c0 + 1);
      expect(r.body.outcome).not.toBe("propose_remove");
      expect((await thread(d.id)).messages.some((m) => m.outcome === "propose_remove")).toBe(false);
    });

  it('"hide the zero rows" answered with changes is an ordinary change and its words are kept', async () => {
    const d = await newDash();
    const cur = await dashOf(d.id);
    const old = cur.dashboard.widgets.find((w: Any) => w.id === W[3]!.id);
    s.script([
      json({
        outcome: "changes",
        text: "Zero rows are hidden.",
        widgets: [{ ...old, props: { ...old.props, title: "Recent leads (no zeros)" } }],
      }),
    ]);
    const r = await scoped(d.id, "hide the zero rows", W[3]);
    expect(r.body).toMatchObject({ status: "ok", outcome: "changes", version: d.version + 1 });
    expect(r.body.assistant.text).toBe("Zero rows are hidden.");
    expect(r.body.assistant.text).not.toBe(FIXED);
  });

  it("without a selection the same words go to the model and may be answered with a proposal", async () => {
    const d = await newDash();
    s.script([json({ outcome: "propose_remove", widgetIds: [target.id], text: "Leads can go." })]);
    const c0 = calls();
    const r = await say(d.id, { message: `delete ${ttl(target)}`, baseVersion: d.version });
    expect(calls()).toBe(c0 + 1);
    expect(r.body).toMatchObject({ status: "ok", outcome: "propose_remove" });
    expect(r.body.assistant.text).toBe("Leads can go.");
    s.script([json({ outcome: "message", text: "Which one?" })]);
    const c1 = calls();
    const r2 = await say(d.id, { message: "delete", baseVersion: d.version });
    expect(calls(), "a bare 'delete' with no selection also goes to the model").toBe(c1 + 1);
    expect(r2.body.assistant.text).toBe("Which one?");
  });
});

describe("A refusal with a widget selected carries the fixed sentence", () => {
  const REFUSALS = [
    "Only one widget is selected. Clear the selection first.",
    "I can't add a chart while a widget is selected.",
    "A widget is selected, so I can only change that one. Please clear the selection.",
    "Please select the other widget by clearing this selection first.",
    "To remove it I would need the selection cleared; that is not possible here.",
  ];
  for (const words of REFUSALS)
    it(`the model's "${words.slice(0, 48)}..." is replaced, kept as outcome message, stored and shown with the fixed sentence`, async () => {
      const d = await newDash();
      s.script([json({ outcome: "message", text: words })]);
      const r = await scoped(d.id, "add a table of orders by month");
      expect(r.status).toBe(200);
      expect(r.body).toMatchObject({ status: "ok", outcome: "message", version: d.version });
      expect(r.body.assistant.text).toBe(FIXED);
      const t = await thread(d.id);
      expect(t.messages[1]).toMatchObject({ role: "assistant", outcome: "message", text: FIXED });
      expect((await dashOf(d.id)).version).toBe(d.version);
    });

  it("a change of another widget is refused with the same sentence (the selected one is untouched)", async () => {
    const d = await newDash();
    s.script([
      json({
        outcome: "message",
        text: `One widget is selected; clear the selection to change ${ttl(W[1])}.`,
      }),
    ]);
    const r = await scoped(d.id, `rename ${ttl(W[1])} to Monthly`);
    expect(r.body.assistant.text).toBe(FIXED);
  });

  it("a message answer that does not mention the selection is shown as it is", async () => {
    for (const text of [
      "The data has no forecast.",
      "This card counts all rows of the leads table.",
      "I cannot answer that from the data.",
    ]) {
      const d = await newDash();
      s.script([json({ outcome: "message", text })]);
      const r = await scoped(d.id, "what is the forecast?");
      expect(r.body.assistant.text).toBe(text);
      expect((await thread(d.id)).messages[1]!.text).toBe(text);
    }
  });

  it("a clarify answer is not replaced, even if its question says selected", async () => {
    const d = await newDash();
    s.script([
      json({
        clarification: {
          question: "Which stage of the selected widget did you mean?",
          options: ["won", "lost"],
        },
      }),
    ]);
    const r = await scoped(d.id, "show stage");
    expect(r.body.outcome).toBe("clarify");
    expect(r.body.assistant.text).not.toBe(FIXED);
    expect(r.body.assistant.text).toContain("selected widget");
  });

  it("a changes answer is not replaced, even if its words say selected", async () => {
    const d = await newDash();
    const old = (await dashOf(d.id)).dashboard.widgets.find((w: Any) => w.id === target.id);
    s.script([
      json({
        outcome: "changes",
        text: "Changed the selected widget to the average.",
        widgets: [{ ...old, props: { ...old.props, title: "Leads avg" } }],
      }),
    ]);
    const r = await scoped(d.id, "Use the average");
    expect(r.body.outcome).toBe("changes");
    expect(r.body.assistant.text).toBe("Changed the selected widget to the average.");
  });

  it("with no widget selected the fixed sentence is never used, whatever the words", async () => {
    const d = await newDash();
    s.script([
      json({
        outcome: "message",
        text: "Nothing is selected, so I can add a chart; select a source first.",
      }),
    ]);
    const r = await say(d.id, { message: "add a chart", baseVersion: d.version });
    expect(r.body.assistant.text).toBe(
      "Nothing is selected, so I can add a chart; select a source first.",
    );
  });

  it("a word that only contains 'select' inside is not a mention (starts-with rule): 'preselected', 'unselect'", async () => {
    const d = await newDash();
    s.script([
      json({
        outcome: "message",
        text: "The month was preselected and the filter is unselected by default.",
      }),
    ]);
    const r = await scoped(d.id, "which month is the default?");
    expect(r.body.assistant.text).toBe(
      "The month was preselected and the filter is unselected by default.",
    );
  });

  it("a mention in other letter case ('Selection', 'SELECTED') is a mention", async () => {
    const d = await newDash();
    s.script([json({ outcome: "message", text: "Selection must be cleared first." })]);
    const a = await scoped(d.id, "add a chart");
    expect(a.body.assistant.text).toBe(FIXED);
    s.script([json({ outcome: "message", text: "ONE WIDGET IS SELECTED." })]);
    const b = await scoped(d.id, "add another chart");
    expect(b.body.assistant.text).toBe(FIXED);
  });

  it("the fixed sentence is stored text, so it is also what GET /chat returns after a reload", async () => {
    const d = await newDash();
    s.script([json({ outcome: "message", text: "Clear the selection, please." })]);
    await scoped(d.id, "add a chart");
    expect((await thread(d.id)).messages[1]!.text).toBe(FIXED);
  });
});

// last: it starts a second service, which resets the database
describe("The rate limit counts a selected-widget removal as a message", () => {
  it("RATE_LIMIT_MODEL=1: the second turn is 429, with or without the model", async () => {
    const lim = await startService({ RATE_LIMIT_MODEL: "1" });
    try {
      const src = await lim.api("POST", "/api/v1/sources", {
        name: "CRM",
        key: "crm",
        type: "postgres",
        url: SRC_URL,
        schema: "crm",
      });
      const d = (
        await lim.api("POST", "/api/v1/dashboards", {
          sourceId: src.body.id,
          dashboard: { ...D, title: "Limited" },
        })
      ).body as Any;
      const a = await lim.api("POST", `/api/v1/dashboards/${d.id}/chat`, {
        message: "remove",
        baseVersion: d.version,
        widgetId: target.id,
      });
      expect(a.status, JSON.stringify(a.body).slice(0, 200)).toBe(200);
      const b = await lim.api("POST", `/api/v1/dashboards/${d.id}/chat`, {
        message: "remove",
        baseVersion: d.version,
        widgetId: target.id,
      });
      expect(b.status).toBe(429);
    } finally {
      await lim.stop();
    }
  });
});

describe("The prompts changed only by the catalog description", () => {
  // remove-widget says "no prompt text, prompt id or golden prompt file SHALL change"; after widget-rows the only change is the catalog
  // description (prompt-builder "The catalog description": 2 941 to 3 271 characters, so every system message is 330 characters longer).
  it("the layout line names rows and the old layout line is gone; the description is 3 271 characters", () => {
    const text = describeCatalog();
    expect(text).toHaveLength(3271);
    expect(text).toContain(
      "Layout: widgets sit in rows of 1 to 4 that fill the 12 columns and share one height;",
    );
    expect(text).not.toContain(
      "Layout: 12 columns, rows 0..199, sizes are columns x rows, widgets must not overlap, at most 24 widgets.",
    );
  });

  it("a plain generate system message is 13 034 characters: the 1 112 of the wording of keep-money-and-mixed-bases and spelling-assumption-entry, and under it 11 922, the old length plus the 330 of the description (and the 1 010 of the two lines of value-rules-in-prompt, and the 1 033 of the snapshot line of snapshot-measures) and nothing else", () => {
    const schema = {
      namespace: "s",
      tables: [
        { name: "t", columns: [{ name: "a", type: "number" }] },
        { name: "u", columns: [{ name: "b", type: "text" }] },
      ],
    } as Any;
    const built = buildPrompt({
      kind: "generate",
      request: "x",
      schema,
      source: "s",
      priorClarifications: 0,
    } as Any);
    const content = built.messages[0]!.content;
    // the schema carries no data check, so the two signal lines (the first two pairs) are not in this message
    for (const [added] of REPLACED.slice(0, 2)) expect(content).not.toContain(added);
    for (const [added] of REPLACED.slice(2)) expect(content).toContain(added);
    expect(undoKeepMoney(content)).toHaveLength(11922);
    expect(content).toHaveLength(11922 + 1112);
    expect(content).toContain(describeCatalog());
  });
});
