import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Dashboard } from "@paneloom/catalog";
import { D, fakeApi, never } from "./helpers.js";
import { answerAll, renderCanvas, viewport } from "./canvas-helpers.js";

const section = (name: string) => screen.getByRole("region", { name });
const run = (id: string) => `/api/v1/dashboards/d1/widgets/${id}/run`;
const edit = "/api/v1/dashboards/d1/widgets/leads-total/edit";
const trace = { model: "m", promptIds: ["edit@1"] };
const real = window.matchMedia;
beforeEach(() => viewport(1280));
afterEach(() => {
  window.matchMedia = real;
});

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const Dp: Dashboard = clone(D);
(Dp.widgets[0]!.props as { title: string }).title = "Total leads";

describe("query view", () => {
  it("opens the inspector without a successful run: details and Copy for AI need only the widget", async () => {
    const api = fakeApi();
    answerAll(api, "d1", ["leads-per-month", "leads-by-stage", "recent-leads"]);
    api.on("POST", run("leads-total"), { status: 500, body: { error: "x" } });
    const { user } = renderCanvas(api);
    await screen.findByRole("alert");
    const btn = screen.getByRole("button", { name: "Show query of Leads" }) as HTMLButtonElement;
    expect(btn.disabled).toBe(false);
    await user.click(btn);
    expect(screen.getByRole("tab", { name: "Query", selected: true })).toBeTruthy();
  });
});

async function openEdit(user: ReturnType<typeof renderCanvas>["user"], text: string) {
  await user.click(screen.getByRole("button", { name: "Edit Leads with AI" }));
  await user.type(screen.getByLabelText("What should change?"), text);
}

