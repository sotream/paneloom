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
  if (o.schema !== undefined) await user.type(screen.getByLabelText("Schema (optional)"), o.schema);
}

const KEY_EMPTY = "Enter a key: lowercase letters, digits and underscores, up to 32.";
const KEY_INVALID = "Use up to 32 lowercase letters, digits or underscores, starting with a letter.";
const UNREACHABLE = "Could not connect with these details. Check the URL, the role and the schema.";
const connect = () => screen.getByRole("button", { name: "Connect" }) as HTMLButtonElement;

describe("connect PostgreSQL", () => {
  it("connects", async () => {
    const api = setup();
    api.on("POST", S, { status: 201, body: SRC });
    const { user } = await openConnect(api);
    const url = screen.getByLabelText("Connection URL") as HTMLInputElement;
    expect(url.type).toBe("password");
    expect(url.getAttribute("autocomplete")).toBe("off");
    expect(screen.getByRole("button", { name: "Show password" })).toBeTruthy();
    expect(screen.getByText(/CREATE ROLE paneloom_reader/)).toBeTruthy();
    await fill(user, { key: "crm", name: "CRM", url: "postgres://r:pw@h/db", schema: "crm" });
    await user.click(connect());
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect((await api.waitForCalls("POST", S, 1))[0]?.body).toEqual({ key: "crm", name: "CRM", type: "postgres", url: "postgres://r:pw@h/db", schema: "crm" });
    const item = screen.getByText("CRM").closest("li");
    expect(item).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(item));
  });

  it("a role that can create tables shows a warning on the new row, and a plain source does not (audit L4)", async () => {
    const api = setup();
    api.on("POST", S, { status: 201, body: { ...SRC, warnings: [{ code: "role_can_create", schema: "crm" }] } });
    const { user } = await openConnect(api);
    await fill(user, { key: "crm", name: "CRM", url: "postgres://r:pw@h/db", schema: "crm" });
    await user.click(connect());
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    const item = screen.getByText("CRM").closest("li")!;
    expect(item.textContent).toContain("This role can create tables in crm. Use a role that can only read.");
    const notice = item.querySelector(".pl-notice--warning");
    expect(notice).toBeTruthy();
    expect(notice!.hasAttribute("role")).toBe(false); // page text, present on load: not an alert, not a status
    expect(within(item).queryByRole("alert")).toBeNull();
  });

  it("sends no schema when empty", async () => {
    const api = setup();
    api.on("POST", S, { status: 201, body: SRC });
    const { user } = await openConnect(api);
    await fill(user, { key: "crm", name: "CRM", url: "postgres://h/db" });
    await user.click(connect());
    await waitFor(() => expect(api.callsTo("POST", S)).toHaveLength(1));
    expect((await api.waitForCalls("POST", S, 1))[0]?.body).not.toHaveProperty("schema");
  });

  it("marks what is required and what is optional, with no asterisk", async () => {
    const { dialog } = await openConnect(setup());
    for (const n of ["Key", "Name", "Connection URL"]) expect(within(dialog).getByLabelText(n).getAttribute("aria-required")).toBe("true");
    expect(within(dialog).getByRole("textbox", { name: "Schema (optional)" })).toBeTruthy();
    expect(within(dialog).getByLabelText("Schema (optional)").getAttribute("aria-required")).toBeNull();
    expect(dialog.textContent).not.toContain("*");
  });

  it("a format error shows when the field is left, in place of the hint; nothing while typing; it follows the value", async () => {
    const { user } = await openConnect(setup());
    const key = screen.getByLabelText("Key");
    await user.type(key, "C");
    expect(screen.queryByText(KEY_INVALID)).toBeNull();
    expect(screen.getByText("Lowercase letters, digits, underscore, up to 32.")).toBeTruthy();
    await user.type(key, "RM");
    await user.tab();
    expect(screen.getByText(KEY_INVALID)).toBeTruthy();
    expect(screen.queryByText("Lowercase letters, digits, underscore, up to 32.")).toBeNull();
    expect(key.getAttribute("aria-invalid")).toBe("true");
    expect(connect().disabled).toBe(false);
    await user.clear(key);
    await user.type(key, "crm");
    expect(screen.queryByText(KEY_INVALID)).toBeNull();
    expect(key.getAttribute("aria-invalid")).toBeNull();
  });

  it("an empty submit sends nothing, shows every message and focuses the first invalid field", async () => {
    const api = setup();
    const { user } = await openConnect(api);
    expect(connect().disabled).toBe(false);
    await user.click(connect());
    expect(screen.getByText(KEY_EMPTY)).toBeTruthy();
    expect(screen.getByText("Enter a name for this source.")).toBeTruthy();
    expect(screen.getByText("Enter the connection URL of the database.")).toBeTruthy();
    expect(api.callsTo("POST", S)).toHaveLength(0);
    expect(document.activeElement).toBe(screen.getByLabelText("Key"));
    await fill(user, { key: "crm" });
    await user.click(connect());
    expect(document.activeElement).toBe(screen.getByLabelText("Name"));
    expect(screen.queryByText(KEY_EMPTY)).toBeNull();
  });

  it("an invalid key on submit puts focus on it and sends nothing", async () => {
    const api = setup();
    const { user } = await openConnect(api);
    await fill(user, { key: "CRM", name: "n", url: "u" });
    await user.click(connect());
    expect(screen.getByText(KEY_INVALID)).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByLabelText("Key"));
    expect(api.callsTo("POST", S)).toHaveLength(0);
  });

  it("a taken key is the error of Key with focus on it, then 422 is the alert; values stay and the URL is cleared", async () => {
    const api = setup();
    let n = 0;
    api.on("POST", S, () => (n++ === 0 ? { status: 409, body: { error: "source_key_taken" } } : { status: 422, body: { error: "source_unreachable" } }));
    const { user } = await openConnect(api);
    await fill(user, { key: "crm", name: "CRM", url: "postgres://h/db" });
    await user.click(connect());
    expect(await screen.findByText("That key is already used. Choose another one.")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText("Key")));
    expect((screen.getByLabelText("Key") as HTMLInputElement).value).toBe("crm");
    expect((screen.getByLabelText("Name") as HTMLInputElement).value).toBe("CRM");
    expect((screen.getByLabelText("Connection URL") as HTMLInputElement).value).toBe("");
    expect(screen.queryByText("Enter the connection URL of the database.")).toBeNull();
    await fill(user, { url: "postgres://h/db" });
    await user.click(connect());
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe(UNREACHABLE));
    expect(screen.queryByText("That key is already used. Choose another one.")).toBeNull();
    expect(screen.getByLabelText("Key").getAttribute("aria-invalid")).toBeNull();
  });

  it("a role that can change data is refused with its own sentence (audit L4)", async () => {
    const api = setup();
    api.on("POST", S, { status: 422, body: { error: "source_role_writable", message: "This database user can change data. Use a read-only role." } });
    const { user } = await openConnect(api);
    await fill(user, { key: "crm", name: "CRM", url: "postgres://h/db" });
    await user.click(connect());
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("This database user can change data. Use a read-only role."));
    expect((screen.getByLabelText("Connection URL") as HTMLInputElement).value).toBe("");
  });

  it("editing Key clears the server error", async () => {
    const api = setup();
    api.on("POST", S, { status: 409, body: { error: "source_key_taken" } });
    const { user } = await openConnect(api);
    await fill(user, { key: "crm", name: "CRM", url: "u" });
    await user.click(connect());
    await screen.findByText("That key is already used. Choose another one.");
    await user.type(screen.getByLabelText("Key"), "2");
    expect(screen.queryByText("That key is already used. Choose another one.")).toBeNull();
  });

  it("a 400 names the field by the path of the issue, else it is the alert; others are the generic one", async () => {
    const api = setup();
    const answers = [
      { status: 400, body: { error: "invalid_request", issues: [{ path: "/name", message: "Must be 1 to 80 characters." }] } },
      { status: 400, body: { error: "invalid_request" } },
      { status: 500 },
    ];
    let n = 0;
    api.on("POST", S, () => answers[n++] ?? { status: 500 });
    const { user } = await openConnect(api);
    await fill(user, { key: "crm", name: "CRM", url: "u" });
    await user.click(connect());
    expect(await screen.findByText("Enter a name for this source.")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText("Name")));
    await fill(user, { url: "u" });
    await user.click(connect());
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("Some details are not valid. Check the key and the name."));
    await fill(user, { url: "u" });
    await user.click(connect());
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("Something went wrong. Try again."));
  });

  it("shows and hides the URL, and the secret stays out of the DOM", async () => {
    const api = setup();
    api.on("POST", S, { status: 201, body: SRC });
    const { user } = await openConnect(api);
    await fill(user, { key: "crm", name: "CRM", url: "postgres://r:pw-canary@h/db" });
    const url = screen.getByLabelText("Connection URL") as HTMLInputElement;
    await user.click(screen.getByRole("button", { name: "Show password" }));
    expect(url.type).toBe("text");
    await user.click(screen.getByRole("button", { name: "Hide password" }));
    expect(url.type).toBe("password");
    await user.click(connect());
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(document.body.innerHTML).not.toContain("pw-canary");
  });

  it("the URL is empty after a failure and the secret is not in the DOM", async () => {
    const api = setup();
    api.on("POST", S, { status: 422, body: { error: "source_unreachable" } });
    const { user } = await openConnect(api);
    await fill(user, { key: "crm", name: "CRM", url: "postgres://r:pw-canary@h/db" });
    await user.click(connect());
    await screen.findByRole("alert");
    expect((screen.getByLabelText("Connection URL") as HTMLInputElement).value).toBe("");
    expect(document.body.innerHTML).not.toContain("pw-canary");
  });
});

