import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { fakeApi, never, renderApp, SRC } from "./helpers.js";

const SALES = { id: "s2", key: "sales", name: "Sales", type: "csv", createdAt: "x", dataset: { table: "sales", rowCount: 2, columns: [] } };
const S = "/api/v1/sources";

function setup(sources: unknown[] = []) {
  const api = fakeApi();
  api.on("GET", S, { body: { sources } });
  return api;
}

describe("sources list", () => {
  it("first run", async () => {
    renderApp(setup(), { hash: "#/sources" });
    expect(screen.getByRole("status").textContent).toBe("Loading sources...");
    expect(await screen.findByText("No data source yet. Connect a PostgreSQL database or upload a CSV file to start.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Connect PostgreSQL" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Upload CSV" })).toBeTruthy();
  });

  it("list", async () => {
    renderApp(setup([SRC, SALES]), { hash: "#/sources" });
    expect(await screen.findByText("CRM")).toBeTruthy();
    expect(screen.getByText("PostgreSQL", { selector: ".badge" })).toBeTruthy();
    expect(screen.getByText("CSV")).toBeTruthy();
    expect(screen.getByRole("link", { name: "View data of CRM" }).getAttribute("href")).toBe("#/sources/s1");
    expect(screen.getByRole("link", { name: "View data of Sales" }).getAttribute("href")).toBe("#/sources/s2");
  });

  it("load fails and retries", async () => {
    const api = fakeApi();
    api.on("GET", S, { status: 500 });
    const { user } = renderApp(api, { hash: "#/sources" });
    expect((await screen.findByRole("alert")).textContent).toBe("The sources could not be loaded.");
    await user.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(api.callsTo("GET", S)).toHaveLength(2));
  });
});

async function openConnect(api: ReturnType<typeof fakeApi>) {
  const r = renderApp(api, { hash: "#/sources" });
  await r.user.click(await screen.findByRole("button", { name: "Connect PostgreSQL" }));
  return { ...r, dialog: screen.getByRole("dialog", { name: "Connect PostgreSQL" }) };
}

async function fill(user: ReturnType<typeof renderApp>["user"], o: { key?: string; name?: string; url?: string; schema?: string }) {
  if (o.key !== undefined) await user.type(screen.getByLabelText("Key"), o.key);
  if (o.name !== undefined) await user.type(screen.getByLabelText("Name"), o.name);
  if (o.url !== undefined) await user.type(screen.getByLabelText("Connection URL"), o.url);
  if (o.schema !== undefined) await user.type(screen.getByLabelText("Schema"), o.schema);
}

describe("connect PostgreSQL", () => {
  it("connects", async () => {
    const api = setup();
    api.on("POST", S, { status: 201, body: SRC });
    const { user } = await openConnect(api);
    expect((screen.getByLabelText("Connection URL") as HTMLInputElement).type).toBe("password");
    expect(screen.getByText(/CREATE ROLE paneloom_reader/)).toBeTruthy();
    await fill(user, { key: "crm", name: "CRM", url: "postgres://r:pw@h/db", schema: "crm" });
    await user.click(screen.getByRole("button", { name: "Connect" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(api.callsTo("POST", S)[0]?.body).toEqual({ key: "crm", name: "CRM", type: "postgres", url: "postgres://r:pw@h/db", schema: "crm" });
    const item = screen.getByText("CRM").closest("li");
    expect(item).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(item));
  });

  it("sends no schema when empty", async () => {
    const api = setup();
    api.on("POST", S, { status: 201, body: SRC });
    const { user } = await openConnect(api);
    await fill(user, { key: "crm", name: "CRM", url: "postgres://h/db" });
    await user.click(screen.getByRole("button", { name: "Connect" }));
    await waitFor(() => expect(api.callsTo("POST", S)).toHaveLength(1));
    expect(api.callsTo("POST", S)[0]?.body).not.toHaveProperty("schema");
  });

  it("validates the key", async () => {
    const { user } = await openConnect(setup());
    await fill(user, { key: "CRM", name: "n", url: "u" });
    expect(screen.getByText("Use lowercase letters, digits and underscore, starting with a letter.")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Connect" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("failures keep values but clear the URL", async () => {
    const api = setup();
    let n = 0;
    api.on("POST", S, () => (n++ === 0 ? { status: 409, body: { error: "source_key_taken" } } : { status: 422, body: { error: "source_unreachable" } }));
    const { user } = await openConnect(api);
    await fill(user, { key: "crm", name: "CRM", url: "postgres://h/db" });
    await user.click(screen.getByRole("button", { name: "Connect" }));
    expect((await screen.findByRole("alert")).textContent).toBe("That key is already used.");
    expect((screen.getByLabelText("Key") as HTMLInputElement).value).toBe("crm");
    expect((screen.getByLabelText("Name") as HTMLInputElement).value).toBe("CRM");
    expect((screen.getByLabelText("Connection URL") as HTMLInputElement).value).toBe("");
    await fill(user, { url: "postgres://h/db" });
    await user.click(screen.getByRole("button", { name: "Connect" }));
    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toBe("Could not connect with these details. Check the URL, the role and the schema."),
    );
  });

  it("400 and other failures", async () => {
    const api = setup();
    let n = 0;
    api.on("POST", S, () => (n++ === 0 ? { status: 400, body: { error: "invalid_request" } } : { status: 500 }));
    const { user } = await openConnect(api);
    await fill(user, { key: "crm", name: "CRM", url: "u" });
    await user.click(screen.getByRole("button", { name: "Connect" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Some details are not valid.");
    await fill(user, { url: "u" });
    await user.click(screen.getByRole("button", { name: "Connect" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("Something went wrong. Try again."));
  });

  it("secret stays out of the DOM", async () => {
    const api = setup();
    api.on("POST", S, { status: 201, body: SRC });
    const { user } = await openConnect(api);
    await fill(user, { key: "crm", name: "CRM", url: "postgres://r:pw-canary@h/db" });
    await user.click(screen.getByRole("button", { name: "Connect" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(document.body.innerHTML).not.toContain("pw-canary");
  });
});

const csv = () => new File(["a,b,c\n1,2,3\n"], "sales.csv", { type: "text/csv" });

async function openUpload(api: ReturnType<typeof fakeApi>) {
  const r = renderApp(api, { hash: "#/sources" });
  await r.user.click(await screen.findByRole("button", { name: "Upload CSV" }));
  expect(screen.getByRole("dialog", { name: "Upload CSV" })).toBeTruthy();
  const input = screen.getByLabelText("CSV file") as HTMLInputElement;
  expect(input.accept).toBe(".csv,text/csv");
  await r.user.upload(input, csv());
  return r;
}

describe("upload a CSV", () => {
  it("uploads", async () => {
    const api = setup();
    api.on("POST", `${S}/csv`, { status: 201, body: { ...SALES, dataset: { table: "sales", rowCount: 2, columns: [1, 2, 3] } } });
    const { user } = await openUpload(api);
    expect(screen.getByText("The file is stored in this server's sandbox database. Formulas are not run.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Upload" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    const c = api.callsTo("POST", `${S}/csv`)[0];
    expect(c?.query.get("key")).toBe("sales");
    expect(c?.query.get("name")).toBe("sales");
    expect(c?.headers["content-type"]).toBe("text/csv");
    expect(c?.headers["x-paneloom-filename"]).toBe("sales.csv");
    expect(screen.getByText("2 rows, 3 columns")).toBeTruthy();
  });

  it("cancels an upload", async () => {
    const api = setup();
    api.on("POST", `${S}/csv`, never);
    const { user } = await openUpload(api);
    await user.click(screen.getByRole("button", { name: "Upload" }));
    expect(screen.getByText(/Uploading\.\.\./)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Cancel upload" }));
    expect(api.callsTo("POST", `${S}/csv`)[0]?.signal?.aborted).toBe(true);
    expect(screen.queryByRole("alert")).toBeNull();
    expect((screen.getByLabelText("Key") as HTMLInputElement).value).toBe("sales");
  });

  it("failures", async () => {
    const api = setup();
    const answers = [
      { status: 413, body: {} },
      { status: 415, body: {} },
      { status: 422, body: { error: "csv_invalid" } },
      { status: 503, body: { error: "csv_disabled" } },
    ];
    let n = 0;
    api.on("POST", `${S}/csv`, () => answers[n++] ?? { status: 500 });
    const { user } = await openUpload(api);
    const want = [
      "That file is too large. The limit is 50 MB.",
      "Only CSV files can be uploaded.",
      "That file could not be read as CSV.",
      "CSV upload is not set up on this server.",
    ];
    for (const w of want) {
      await user.click(screen.getByRole("button", { name: "Upload" }));
      await waitFor(() => expect(screen.getByRole("alert").textContent).toBe(w));
    }
  });
});

describe("delete a source", () => {
  it("deletes", async () => {
    const api = setup([SRC]);
    api.on("DELETE", `${S}/s1`, { status: 204 });
    const { user } = renderApp(api, { hash: "#/sources" });
    await user.click(await screen.findByRole("button", { name: "Delete CRM" }));
    const d = screen.getByRole("alertdialog", { name: "Delete CRM?" });
    expect(within(d).getByText("This removes the connection. Dashboards that use it must be deleted first.")).toBeTruthy();
    expect(document.activeElement).toBe(within(d).getByRole("button", { name: "Cancel" }));
    await user.click(within(d).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(screen.queryByText("CRM")).toBeNull());
    expect(api.callsTo("DELETE", `${S}/s1`)).toHaveLength(1);
    expect(screen.getByText(/No data source yet/)).toBeTruthy();
  });

  it("in use", async () => {
    const api = setup([SRC]);
    api.on("DELETE", `${S}/s1`, { status: 409, body: { error: "source_in_use" } });
    const { user } = renderApp(api, { hash: "#/sources" });
    await user.click(await screen.findByRole("button", { name: "Delete CRM" }));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Delete" }));
    expect((await screen.findByRole("alert")).textContent).toBe("This source has dashboards. Delete them first.");
    expect(screen.getByText("CRM")).toBeTruthy();
  });

  it("escape cancels and returns focus", async () => {
    const api = setup([SRC]);
    const { user } = renderApp(api, { hash: "#/sources" });
    const btn = await screen.findByRole("button", { name: "Delete CRM" });
    await user.click(btn);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(api.callsTo("DELETE", `${S}/s1`)).toHaveLength(0);
    expect(document.activeElement).toBe(btn);
  });

  it("404 removes silently", async () => {
    const api = setup([SRC]);
    api.on("DELETE", `${S}/s1`, { status: 404, body: { error: "source_not_found" } });
    const { user } = renderApp(api, { hash: "#/sources" });
    await user.click(await screen.findByRole("button", { name: "Delete CRM" }));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(screen.queryByText("CRM")).toBeNull());
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