describe("point edit and undo", () => {
  it("applies, reruns only the edited widget, then undoes", async () => {
    const api = fakeApi();
    answerAll(api);
    api.on("POST", edit, { body: { status: "ok", widget: Dp.widgets[0], version: 4, dashboard: Dp, trace } });
    api.on("POST", "/api/v1/dashboards/d1/revert", { body: { id: "d1", sourceId: "s1", title: "CRM overview", version: 5, updatedAt: "x", dashboard: D } });
    const seen: unknown[] = [];
    const { user } = renderCanvas(api, { onRecord: (r) => seen.push(r) });
    await within(section("Leads")).findByText("30");
    await within(section("Recent leads")).findByText("25 of 25 rows · sorted by Created, highest first");
    expect(screen.queryByRole("button", { name: "Undo last change" })).toBeNull();
    api.calls.length = 0;
    await openEdit(user, "Rename it to Total leads");
    expect(screen.getByText("Changes only this widget. The rest of the dashboard stays as it is.")).toBeTruthy();
    expect(screen.queryByText("Only this widget changes.")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Refine" }));
    expect(await screen.findByRole("region", { name: "Total leads" })).toBeTruthy();
    expect(api.callsTo("POST", edit)[0]?.body).toEqual({ instruction: "Rename it to Total leads" });
    expect(screen.getByText("Widget updated.")).toBeTruthy();
    await within(section("Total leads")).findByText("30");
    expect(api.calls.filter((c) => c.path.endsWith("/run")).map((c) => c.path)).toEqual([run("leads-total")]);
    expect(seen).toHaveLength(1);
    expect(screen.queryByLabelText("What should change?")).toBeNull();

    await user.click(screen.getByRole("button", { name: "Undo last change" }));
    expect(await screen.findByRole("region", { name: "Leads" })).toBeTruthy();
    expect(api.callsTo("POST", "/api/v1/dashboards/d1/revert")[0]?.body).toEqual({ toVersion: 3, change: { widgetId: "leads-total", action: "undo" } });
    expect(screen.getByText("Change undone.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Undo last change" })).toBeNull();
    expect(seen).toHaveLength(2);
  });

  it("undo after a second edit goes to the version before that edit", async () => {
    const api = fakeApi();
    answerAll(api);
    const Dq = clone(Dp);
    (Dq.widgets[0]!.props as { title: string }).title = "Lead count";
    let n = 0;
    api.on("POST", edit, () => (n++ ? { body: { status: "ok", widget: Dq.widgets[0], version: 5, dashboard: Dq, trace } } : { body: { status: "ok", widget: Dp.widgets[0], version: 4, dashboard: Dp, trace } }));
    api.on("POST", "/api/v1/dashboards/d1/revert", { body: { id: "d1", sourceId: "s1", title: "t", version: 6, updatedAt: "x", dashboard: Dp } });
    const { user } = renderCanvas(api);
    await screen.findAllByText("30");
    await openEdit(user, "one");
    await user.click(screen.getByRole("button", { name: "Refine" }));
    await screen.findByRole("region", { name: "Total leads" });
    await user.click(screen.getByRole("button", { name: "Edit Total leads with AI" }));
    await user.type(screen.getByLabelText("What should change?"), "two");
    await user.click(screen.getByRole("button", { name: "Refine" }));
    await screen.findByRole("region", { name: "Lead count" });
    await user.click(screen.getByRole("button", { name: "Undo last change" }));
    await waitFor(() => expect(api.callsTo("POST", "/api/v1/dashboards/d1/revert")).toHaveLength(1));
    expect(api.callsTo("POST", "/api/v1/dashboards/d1/revert")[0]?.body).toEqual({ toVersion: 4, change: { widgetId: "leads-total", action: "undo" } });
  });

  it("no undo after leaving", async () => {
    const api = fakeApi();
    answerAll(api);
    api.on("POST", edit, { body: { status: "ok", widget: Dp.widgets[0], version: 4, dashboard: Dp, trace } });
    const { user, unmount } = renderCanvas(api);
    await screen.findAllByText("30");
    await openEdit(user, "x");
    await user.click(screen.getByRole("button", { name: "Refine" }));
    await screen.findByRole("button", { name: "Undo last change" });
    unmount();
    renderCanvas(api);
    await screen.findAllByText("30");
    expect(screen.queryByRole("button", { name: "Undo last change" })).toBeNull();
  });

  it("undo failure keeps the button", async () => {
    const api = fakeApi();
    answerAll(api);
    api.on("POST", edit, { body: { status: "ok", widget: Dp.widgets[0], version: 4, dashboard: Dp, trace } });
    api.on("POST", "/api/v1/dashboards/d1/revert", { status: 500, body: { error: "x" } });
    const { user } = renderCanvas(api);
    await screen.findAllByText("30");
    await openEdit(user, "x");
    await user.click(screen.getByRole("button", { name: "Refine" }));
    await user.click(await screen.findByRole("button", { name: "Undo last change" }));
    expect((await screen.findByRole("alert")).textContent).toBe("The change could not be undone.");
    expect(screen.getByRole("button", { name: "Undo last change" })).toBeTruthy();
  });

  it("a failed edit changes nothing and keeps the instruction", async () => {
    const api = fakeApi();
    answerAll(api);
    api.on("POST", edit, { body: { status: "failed", error: { code: "invalid_widget", message: "SELECT secret" }, trace } });
    const { user } = renderCanvas(api);
    await screen.findAllByText("30");
    await openEdit(user, "make it weird");
    await user.click(screen.getByRole("button", { name: "Refine" }));
    expect((await screen.findByRole("alert")).textContent).toBe("The change could not be applied. The widget is unchanged.");
    expect((screen.getByLabelText("What should change?") as HTMLTextAreaElement).value).toBe("make it weird");
    expect(document.body.textContent).not.toContain("SELECT secret");
    expect(screen.queryByRole("button", { name: "Undo last change" })).toBeNull();
    expect(section("Leads")).toBeTruthy();
  });

  it("a model failure code gets its sentence first", async () => {
    const api = fakeApi();
    answerAll(api);
    api.on("POST", edit, { body: { status: "failed", error: { code: "provider_timeout" }, trace } });
    const { user } = renderCanvas(api);
    await screen.findAllByText("30");
    await openEdit(user, "x");
    await user.click(screen.getByRole("button", { name: "Refine" }));
    expect((await screen.findByRole("alert")).textContent).toBe("The model took too long to answer. The change could not be applied. The widget is unchanged.");
  });

  it("clarification raises priorClarifications and extends the instruction", async () => {
    const api = fakeApi();
    answerAll(api);
    let n = 0;
    api.on("POST", edit, () =>
      n++
        ? { body: { status: "ok", widget: Dp.widgets[0], version: 4, dashboard: Dp, trace } }
        : { body: { status: "clarification", clarification: { question: "Which format?", options: ["Number", "Percent"] }, trace } },
    );
    const { user } = renderCanvas(api);
    await screen.findAllByText("30");
    await openEdit(user, "change format");
    await user.click(screen.getByRole("button", { name: "Refine" }));
    expect(await screen.findByText("Which format?")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Percent" }));
    await screen.findByText("Widget updated.");
    const [first, second] = api.callsTo("POST", edit);
    expect(first?.body).toEqual({ instruction: "change format" });
    expect(second?.body).toMatchObject({ priorClarifications: 1 });
    expect((second?.body as { instruction: string }).instruction).toMatch(/Clarification: Which format\? - Percent$/);
  });

  it("cancel aborts and keeps the form", async () => {
    const api = fakeApi();
    answerAll(api);
    api.on("POST", edit, never);
    const { user } = renderCanvas(api);
    await screen.findAllByText("30");
    await openEdit(user, "slow");
    await user.click(screen.getByRole("button", { name: "Refine" }));
    expect(await screen.findByText("Applying the change...")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(api.callsTo("POST", edit)[0]?.signal?.aborted).toBe(true);
    expect((screen.getByLabelText("What should change?") as HTMLTextAreaElement).value).toBe("slow");
    expect(screen.queryByRole("alert")).toBeNull();
    // the widget and its data are as they were: no cancelled card, no new run, no new version
    expect(within(section("Leads")).getByText("30")).toBeTruthy();
    expect(screen.queryByText("Query cancelled")).toBeNull();
    expect(api.calls.filter((c) => c.method === "PUT" || c.path.endsWith("/revert"))).toHaveLength(0);
  });

  it("length limit", async () => {
    const api = fakeApi();
    answerAll(api);
    const { user } = renderCanvas(api);
    await screen.findAllByText("30");
    await user.click(screen.getByRole("button", { name: "Edit Leads with AI" }));
    const box = screen.getByLabelText("What should change?");
    await user.click(box);
    await user.paste("a".repeat(1001));
    expect(screen.getByText("1001 / 1000")).toBeTruthy();
    expect(screen.getByText("Use at most 1000 characters.")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Refine" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("a widget that is gone reloads the dashboard", async () => {
    const api = fakeApi();
    answerAll(api);
    api.on("POST", edit, { status: 404, body: { error: "widget_not_found" } });
    api.on("GET", "/api/v1/dashboards/d1", { body: { id: "d1", sourceId: "s1", title: "t", version: 6, updatedAt: "x", dashboard: Dp } });
    const { user } = renderCanvas(api);
    await screen.findAllByText("30");
    await openEdit(user, "x");
    await user.click(screen.getByRole("button", { name: "Refine" }));
    expect(await screen.findByText("That widget no longer exists.")).toBeTruthy();
    expect(await screen.findByRole("region", { name: "Total leads" })).toBeTruthy();
  });
});

describe("the Refine section", () => {
  const open = async () => {
    const api = fakeApi();
    answerAll(api);
    const r = renderCanvas(api);
    await screen.findAllByText("30");
    await r.user.click(screen.getByRole("button", { name: "Edit Leads with AI" }));
    return r;
  };
  it("has an accessible name and a placeholder instead of a visible label, and no standing counter or help", async () => {
    await open();
    const box = screen.getByLabelText("What should change?") as HTMLTextAreaElement;
    expect(box.placeholder).toBe("Describe a change to this widget");
    expect(screen.queryByText("What should change?")).toBeNull();
    expect(screen.queryByText(/ \/ 1000$/)).toBeNull();
  });
  it("the counter shows only near the limit", async () => {
    const { user } = await open();
    const box = screen.getByLabelText("What should change?");
    await user.click(box);
    await user.paste("a".repeat(899));
    expect(screen.queryByText("899 / 1000")).toBeNull();
    await user.paste("b");
    expect(screen.getByText("900 / 1000")).toBeTruthy();
  });
  it("Refine is a secondary button; there is no Cancel while idle", async () => {
    await open();
    const refine = screen.getByRole("button", { name: "Refine" });
    expect(refine.className).toContain("pl-button--secondary");
    expect(refine.className).not.toContain("pl-button--primary");
    expect(screen.queryByRole("button", { name: "Cancel" })).toBeNull();
  });
});
