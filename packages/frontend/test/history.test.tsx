import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Dashboard } from "@paneloom/catalog";
import { D, fakeApi } from "./helpers.js";
import { answerAll, renderCanvas, viewport } from "./canvas-helpers.js";
import { entryText, historyRows } from "../src/canvas/history.js";
import { relativeTime } from "../src/messages.js";

const real = window.matchMedia;
beforeEach(() => viewport(1280));
afterEach(() => {
  window.matchMedia = real;
  vi.restoreAllMocks();
});

const put = "/api/v1/dashboards/d1";
const versions = "/api/v1/dashboards/d1/versions";
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
type W = { id: string; props: Record<string, unknown>; pinned?: string[] };
const record = (dashboard: Dashboard, version: number) => ({ id: "d1", sourceId: "s1", title: "t", version, updatedAt: "x", dashboard });
const at = (minutesAgo: number) => new Date(Date.now() - minutesAgo * 60_000).toISOString();
const W0 = "leads-total";
const entry = (version: number, over: Record<string, unknown>) => ({ version, reason: "save", createdAt: at(1), widgetId: W0, change: null, ...over });

function setup(list: unknown[], o: { dashboard?: Dashboard; answer?: (api: ReturnType<typeof fakeApi>) => void } = {}) {
  const api = fakeApi();
  answerAll(api);
  api.on("GET", "/api/v1/sources", { body: { sources: [{ id: "s1", key: "crm", name: "CRM", type: "postgres", createdAt: "x" }] } });
  api.on("GET", versions, { body: { versions: list } });
  o.answer?.(api);
  const r = renderCanvas(api, { dashboard: o.dashboard ?? D });
  return { api, ...r };
}
async function openEdit(user: ReturnType<typeof setup>["user"]) {
  await waitFor(() => expect(screen.getByRole("region", { name: "Leads" }).querySelector('[data-state="ready"]')).toBeTruthy());
  await user.click(screen.getByRole("button", { name: "Show query of Leads" }));
  await user.click(screen.getByRole("tab", { name: "Edit" }));
  return screen.getByRole("complementary", { name: "Leads" });
}
const items = (panel: HTMLElement) => within(within(panel).getByRole("region", { name: "History" })).queryAllByRole("listitem").map((li) => li.textContent);

describe("history entries", () => {
  const w = D.widgets[0]!;
  it("texts and who, from the frame", () => {
    expect(entryText(entry(1, { reason: "generate", request: "leads this year", widgetId: null }) as never, w)).toEqual({ text: 'Created from "leads this year"', who: "ai" });
    expect(entryText(entry(5, { reason: "edit", request: "make it a total" }) as never, w)).toEqual({ text: 'Refined: "make it a total"', who: "ai" });
    expect(entryText(entry(3, { change: { widgetId: W0, action: "edit", field: "title", value: "Won leads" } }) as never, w)).toEqual({ text: 'Set "Won leads"', who: "you" });
    expect(entryText(entry(3, { change: { widgetId: W0, action: "pin", field: "polarity" } }) as never, w)).toEqual({ text: 'Pinned "Which change is good"', who: "you" });
    expect(entryText(entry(3, { change: { widgetId: W0, action: "unpin", field: "title" } }) as never, w)).toEqual({ text: 'Unpinned "Title"', who: "you" });
    expect(entryText(entry(4, { reason: "save", change: { widgetId: W0, action: "undo", field: "sort" } }) as never, w)).toEqual({ text: 'Undid "Sort"', who: "you" });
    expect(entryText(entry(4, { reason: "revert", change: { widgetId: W0, action: "undo" } }) as never, w)).toEqual({ text: "Undid the AI edit", who: "you" });
    expect(entryText(entry(4, {}) as never, w)).toEqual({ text: "Changed this widget", who: "you" });
  });
  describe("rows: toggles of one field are one row", () => {
    const toggle = (version: number, action: "pin" | "unpin", field = "title") => entry(version, { change: { widgetId: W0, action, field } }) as never;
    const texts = (list: unknown[]) => historyRows(list as never[], w).map((r) => r.text);
    const made = entry(1, { reason: "generate", request: "leads", widgetId: null });
    it("an odd run is its latest toggle", () => {
      expect(texts([toggle(5, "pin"), toggle(4, "unpin"), toggle(3, "pin"), made])).toEqual(['Pinned "Title"', 'Created from "leads"']);
    });
    it("an even run (back where it was) shows nothing", () => {
      expect(texts([toggle(4, "unpin"), toggle(3, "pin"), made])).toEqual(['Created from "leads"']);
      expect(texts([toggle(2, "pin"), toggle(1, "unpin")])).toEqual([]);
    });
    it("other fields and other changes break the run", () => {
      const edit = entry(4, { change: { widgetId: W0, action: "edit", field: "title", value: "Won" } }) as never;
      expect(texts([toggle(5, "unpin"), edit, toggle(3, "pin"), toggle(2, "unpin", "sort")])).toEqual(['Unpinned "Title"', 'Set "Won"', 'Pinned "Title"', 'Unpinned "Sort"']);
    });
    it("an undo says what it took back", () => {
      const undo = entry(5, { change: { widgetId: W0, action: "undo", field: "title" } }) as never;
      expect(texts([undo, toggle(4, "unpin"), made])).toEqual(['Undo: unpinned "Title"', 'Unpinned "Title"', 'Created from "leads"']);
      expect(texts([undo])).toEqual(['Undid "Title"']);
    });
  });
  it("relative time", () => {
    const now = 10_000_000;
    expect([0, 59_000, 6 * 60_000, 2 * 3600_000, 3 * 86400_000].map((d) => relativeTime(now - d, now))).toEqual(["now", "now", "6 min ago", "2 h ago", "3 d ago"]);
  });
});

