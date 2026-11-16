import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { D, fakeApi, never, renderApp, SRC, type Answer } from "./helpers.js";

const REQUEST = "Show leads per month and per stage";
const trace = { model: "m", promptIds: ["generate@1"] };
const ok = (w: { id: string; component: string }, i: number) => ({ index: i, id: w.id, component: w.component, status: "ok" as const });
const OK = {
  status: "ok",
  dashboardId: "d1",
  version: 1,
  dashboard: D,
  widgets: D.widgets.map(ok),
  trace,
};
const rowsFor = (id: string) =>
  id === "leads-total"
    ? [{ lead_count: 30 }]
    : id === "leads-per-month"
      ? [1, 2, 3, 4, 5, 6].map((n) => ({ month: `2026-0${n}-01T00:00:00.000Z`, lead_count: n }))
      : id === "leads-by-stage"
        ? ["new", "won"].map((stage) => ({ stage, lead_count: 2 }))
        : Array.from({ length: 25 }, (_, i) => ({ name: `n${i}`, stage: "new", created: "2026-01-01" }));

function setup(sources = [SRC]) {
  const api = fakeApi();
  api.on("GET", "/api/v1/sources", { body: { sources } });
  for (const w of D.widgets) {
    api.on("POST", `/api/v1/dashboards/d1/widgets/${w.id}/run`, () => {
      const rows = rowsFor(w.id);
      return { body: { columns: [], rows, rowCount: rows.length, truncated: false, durationMs: 1, sql: "SELECT 1", params: [] } };
    });
  }
  return api;
}

async function type(user: ReturnType<typeof renderApp>["user"], text = REQUEST) {
  await user.type(await screen.findByLabelText("Describe your dashboard"), text);
}