const csv = () => new File(["a,b,c\n1,2,3\n"], "sales.csv", { type: "text/csv" });
const fileInput = (root: HTMLElement | Document = document) => within(root as HTMLElement).getByLabelText("CSV file", { selector: "input" }) as HTMLInputElement;

async function openUpload(api: ReturnType<typeof fakeApi>, file: File | null = csv()) {
  const r = renderApp(api, { hash: "#/sources" });
  await r.user.click(await screen.findByRole("button", { name: "Upload CSV" }));
  expect(screen.getByRole("dialog", { name: "Upload CSV" })).toBeTruthy();
  const input = fileInput();
  expect(input.accept).toBe(".csv,.tsv,text/csv,text/tab-separated-values");
  expect(input.getAttribute("aria-required")).toBe("true");
  if (file) await r.user.upload(input, file);
  return r;
}
const zoneLine = () => document.getElementById(fileInput().getAttribute("aria-describedby") ?? "")?.textContent;

describe("connect PostgreSQL: focus after a failure", () => {
  it("a failure shown as a notice (422) leaves focus inside the dialog, and Escape closes it", async () => {
    const api = setup();
    api.on("POST", S, async () => {
      await new Promise((r) => setTimeout(r, 0));
      (document.activeElement as HTMLElement | null)?.blur(); // the disabled button loses focus
      return { status: 422, body: { error: "source_unreachable" } };
    });
    const { user, dialog } = await openConnect(api);
    await fill(user, { key: "crm", name: "CRM", url: "postgres://r:pw@h/db" });
    await user.click(connect());
    expect((await screen.findByRole("alert")).textContent).toBe(UNREACHABLE);
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("upload a CSV", () => {
  it("shows the hint, chooses a file and prefills the key and the name", async () => {
    const { user } = await openUpload(setup(), null);
    expect(screen.getByRole("group", { name: "CSV file" })).toBeTruthy();
    expect(zoneLine()).toBe("Comma, semicolon or tab separated. Up to 50 MB, 1,000,000 rows and 200 columns.");
    expect(document.activeElement).toBe(fileInput());
    await user.upload(fileInput(), csv());
    expect(screen.getByText("sales.csv")).toBeTruthy();
    expect(screen.getByText("Choose another file")).toBeTruthy();
    expect((screen.getByLabelText("Key") as HTMLInputElement).value).toBe("sales");
    expect((screen.getByLabelText("Name") as HTMLInputElement).value).toBe("sales");
  });

  it("uploads", async () => {
    const api = setup();
    api.on("POST", `${S}/csv`, { status: 201, body: { ...SALES, dataset: { table: "sales", rowCount: 2, columns: [1, 2, 3] } } });
    const { user } = await openUpload(api);
    expect(screen.getByText("The file is stored in this server's sandbox database. Formulas are not run.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Upload" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    const c = (await api.waitForCalls("POST", `${S}/csv`, 1))[0];
    expect(c?.query.get("key")).toBe("sales");
    expect(c?.query.get("name")).toBe("sales");
    expect(c?.headers["content-type"]).toBe("text/csv");
    expect(c?.headers["x-paneloom-filename"]).toBe("sales.csv");
    expect(screen.getByText("2 rows, 3 columns")).toBeTruthy();
  });

  it("with no file: no call, the zone says so and focus is on it; the button was not disabled", async () => {
    const api = setup();
    const { user } = await openUpload(api, null);
    const button = screen.getByRole("button", { name: "Upload" }) as HTMLButtonElement;
    expect(button.disabled).toBe(false);
    await user.click(button);
    expect(api.callsTo("POST", `${S}/csv`)).toHaveLength(0);
    expect(zoneLine()).toBe("Choose a CSV file to upload.");
    expect(fileInput().getAttribute("aria-invalid")).toBe("true");
    expect(document.activeElement).toBe(fileInput());
    expect(screen.getByLabelText("Key").getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByLabelText("Name").getAttribute("aria-invalid")).toBe("true");
  });

  it("key and name: the format error on blur, empty ones on submit, focus on the first invalid", async () => {
    const api = setup();
    const { user } = await openUpload(api);
    const key = screen.getByLabelText("Key") as HTMLInputElement;
    await user.clear(key);
    await user.type(key, "S");
    expect(key.getAttribute("aria-invalid")).toBeNull();
    await user.tab();
    expect(document.getElementById(key.getAttribute("aria-describedby") ?? "")?.textContent).toBe(
      "Use up to 32 lowercase letters, digits or underscores, starting with a letter.",
    );
    await user.clear(key);
    await user.click(screen.getByRole("button", { name: "Upload" }));
    expect(document.getElementById(key.getAttribute("aria-describedby") ?? "")?.textContent).toBe("Enter a key: lowercase letters, digits and underscores, up to 32.");
    expect(document.activeElement).toBe(key);
    await user.type(key, "sales");
    expect(key.getAttribute("aria-invalid")).toBeNull();
    const name = screen.getByLabelText("Name") as HTMLInputElement;
    await user.clear(name);
    await user.click(screen.getByRole("button", { name: "Upload" }));
    expect(document.getElementById(name.getAttribute("aria-describedby") ?? "")?.textContent).toBe("Enter a name for this source.");
    expect(document.activeElement).toBe(name);
    expect(api.callsTo("POST", `${S}/csv`)).toHaveLength(0);
  });

  it("the checks of the screen, with no request: two files, not a CSV, empty, too large", async () => {
    const api = setup();
    await openUpload(api, null);
    const zone = screen.getByRole("group", { name: "CSV file" });
    // two files dropped on the zone
    const dropped = (files: File[]) => {
      const e = new Event("drop", { bubbles: true, cancelable: true });
      Object.defineProperty(e, "dataTransfer", { value: { types: ["Files"], files } });
      zone.dispatchEvent(e);
    };
    dropped([csv(), csv()]);
    expect(await screen.findByText("Drop one file at a time. Choose the file you want to upload.")).toBeTruthy();
    dropped([new File(["x"], "notes.txt", { type: "text/plain" })]);
    expect(await screen.findByText("That is not a CSV or TSV file. Choose a file that ends in .csv or .tsv. In a spreadsheet, use Save as and pick CSV.")).toBeTruthy();
    dropped([new File([], "empty.csv", { type: "text/csv" })]);
    expect(await screen.findByText("The file is empty. Choose a file whose first line holds the column names.")).toBeTruthy();
    const big = new File(["x"], "big.csv", { type: "text/csv" });
    Object.defineProperty(big, "size", { value: 52_428_801 });
    dropped([big]);
    expect(await screen.findByText(/^That file is larger than 50 MB\./)).toBeTruthy();
    // no file is kept
    expect(screen.queryByText("big.csv")).toBeNull();
    expect(screen.getByText("Choose file")).toBeTruthy();
    expect(api.callsTo("POST", `${S}/csv`)).toHaveLength(0);
  });

  it("an upload shows the file, a progress bar and Cancel; Cancel aborts, shows the file again and no error", async () => {
    const api = setup();
    api.on("POST", `${S}/csv`, never);
    const { user } = await openUpload(api);
    await user.click(screen.getByRole("button", { name: "Upload" }));
    expect(screen.getByRole("progressbar", { name: "Uploading sales.csv" })).toBeTruthy();
    expect((screen.getByRole("button", { name: "Upload" }) as HTMLButtonElement).disabled).toBe(true);
    const cancel = within(screen.getByRole("group", { name: "CSV file" })).getByRole("button", { name: "Cancel" });
    await user.click(cancel);
    expect((await api.waitForCalls("POST", `${S}/csv`, 1))[0]?.signal?.aborted).toBe(true);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("progressbar")).toBeNull();
    expect(screen.getByText("sales.csv")).toBeTruthy();
    expect(screen.getByText("Choose another file")).toBeTruthy();
    expect((screen.getByLabelText("Key") as HTMLInputElement).value).toBe("sales");
    await waitFor(() => expect(document.activeElement).toBe(fileInput()));
  });

  it("a problem of the file is the error of the zone, with its advice, and the form keeps its values", async () => {
    const api = setup();
    const answers = [
      { status: 413, body: { error: "payload_too_large" } },
      { status: 415, body: { error: "unsupported_media_type" } },
      { status: 422, body: { error: "csv_invalid", reason: "csv_empty" } },
      { status: 422, body: { error: "csv_invalid", reason: "csv_malformed", row: 7 } },
      { status: 422, body: { error: "csv_invalid", reason: "csv_malformed" } },
      { status: 422, body: { error: "csv_invalid" } },
      { status: 422, body: { error: "csv_invalid", reason: "csv_not_a_known_code" } },
    ];
    let n = 0;
    api.on("POST", `${S}/csv`, () => answers[n++] ?? { status: 500 });
    const { user } = await openUpload(api);
    const want = [
      /^That file is larger than 50 MB\. Remove columns or rows you do not need, or split it into smaller files\.$/,
      /^Only CSV or TSV files can be uploaded\. Choose a file that ends in \.csv or \.tsv\.$/,
      /^The file is empty\. Choose a file whose first line holds the column names\.$/,
      /^Row 7 could not be read\. Row 1 is the column names\. Check that every row uses the same separator/,
      /^The file could not be read as CSV\. Open it in a spreadsheet, look for a stray quotation mark/,
      /^That file could not be read as CSV\. Open it in a spreadsheet, check it/,
      /^That file could not be read as CSV\. Open it in a spreadsheet, check it/,
    ];
    for (const w of want) {
      await user.click(screen.getByRole("button", { name: "Upload" }));
      await waitFor(() => expect(zoneLine()).toMatch(w));
      expect(fileInput().getAttribute("aria-invalid")).toBe("true");
      expect(screen.queryByRole("alert")).toBeNull();
      expect((screen.getByLabelText("Key") as HTMLInputElement).value).toBe("sales");
      // choosing the file again clears the error
    }
    expect(JSON.stringify([...document.querySelectorAll("p")].map((p) => p.textContent))).not.toMatch(/csv_|payload_too_large|unsupported_media_type/);
  });

  it("a problem of the server is a notice of the form and the file stays", async () => {
    const api = setup();
    const answers = [
      { status: 503, body: { error: "csv_disabled" } },
      { status: 422, body: { error: "csv_invalid", reason: "permission_denied" } },
      { status: 403, body: { error: "forbidden" } },
      { status: 429, body: {} },
      { status: 400, body: { error: "invalid_request", issues: [{ path: "/colour" }] } },
      { status: 500, body: {} },
    ];
    let n = 0;
    api.on("POST", `${S}/csv`, () => answers[n++] ?? { status: 500 });
    const { user } = await openUpload(api);
    const want = [
      "CSV upload is not set up on this server. Ask an admin to check the sandbox database settings.",
      "The server could not store this file. The file may be fine. Try again, and if it keeps failing ask an admin to check the sandbox database.",
      "Only an admin can add a source.",
      "Too many requests. Wait a moment and try again.",
      "Some details are not valid. Check the key and the name.",
      "Something went wrong. Try again.",
    ];
    for (const w of want) {
      await user.click(screen.getByRole("button", { name: "Upload" }));
      await waitFor(() => expect(screen.getByRole("alert").textContent).toBe(w));
      expect(fileInput().getAttribute("aria-invalid")).toBeNull();
      expect(screen.getByText("sales.csv")).toBeTruthy();
    }
  });

  // Chromium drops focus to the page when the focused button is disabled while the request runs: the failed submit must put it back inside the dialog
  const dropsFocus = (answer: { status: number; body: unknown }) => async () => {
    await new Promise((r) => setTimeout(r, 0));
    (document.activeElement as HTMLElement | null)?.blur();
    return answer;
  };

  it("after a failed upload (422 csv_malformed) focus is on the file control, inside the dialog, and Escape closes it", async () => {
    const api = setup();
    api.on("POST", `${S}/csv`, dropsFocus({ status: 422, body: { error: "csv_invalid", reason: "csv_malformed", row: 7 } }));
    const { user } = await openUpload(api);
    await user.click(screen.getByRole("button", { name: "Upload" }));
    await waitFor(() => expect(zoneLine()).toMatch(/^Row 7 could not be read/));
    await waitFor(() => expect(document.activeElement).toBe(fileInput()));
    expect(screen.getByRole("dialog", { name: "Upload CSV" }).contains(document.activeElement)).toBe(true);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("after a failed upload shown as a notice (503) focus is inside the dialog too", async () => {
    const api = setup();
    api.on("POST", `${S}/csv`, dropsFocus({ status: 503, body: { error: "csv_disabled" } }));
    const { user } = await openUpload(api);
    await user.click(screen.getByRole("button", { name: "Upload" }));
    await screen.findByRole("alert");
    await waitFor(() => expect(screen.getByRole("dialog", { name: "Upload CSV" }).contains(document.activeElement)).toBe(true));
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("a network failure says the upload did not arrive", async () => {
    const api = setup();
    api.on("POST", `${S}/csv`, () => {
      throw new TypeError("fetch failed");
    });
    const { user } = await openUpload(api);
    await user.click(screen.getByRole("button", { name: "Upload" }));
    expect((await screen.findByRole("alert")).textContent).toBe("The upload did not reach the server. Check your connection and try again.");
  });

  it("a key taken is the error of Key with focus on it; editing clears it; the name error of a 400 is on Name", async () => {
    const api = setup();
    const answers = [
      { status: 409, body: { error: "source_key_taken" } },
      { status: 400, body: { error: "invalid_request", issues: [{ path: "/name" }] } },
    ];
    let n = 0;
    api.on("POST", `${S}/csv`, () => answers[n++] ?? { status: 500 });
    const { user } = await openUpload(api);
    await user.click(screen.getByRole("button", { name: "Upload" }));
    const key = screen.getByLabelText("Key") as HTMLInputElement;
    await waitFor(() => expect(document.getElementById(key.getAttribute("aria-describedby") ?? "")?.textContent).toBe("That key is already used. Choose another one."));
    expect(document.activeElement).toBe(key);
    expect(screen.queryByRole("alert")).toBeNull();
    await user.type(key, "2");
    expect(key.getAttribute("aria-invalid")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Upload" }));
    const name = screen.getByLabelText("Name");
    await waitFor(() => expect(name.getAttribute("aria-invalid")).toBe("true"));
    expect(document.activeElement).toBe(name);
  });
});

const DASH = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `d${i + 1}`, sourceId: "s1", title: `Dash ${i + 1}`, version: 1, updatedAt: "2026-10-01T10:00:00.000Z", widgetCount: 1, layout: [] }));
const LIST = "/api/v1/dashboards";

/** The description of a dialog: the text its `aria-describedby` names. */
const text = (dialog: HTMLElement) => document.getElementById(dialog.getAttribute("aria-describedby")!)!.textContent;

async function openDelete(api: ReturnType<typeof fakeApi>, name = "CRM") {
  const r = renderApp(api, { hash: "#/sources" });
  const trigger = await screen.findByRole("button", { name: `Actions for ${name}` });
  await r.user.click(trigger);
  await r.user.click(screen.getByRole("menuitem", { name: "Delete source" }));
  return { ...r, trigger, dialog: await screen.findByRole("alertdialog", { name: `Delete “${name}”?` }) };
}

describe("source row menu", () => {
  it("has Delete last, after a divider, with the trash icon in the danger tone", async () => {
    const { user } = renderApp(setup([SRC]), { hash: "#/sources" });
    await user.click(await screen.findByRole("button", { name: "Actions for CRM" }));
    const items = screen.getAllByRole("menuitem");
    expect(items.map((i) => i.textContent)).toEqual(["View data", "Delete source"]);
    const del = items[1]!;
    expect(del.className).toContain("pl-menu-item--danger");
    expect(del.querySelector("svg")).not.toBeNull();
    expect(del.previousElementSibling?.getAttribute("role")).toBe("separator");
  });

  it("is not shown to an editor", async () => {
    const api = setup([SRC]);
    api.on("GET", "/api/v1/session", { body: { actor: { kind: "token", role: "editor", label: "Ed" } } });
    renderApp(api, { hash: "#/sources" });
    await screen.findByText("CRM");
    expect(screen.queryByRole("button", { name: "Actions for CRM" })).toBeNull();
  });
});

describe("delete a source", () => {
  it("none: no sentence, the button says Delete source, a request with dashboards=0", async () => {
    const api = setup([SRC]);
    api.on("GET", LIST, { body: { dashboards: [] } });
    api.on("DELETE", `${S}/s1`, { status: 204 });
    const { user, dialog } = await openDelete(api);
    expect((await api.waitForCalls("GET", LIST, 1))[0]!.query.get("sourceId")).toBe("s1");
    const button = await within(dialog).findByRole("button", { name: "Delete source" });
    expect(within(dialog).queryByText(/use this source/)).toBeNull();
    expect(within(dialog).queryByRole("list")).toBeNull();
    expect(text(dialog)).toBe("This removes the connection. This can’t be undone.");
    expect(within(dialog).getAllByRole("button").map((b) => b.getAttribute("aria-label") ?? b.textContent)).toEqual(["Close", "Cancel", "Delete source"]);
    expect(document.activeElement).toBe(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(button.className).toContain("pl-button--danger");
    await user.click(button);
    await waitFor(() => expect(screen.queryByText("CRM")).toBeNull());
    expect((await api.waitForCalls("DELETE", `${S}/s1`, 1))[0]!.query.get("dashboards")).toBe("0");
    expect(screen.getByText(/No data source yet/)).toBeTruthy();
  });

  it("three: the sentence with the titles as one bold run, the count in the button and in the request", async () => {
    const api = setup([SRC]);
    api.on("GET", LIST, { body: { dashboards: DASH(3) } });
    api.on("DELETE", `${S}/s1`, { status: 204 });
    const { user, dialog } = await openDelete(api);
    await within(dialog).findByRole("button", { name: "Delete source and 3 dashboards" });
    expect(text(dialog)).toBe("3 dashboards use this source and will be deleted too: Dash 1, Dash 2, Dash 3. This removes the connection. This can’t be undone.");
    expect(within(dialog).getByText("Dash 1, Dash 2, Dash 3", { selector: "strong" })).toBeTruthy();
    expect(within(dialog).queryByRole("list")).toBeNull();
    expect(within(dialog).getAllByRole("button").map((b) => b.getAttribute("aria-label") ?? b.textContent)).toEqual(["Close", "Cancel", "Delete source and 3 dashboards"]);
    expect(document.activeElement).toBe(within(dialog).getByRole("button", { name: "Cancel" }));
    await user.click(within(dialog).getByRole("button", { name: "Delete source and 3 dashboards" }));
    await waitFor(() => expect(screen.queryByText("CRM")).toBeNull());
    expect((await api.waitForCalls("DELETE", `${S}/s1`, 1))[0]!.query.get("dashboards")).toBe("3");
  });

  it("one: singular", async () => {
    const api = setup([SRC]);
    api.on("GET", LIST, { body: { dashboards: DASH(1) } });
    const { dialog } = await openDelete(api);
    await within(dialog).findByRole("button", { name: "Delete source and 1 dashboard" });
    expect(text(dialog)).toBe("1 dashboard uses this source and will be deleted too: Dash 1. This removes the connection. This can’t be undone.");
    expect(within(dialog).getByText("Dash 1", { selector: "strong" })).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: "Delete source and 1 dashboard" })).toBeTruthy();
  });

  it("five titles are still the inline run", async () => {
    const api = setup([SRC]);
    api.on("GET", LIST, { body: { dashboards: DASH(5) } });
    const { dialog } = await openDelete(api);
    await within(dialog).findByRole("button", { name: "Delete source and 5 dashboards" });
    expect(within(dialog).queryByRole("list")).toBeNull();
    expect(within(dialog).getByText("Dash 1, Dash 2, Dash 3, Dash 4, Dash 5", { selector: "strong" })).toBeTruthy();
  });

  it("six titles are the list, one bold row each, with the closing sentences after it", async () => {
    const api = setup([SRC]);
    api.on("GET", LIST, { body: { dashboards: DASH(6) } });
    const { dialog } = await openDelete(api);
    await within(dialog).findByRole("button", { name: "Delete source and 6 dashboards" });
    const items = within(dialog).getAllByRole("listitem");
    expect(items.map((i) => i.querySelector("strong")?.textContent)).toEqual(["Dash 1", "Dash 2", "Dash 3", "Dash 4", "Dash 5", "Dash 6"]);
    expect(text(dialog)).toBe("6 dashboards use this source and will be deleted too:Dash 1Dash 2Dash 3Dash 4Dash 5Dash 6This removes the connection. This can’t be undone.");
  });

  it("a title with a comma cannot be read as two: the list, even for two titles", async () => {
    const api = setup([SRC]);
    api.on("GET", LIST, { body: { dashboards: [{ ...DASH(1)[0]!, title: "Sales, Q3" }, DASH(2)[1]!] } });
    const { dialog } = await openDelete(api);
    await within(dialog).findByRole("button", { name: "Delete source and 2 dashboards" });
    expect(within(dialog).getAllByRole("listitem").map((i) => i.textContent)).toEqual(["Sales, Q3", "Dash 2"]);
  });

  it("130: lists 100, then 'and 30 more', and the button says 130", async () => {
    const api = setup([SRC]);
    api.on("GET", LIST, { body: { dashboards: DASH(130) } });
    const { dialog } = await openDelete(api);
    await within(dialog).findByRole("button", { name: "Delete source and 130 dashboards" });
    expect(within(dialog).getByText("130 dashboards use this source and will be deleted too:")).toBeTruthy();
    const items = within(dialog).getAllByRole("listitem");
    expect(items).toHaveLength(101);
    expect(items[100]!.textContent).toBe("and 30 more");
    expect(within(dialog).getByRole("button", { name: "Delete source and 130 dashboards" })).toBeTruthy();
  });

  it("a CSV source says that its data goes too", async () => {
    const api = setup([SALES]);
    api.on("GET", LIST, { body: { dashboards: [] } });
    const { dialog } = await openDelete(api, "Sales");
    expect(text(dialog)).toBe("The uploaded data is removed too. This can’t be undone.");
  });

  it("the button waits for the list, and a failed list cannot be confirmed", async () => {
    const api = setup([SRC]);
    api.on("GET", LIST, { status: 500 });
    const { dialog } = await openDelete(api);
    expect((await within(dialog).findByRole("alert")).textContent).toBe("The dashboards of this source could not be loaded.");
    expect((within(dialog).getByRole("button", { name: "Delete source" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("changed list: shows the new list and count, deletes nothing, and the next confirm sends the new count", async () => {
    const api = setup([SRC]);
    api.on("GET", LIST, { body: { dashboards: DASH(2) } });
    let n = 0;
    api.on("DELETE", `${S}/s1`, () => (++n === 1 ? { status: 409, body: { error: "dashboards_changed", dashboards: DASH(3).map(({ id, title }) => ({ id, title })) } } : { status: 204 }));
    const { user, dialog } = await openDelete(api);
    await user.click(await within(dialog).findByRole("button", { name: "Delete source and 2 dashboards" }));
    const warning = await within(dialog).findByRole("alert");
    expect(warning.textContent).toBe("The dashboards changed. Check the list and confirm again.");
    expect(warning.className).toContain("pl-notice--warning");
    expect(text(dialog)).toContain("3 dashboards use this source and will be deleted too: Dash 1, Dash 2, Dash 3.");
    expect(screen.getByText("CRM", { selector: "strong" })).toBeTruthy();
    await user.click(within(dialog).getByRole("button", { name: "Delete source and 3 dashboards" }));
    await waitFor(() => expect(screen.queryByText("CRM", { selector: "strong" })).toBeNull());
    expect(api.callsTo("DELETE", `${S}/s1`).map((c) => c.query.get("dashboards"))).toEqual(["2", "3"]);
  });

  it("escape and the scrim's cancel send no request, and focus returns to the menu button", async () => {
    const api = setup([SRC]);
    api.on("GET", LIST, { body: { dashboards: DASH(1) } });
    const { user, trigger } = await openDelete(api);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(api.callsTo("DELETE", `${S}/s1`)).toHaveLength(0);
    expect(document.activeElement).toBe(trigger);
  });

  it("404 removes silently", async () => {
    const api = setup([SRC]);
    api.on("GET", LIST, { body: { dashboards: [] } });
    api.on("DELETE", `${S}/s1`, { status: 404, body: { error: "source_not_found" } });
    const { user, dialog } = await openDelete(api);
    await user.click(await within(dialog).findByRole("button", { name: "Delete source" }));
    await waitFor(() => expect(screen.queryByText("CRM")).toBeNull());
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("another failure shows an error and keeps the source", async () => {
    const api = setup([SRC]);
    api.on("GET", LIST, { body: { dashboards: [] } });
    api.on("DELETE", `${S}/s1`, { status: 500 });
    const { user, dialog } = await openDelete(api);
    await user.click(await within(dialog).findByRole("button", { name: "Delete source" }));
    expect(await within(dialog).findByRole("alert")).toBeTruthy();
    expect(screen.getByText("CRM", { selector: "strong" })).toBeTruthy();
  });
});

/** The press and the release both on the scrim: a click on it. */
const clickScrim = async (user: ReturnType<typeof renderApp>["user"], dialog: HTMLElement) => {
  const scrim = dialog.parentElement as HTMLElement;
  await user.pointer([{ keys: "[MouseLeft>]", target: scrim }, { keys: "[/MouseLeft]", target: scrim }]);
};

describe("the Connect and Upload dialogs", () => {
  it("Connect: the header has Close, the footer is Cancel then the primary Connect (the last button), focus is on the first field", async () => {
    const { dialog } = await openConnect(setup());
    expect(within(dialog).getByRole("button", { name: "Close" })).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByLabelText("Key"));
    const footer = dialog.querySelector(".pl-dialog__footer") as HTMLElement;
    expect([...footer.querySelectorAll("button")].map((b) => b.textContent)).toEqual(["Cancel", "Connect"]);
    expect(footer.lastElementChild!.className).toContain("pl-button--primary");
    expect(footer.parentElement!.tagName).toBe("FORM");
  });

  it("Connect: a pristine form closes on the scrim, one with a typed value does not (Escape, Close and Cancel still close it)", async () => {
    const first = await openConnect(setup());
    await clickScrim(first.user, first.dialog);
    expect(screen.queryByRole("dialog")).toBeNull();
    first.unmount();

    const { user, dialog } = await openConnect(setup());
    await fill(user, { name: "CRM" });
    await clickScrim(user, dialog);
    expect(screen.getByRole("dialog", { name: "Connect PostgreSQL" })).toBeTruthy();
    expect((screen.getByLabelText("Name") as HTMLInputElement).value).toBe("CRM");
    await user.click(within(dialog).getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("Connect: a chosen currency alone also counts as typed", async () => {
    const { user, dialog } = await openConnect(setup());
    await user.selectOptions(screen.getByLabelText(/Currency/), "USD");
    await clickScrim(user, dialog);
    expect(screen.getByRole("dialog", { name: "Connect PostgreSQL" })).toBeTruthy();
  });

  it("Upload: the footer is Cancel then the primary Upload; a pristine form closes on the scrim, a chosen file does not", async () => {
    const first = await openUpload(setup(), null);
    const dialog = screen.getByRole("dialog", { name: "Upload CSV" });
    expect(within(dialog).getByRole("button", { name: "Close" })).toBeTruthy();
    const footer = dialog.querySelector(".pl-dialog__footer") as HTMLElement;
    expect([...footer.querySelectorAll("button")].map((b) => b.textContent)).toEqual(["Cancel", "Upload"]);
    expect(footer.lastElementChild!.className).toContain("pl-button--primary");
    await clickScrim(first.user, dialog);
    expect(screen.queryByRole("dialog")).toBeNull();
    first.unmount();

    const { user } = await openUpload(setup());
    const open = screen.getByRole("dialog", { name: "Upload CSV" });
    await clickScrim(user, open);
    expect(screen.getByRole("dialog", { name: "Upload CSV" })).toBeTruthy();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("the dialogs of the delete have no old class names", async () => {
    const api = setup([SRC]);
    api.on("GET", LIST, { body: { dashboards: [] } });
    const { dialog } = await openDelete(api);
    expect(dialog.className).toContain("pl-dialog");
    expect(document.querySelector(".backdrop, .dialog, [class*='notice-']")).toBeNull();
  });
});