describe("the History section", () => {
  it("lists the widget's versions newest first, each with who and when", async () => {
    const { user } = setup([
      entry(5, { reason: "edit", request: "show it as a total", createdAt: at(6) }),
      entry(4, { change: { widgetId: W0, action: "edit", field: "title", value: "Won leads" }, createdAt: at(0) }),
      entry(1, { reason: "generate", request: "leads", widgetId: null, createdAt: at(120) }),
    ]);
    const panel = await openEdit(user);
    await waitFor(() => expect(items(panel)).toHaveLength(3));
    expect(items(panel)).toEqual(['Refined: "show it as a total"AI · 6 min ago', 'Set "Won leads"You · now', 'Created from "leads"AI · 2 h ago']);
  });

  it("shows the latest 5 rows and 'Show all (N)' for the rest (decision D)", async () => {
    const list = Array.from({ length: 8 }, (_, i) => entry(9 - i, { change: { widgetId: W0, action: "edit", field: "title", value: `Title ${9 - i}` }, createdAt: at(i) }));
    const { user } = setup(list);
    const panel = await openEdit(user);
    await waitFor(() => expect(items(panel)).toHaveLength(5));
    expect(items(panel)[0]).toContain('Set "Title 9"');
    const more = within(panel).getByRole("button", { name: "Show all (8)" });
    expect(more.getAttribute("aria-expanded")).toBe("false");
    await user.click(more);
    expect(items(panel)).toHaveLength(8);
    const fewer = within(panel).getByRole("button", { name: "Show fewer" });
    expect(fewer.getAttribute("aria-expanded")).toBe("true");
    await user.click(fewer);
    expect(items(panel)).toHaveLength(5);
  });

  it("five rows or fewer have no 'Show all'", async () => {
    const { user } = setup(Array.from({ length: 5 }, (_, i) => entry(9 - i, { change: { widgetId: W0, action: "edit", field: "title", value: `T${i}` }, createdAt: at(i) })));
    const panel = await openEdit(user);
    await waitFor(() => expect(items(panel)).toHaveLength(5));
    expect(within(panel).queryByRole("button", { name: /Show all|Show fewer/ })).toBeNull();
  });

  it("an empty history says so and has no Undo button", async () => {
    const { user } = setup([]);
    const panel = await openEdit(user);
    expect(await within(panel).findByText("No changes yet.")).toBeTruthy();
    expect(within(panel).queryByRole("button", { name: /Undo/ })).toBeNull();
  });

  it("Undo restores this widget from the version before its latest entry and keeps the others; the entry is an undo", async () => {
    const current = clone(D);
    (current.widgets[0] as unknown as W).props["polarity"] = "lower_is_better";
    (current.widgets[0] as unknown as W).pinned = ["/props/polarity"];
    (current.widgets[1] as unknown as W).props["title"] = "Newer title of another widget";
    const { user, api } = setup(
      [entry(3, { change: { widgetId: W0, action: "edit", field: "polarity", value: "Lower is better" } }), entry(1, { reason: "generate", request: "leads", widgetId: null })],
      {
        dashboard: current,
        answer: (a) => {
          a.on("GET", `${versions}/2`, { body: { version: 2, reason: "save", createdAt: "x", dashboard: D } });
          a.on("PUT", put, { body: record(current, 4) });
        },
      },
    );
    const panel = await openEdit(user);
    const undo = await within(panel).findByRole("button", { name: 'Undo: set "Lower is better"' });
    expect(undo.getAttribute("aria-disabled")).toBe("false");
    await user.click(undo);
    await waitFor(() => expect(api.callsTo("PUT", put)).toHaveLength(1));
    const call = (await api.waitForCalls("PUT", put, 1))[0]!.body as { baseVersion: number; dashboard: Dashboard; change: unknown };
    expect(call.baseVersion).toBe(3);
    expect(call.change).toEqual({ widgetId: W0, action: "undo", field: "polarity" });
    expect(call.dashboard.widgets[0]).toEqual(D.widgets[0]);
    expect((call.dashboard.widgets[1] as unknown as W).props["title"]).toBe("Newer title of another widget");
    expect(call.dashboard.widgets.slice(2)).toEqual(current.widgets.slice(2));
  });

  it("Undo of an AI edit records an undo without a field", async () => {
    const { user, api } = setup([entry(4, { reason: "edit", request: "change it" })], {
      answer: (a) => {
        a.on("GET", `${versions}/3`, { body: { version: 3, reason: "save", createdAt: "x", dashboard: D } });
        a.on("PUT", put, { body: record(D, 5) });
      },
    });
    const panel = await openEdit(user);
    await user.click(await within(panel).findByRole("button", { name: 'Undo: refined: "change it"' }));
    await waitFor(() => expect(api.callsTo("PUT", put)).toHaveLength(1));
    expect(((await api.waitForCalls("PUT", put, 1))[0]!.body as { change: unknown }).change).toEqual({ widgetId: W0, action: "undo" });
  });

  it("an undo, or the creation, is not undoable", async () => {
    const a = setup([entry(4, { change: { widgetId: W0, action: "undo", field: "title" } })]);
    const panel = await openEdit(a.user);
    await within(panel).findByText('Undid "Title"');
    expect(within(panel).getByRole("button", { name: "Undo" }).getAttribute("aria-disabled")).toBe("true");
  });

  it("only the generation: nothing to undo", async () => {
    const { user } = setup([entry(1, { reason: "generate", request: "leads", widgetId: null })]);
    const panel = await openEdit(user);
    await within(panel).findByText('Created from "leads"');
    expect(within(panel).getByRole("button", { name: "Undo" }).getAttribute("aria-disabled")).toBe("true");
  });

  it("a rejected restore says so and changes nothing; a conflict reloads", async () => {
    const rejected = setup([entry(3, { change: { widgetId: W0, action: "pin", field: "title" } })], {
      answer: (a) => {
        a.on("GET", `${versions}/2`, { body: { version: 2, reason: "save", createdAt: "x", dashboard: D } });
        a.on("PUT", put, { status: 422, body: { error: "invalid_dashboard" } });
      },
    });
    const panel = await openEdit(rejected.user);
    await rejected.user.click(await within(panel).findByRole("button", { name: 'Undo: pinned "Title"' }));
    expect(await within(panel).findByText("The change could not be undone.")).toBeTruthy();
  });

  it("a conflict while undoing reloads the dashboard and says so", async () => {
    const { user, api } = setup([entry(3, { change: { widgetId: W0, action: "pin", field: "title" } })], {
      answer: (a) => {
        a.on("GET", `${versions}/2`, { body: { version: 2, reason: "save", createdAt: "x", dashboard: D } });
        a.on("PUT", put, { status: 409, body: { error: "version_conflict" } });
        a.on("GET", put, { body: record(D, 5) });
      },
    });
    const panel = await openEdit(user);
    await user.click(await within(panel).findByRole("button", { name: 'Undo: pinned "Title"' }));
    expect(await within(panel).findByText("The dashboard changed in the meantime, so your change was not saved. Try again.")).toBeTruthy();
    await waitFor(() => expect(api.callsTo("GET", put)).toHaveLength(1));
  });

  it("asks the server for this widget's versions only", async () => {
    const { user, api } = setup([]);
    await openEdit(user);
    await waitFor(() => expect(api.callsTo("GET", versions).length).toBeGreaterThan(0));
    expect((await api.waitForCalls("GET", versions, 1))[0]!.query.get("widgetId")).toBe(W0);
  });
});