describe("build screen", () => {
  it("no source", async () => {
    const api = setup([]);
    renderApp(api, { hash: "#/dashboards/new" });
    expect(await screen.findByText(/Connect a data source first\./)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Go to Sources" }).getAttribute("href")).toBe("#/sources");
    expect(screen.queryByLabelText("Describe your dashboard")).toBeNull();
  });

  it("ready with one source", async () => {
    renderApp(setup(), { hash: "#/dashboards/new" });
    const btn = (await screen.findByRole("button", { name: "Build dashboard" })) as HTMLButtonElement;
    expect(screen.queryByLabelText("Data source")).toBeNull();
    expect(screen.getByText("Your dashboard will appear here.")).toBeTruthy();
    expect(btn.disabled).toBe(true);
    const { user } = { user: (await import("@testing-library/user-event")).userEvent.setup() };
    await user.type(screen.getByLabelText("Describe your dashboard"), "  ");
    expect(btn.disabled).toBe(true);
    await user.type(screen.getByLabelText("Describe your dashboard"), "x");
    expect(btn.disabled).toBe(false);
  });

  it("says under the request field that the request is kept and visible to everyone who can open the dashboard", async () => {
    renderApp(setup(), { hash: "#/dashboards/new" });
    const field = await screen.findByLabelText("Describe your dashboard");
    const sentence = "Your request is kept with the dashboard and is visible to everyone who can open it.";
    expect(screen.getByText(sentence, { exact: false })).toBeTruthy();
    // part of the field's accessible description
    expect(field.getAttribute("aria-describedby")).toBeTruthy();
    expect(field.getAttribute("aria-describedby")!.split(" ").map((id) => document.getElementById(id)?.textContent ?? "").join(" ")).toContain(sentence);
    const { userEvent } = await import("@testing-library/user-event");
    await userEvent.setup().type(field, "Leads per month");
    expect(screen.getByText(sentence, { exact: false })).toBeTruthy();
  });

  it("several sources: the choice is sent", async () => {
    const api = setup([SRC, { ...SRC, id: "s2", key: "sales", name: "Sales" }]);
    api.on("POST", "/api/v1/generate", { body: OK });
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    const select = (await screen.findByLabelText("Data source")) as HTMLSelectElement;
    expect([...select.options].map((o) => o.text)).toEqual(["CRM", "Sales"]);
    expect(select.value).toBe("s1");
    await user.selectOptions(select, "s2");
    await type(user);
    await user.click(screen.getByRole("button", { name: "Build dashboard" }));
    await screen.findByText("Dashboard built.");
    expect(api.callsTo("POST", "/api/v1/generate")[0]?.body).toEqual({ sourceId: "s2", request: REQUEST });
  });
});

describe("generating", () => {
  it("build ok: status, canvas, hash", async () => {
    const api = setup();
    let release: (a: Answer) => void = () => {};
    api.on("POST", "/api/v1/generate", () => new Promise<Answer>((r) => (release = r)));
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    await type(user);
    await user.click(screen.getByRole("button", { name: "Build dashboard" }));
    expect(await screen.findByText("Building your dashboard...")).toBeTruthy();
    release({ body: OK });
    expect(await screen.findByText("Dashboard built.")).toBeTruthy();
    expect(api.callsTo("POST", "/api/v1/generate")[0]?.body).toEqual({ sourceId: "s1", request: REQUEST });
    expect(window.location.hash).toBe("#/dashboards/d1");
    for (const w of D.widgets) expect(await screen.findByRole("region", { name: String((w.props as { title: string }).title) })).toBeTruthy();
  });

  it("Ctrl+Enter submits", async () => {
    const api = setup();
    api.on("POST", "/api/v1/generate", { body: OK });
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    await type(user);
    await user.keyboard("{Control>}{Enter}{/Control}");
    await screen.findByText("Dashboard built.");
  });

  it("cancel aborts, keeps the text, no alert", async () => {
    const api = setup();
    api.on("POST", "/api/v1/generate", never);
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    await type(user);
    await user.click(screen.getByRole("button", { name: "Build dashboard" }));
    await user.click(await screen.findByRole("button", { name: "Cancel" }));
    expect(api.callsTo("POST", "/api/v1/generate")[0]?.signal?.aborted).toBe(true);
    await waitFor(() => expect(screen.queryByText("Building your dashboard...")).toBeNull());
    expect((screen.getByLabelText("Describe your dashboard") as HTMLTextAreaElement).value).toBe(REQUEST);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("partial lists what was left out", async () => {
    const api = setup();
    const widgets = D.widgets.map(ok);
    widgets[1] = { index: 1, id: "leads-per-month", component: "LineChart", status: "error" as never, issues: [1, 2] } as never;
    api.on("POST", "/api/v1/generate", {
      body: { ...OK, status: "partial", dashboard: { ...D, widgets: D.widgets.filter((w) => w.id !== "leads-per-month") }, widgets },
    });
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    await type(user);
    await user.click(screen.getByRole("button", { name: "Build dashboard" }));
    const notice = (await screen.findByText("Some widgets could not be built")).closest("[role=status]") as HTMLElement;
    expect(within(notice).getByText("LineChart was left out")).toBeTruthy();
    expect(within(notice).getByText("2 issues")).toBeTruthy();
    expect(within(notice).getByText("Describe the missing part again, or edit another widget.")).toBeTruthy();
    expect(await screen.findAllByRole("region")).toHaveLength(3);
  });

  it("clarification, then the answer is built into the request", async () => {
    const api = setup();
    let n = 0;
    api.on("POST", "/api/v1/generate", () =>
      ++n === 1 ? { body: { status: "clarification", clarification: { question: "Which period?", options: ["Week", "Month"] }, trace } } : { body: OK },
    );
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    await type(user);
    await user.click(screen.getByRole("button", { name: "Build dashboard" }));
    expect(await screen.findByText("Which period?")).toBeTruthy();
    expect(screen.getByLabelText("Describe your dashboard")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Month" }));
    await screen.findByText("Dashboard built.");
    expect(api.callsTo("POST", "/api/v1/generate")[1]?.body).toEqual({
      sourceId: "s1",
      request: `${REQUEST}\n\nClarification: Which period? - Month`,
      priorClarifications: 1,
    });
  });

  it("a long request is cut so the clarification line stays", async () => {
    const api = setup();
    const long = "a".repeat(1990);
    const q = "Which period?";
    let n = 0;
    api.on("POST", "/api/v1/generate", () =>
      ++n === 1 ? { body: { status: "clarification", clarification: { question: q, options: ["Week", "Month"] }, trace } } : { body: OK },
    );
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    await user.click(await screen.findByLabelText("Describe your dashboard"));
    await user.paste(long);
    await user.click(screen.getByRole("button", { name: "Build dashboard" }));
    await user.click(await screen.findByRole("button", { name: "Month" }));
    await screen.findByText("Dashboard built.");
    const req = (api.callsTo("POST", "/api/v1/generate")[1]?.body as { request: string }).request;
    expect(req.length).toBeLessThanOrEqual(2000);
    expect(req.endsWith(`\n\nClarification: ${q} - Month`)).toBe(true);
  });

  it("no option buttons for a third clarification", async () => {
    const api = setup();
    api.on("POST", "/api/v1/generate", { body: { status: "clarification", clarification: { question: "Which?", options: ["A", "B"] }, trace } });
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    await type(user);
    await user.click(screen.getByRole("button", { name: "Build dashboard" }));
    await user.click(await screen.findByRole("button", { name: "A" }));
    await user.click(await screen.findByRole("button", { name: "A" }));
    await screen.findByText("Which?");
    await waitFor(() => expect(api.callsTo("POST", "/api/v1/generate")).toHaveLength(3));
    expect(screen.queryByRole("button", { name: "A" })).toBeNull();
  });

  it("failed: sentence, Try again repeats the call", async () => {
    const api = setup();
    api.on("POST", "/api/v1/generate", {
      body: { status: "failed", error: { code: "provider_unreachable", message: "SELECT secret FROM x", issues: [{ path: "p", value: "VALUE-CANARY" }] }, trace },
    });
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    await type(user);
    await user.click(screen.getByRole("button", { name: "Build dashboard" }));
    expect((await screen.findByRole("alert")).textContent).toBe("The model could not be reached. Check that the model server is running and its settings are correct.");
    expect(document.body.innerHTML).not.toContain("SELECT secret");
    expect(document.body.innerHTML).not.toContain("VALUE-CANARY");
    await user.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(api.callsTo("POST", "/api/v1/generate")).toHaveLength(2));
  });

  it("other failure codes", async () => {
    const api = setup();
    const codes = ["provider_timeout", "remote_not_allowed", "invalid_dashboard"];
    let n = 0;
    api.on("POST", "/api/v1/generate", () => ({ body: { status: "failed", error: { code: codes[n++] }, trace } }));
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    await type(user);
    await user.click(screen.getByRole("button", { name: "Build dashboard" }));
    expect((await screen.findByRole("alert")).textContent).toBe("The model took too long to answer.");
    await user.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("This server is set to use a remote model, which is not allowed. See Settings."));
    await user.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("The model could not build a valid dashboard. Try rephrasing your request."));
  });

  it("provider_cancelled shows no alert", async () => {
    const api = setup();
    api.on("POST", "/api/v1/generate", { body: { status: "failed", error: { code: "provider_cancelled" }, trace } });
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    await type(user);
    await user.click(screen.getByRole("button", { name: "Build dashboard" }));
    await waitFor(() => expect(api.callsTo("POST", "/api/v1/generate")).toHaveLength(1));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("HTTP errors map to sentences", async () => {
    const api = setup();
    const answers: Answer[] = [
      { status: 404, body: { error: "source_not_found" } },
      { status: 502, body: { error: "source_unreachable" } },
      { status: 500, body: { error: "internal" } },
    ];
    let n = 0;
    api.on("POST", "/api/v1/generate", () => answers[n++] as Answer);
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    await type(user);
    await user.click(screen.getByRole("button", { name: "Build dashboard" }));
    expect((await screen.findByRole("alert")).textContent).toBe("That data source no longer exists.");
    await user.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("The data source could not be reached."));
    await user.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("Something went wrong. Try again."));
  });
});

describe("opening a dashboard", () => {
  it("shows the title and the widgets; no build form", async () => {
    const api = setup();
    api.on("GET", "/api/v1/dashboards/d1", { body: { id: "d1", sourceId: "s1", title: "CRM overview", version: 3, updatedAt: "2026-10-01T10:00:00.000Z", dashboard: D } });
    renderApp(api, { hash: "#/dashboards/d1" });
    expect(await screen.findByRole("heading", { level: 1, name: "CRM overview" })).toBeTruthy();
    for (const w of D.widgets) expect(await screen.findByRole("region", { name: String((w.props as { title: string }).title) })).toBeTruthy();
    // a stored dashboard is not a form: the new dashboard page has the textarea
    expect(screen.queryByLabelText("Describe your dashboard")).toBeNull();
  });

  it("not found", async () => {
    const api = setup();
    api.on("GET", "/api/v1/dashboards/d1", { status: 404, body: { error: "dashboard_not_found" } });
    renderApp(api, { hash: "#/dashboards/d1" });
    expect(await screen.findByRole("heading", { name: "Dashboard not found" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Go to Dashboards" }).getAttribute("href")).toBe("#/dashboards");
  });
});