describe("the History section's look", () => {
  it("Undo is a ghost button with the icon and the text, like Copy SQL, with the entry in its name", async () => {
    const { user } = setup([entry(3, { change: { widgetId: W0, action: "pin", field: "title" } })]);
    const panel = await openEdit(user);
    const undo = await within(panel).findByRole("button", { name: 'Undo: pinned "Title"' });
    expect(undo.textContent).toBe("Undo");
    expect(undo.className).toContain("pl-button--ghost");
    expect(undo.querySelector("svg")).toBeTruthy();
  });
  it("a disabled Undo (only the creation in the history) keeps its visible text as its name", async () => {
    const { user } = setup([entry(1, { reason: "generate", request: "leads", widgetId: null })]);
    const panel = await openEdit(user);
    const undo = within(panel).getByRole("button", { name: "Undo" });
    expect(undo.textContent).toBe("Undo");
    expect(undo.getAttribute("aria-disabled")).toBe("true");
  });
  it("the list is a filled card with separators and the sections are divided, from token variables only", () => {
    const css = readFileSync(resolve(import.meta.dirname, "../src/canvas/canvas.css"), "utf8");
    const rule = (sel: string) => css.slice(css.indexOf(`${sel} {`), css.indexOf("}", css.indexOf(`${sel} {`)));
    expect(rule(".history__list")).toContain("background: var(--color-surface-sunken)");
    expect(rule(".history__list")).toContain("border: 1px solid var(--color-border-default)");
    expect(rule(".history__list li + li")).toContain("border-top: 1px solid var(--color-border-default)");
    expect(rule(".edit-tab > section + section")).toContain("border-top: 1px solid var(--color-border-default)");
    expect(rule(".history__list") + rule(".edit-tab > section + section")).not.toMatch(/#[0-9a-f]{3,8}\b|rgb/i);
  });
});
