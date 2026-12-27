import { resolve } from "node:path";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { SOURCE_TYPES } from "@paneloom/design-system";
import { fakeApi, never, renderApp, SRC } from "./helpers.js";
import { connectReason } from "../src/messages.js";
import { forgetDraftMemory } from "../src/new-dashboard.js";
import { optionTexts, pick } from "./plain-select.js";

// the tab keeps a card's source for the next draft: each test starts without one
afterEach(() => forgetDraftMemory());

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
    expect((await screen.findByRole("status")).textContent).toBe("Loading sources...");
    expect(await screen.findByRole("heading", { level: 2, name: "Add your data" })).toBeTruthy();
    expect(screen.getByText("Connect a database or upload a CSV file. Paneloom only reads it: nothing is changed in your database.")).toBeTruthy();
    // two buttons, not a menu: Connect Postgres (primary, opens the PostgreSQL form) next to Upload CSV
    expect(screen.getByRole("button", { name: "Connect Postgres" }).className).toContain("pl-button--primary");
    expect(screen.getByRole("button", { name: "Upload CSV" }).className).toContain("pl-button--secondary");
    expect(screen.queryByRole("menu")).toBeNull();
    expect(screen.queryByRole("button", { name: "Connect PostgreSQL" })).toBeNull();
    // the page action is not drawn while the page is empty
    expect(screen.queryByRole("button", { name: "Add source" })).toBeNull();
    // the illustration, no tile and no animated P
    expect(document.querySelector(".pl-empty > .pl-illustration svg")).not.toBeNull();
    expect(document.querySelector(".pl-empty__tile")).toBeNull();
    expect(document.querySelector("#paneloom-p")).toBeNull();
  });

  it("first run: Connect Postgres opens the Connect dialog with PostgreSQL, Upload CSV opens the upload", async () => {
    const { user } = renderApp(setup(), { hash: "#/sources" });
    await user.click(await screen.findByRole("button", { name: "Connect Postgres" }));
    expect(await screen.findByRole("dialog", { name: "Connect PostgreSQL" })).toBeTruthy();
    await user.keyboard("{Escape}");
    await user.click(await screen.findByRole("button", { name: "Upload CSV" }));
    expect(await screen.findByRole("dialog", { name: "Upload CSV" })).toBeTruthy();
  });

  it("not an admin: the illustration, the empty page says to ask an admin, no button and no animated P", async () => {
    const api = setup();
    api.on("GET", "/api/v1/session", { body: { actor: { kind: "token", role: "editor", label: "Ed" } } });
    renderApp(api, { hash: "#/sources" });
    expect(await screen.findByRole("heading", { level: 2, name: "No sources yet" })).toBeTruthy();
    expect(screen.getByText("Ask an admin to connect a database or upload a CSV file.")).toBeTruthy();
    expect(document.querySelector(".pl-empty__actions")).toBeNull();
    expect(document.querySelector(".pl-empty > .pl-illustration svg")).not.toBeNull();
    expect(document.querySelector(".pl-empty__tile")).toBeNull();
    expect(document.querySelector("#paneloom-p")).toBeNull();
  });

  it("list", async () => {
    renderApp(setup([SRC, SALES]), { hash: "#/sources" });
    expect(await screen.findByRole("link", { name: "View data of CRM" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "View data of CRM" }).getAttribute("href")).toBe("#/sources/s1");
    expect(screen.getByRole("link", { name: "View data of Sales" }).getAttribute("href")).toBe("#/sources/s2");
    // the type is the tile and the first meta line; there is no "View data" link of its own and no badge
    const [crm, sales] = [...document.querySelectorAll<HTMLElement>(".pl-scard")];
    expect(crm!.querySelector(".pl-scard__meta")!.textContent).toBe("PostgreSQL");
    expect(sales!.querySelector(".pl-scard__meta")!.textContent).toBe("CSV · 2 rows · 0 columns");
    expect(screen.queryByRole("link", { name: "View data" })).toBeNull();
    expect(document.querySelector(".badge")).toBeNull();
    expect(screen.getByRole("list").className).toBe("pl-card-grid");
    expect(screen.getByRole("main").className).toContain("screen--wide");
  });

  it("the two lines of a card: type, size and currency; Uploaded or Connected, and how many dashboards use it", async () => {
    const api = setup([
      { ...SRC, currency: "USD", createdAt: "2026-10-01T10:00:00.000Z", dashboardCount: 1 },
      { ...SALES, currency: "UAH", createdAt: "2026-10-02T10:00:00.000Z", dataset: { table: "sales", rowCount: 3808, columns: new Array(15).fill(0) }, dashboardCount: 201 },
      { ...SRC, id: "s3", key: "erp", name: "ERP", createdAt: "2026-10-02T10:00:00.000Z", dashboardCount: 0 },
    ]);
    renderApp(api, { hash: "#/sources", now: () => Date.parse("2026-10-03T12:00:00.000Z") });
    await screen.findByRole("link", { name: "View data of CRM" });
    const lines = [...document.querySelectorAll(".pl-scard")].map((c) => [...c.querySelectorAll(".pl-scard__meta")].map((p) => p.textContent));
    expect(lines).toEqual([
      ["PostgreSQL · USD", "Connected 2 days ago · Used in 1 dashboard"],
      ["CSV · 3,808 rows · 15 columns · UAH", "Uploaded Yesterday · Used in 201 dashboards"],
      ["PostgreSQL", "Connected Yesterday · Not used yet"],
    ]);
  });

  it("the page counts nothing itself: no request to the dashboards list", async () => {
    const api = setup([{ ...SRC, dashboardCount: 2 }]);
    renderApp(api, { hash: "#/sources" });
    await screen.findByRole("link", { name: "View data of CRM" });
    expect(document.querySelectorAll(".pl-scard__meta")[1]!.textContent).toMatch(/Used in 2 dashboards$/);
    expect(api.callsTo("GET", "/api/v1/dashboards")).toHaveLength(0);
  });

  it("the type map is the design system's: a MySQL source has its tile and label", async () => {
    renderApp(setup([{ ...SRC, type: "mysql", name: "Shop" }]), { hash: "#/sources" });
    await screen.findByRole("link", { name: "View data of Shop" });
    expect(document.querySelector(".pl-scard__meta")!.textContent).toBe("MySQL");
    expect(document.querySelector(".pl-scard__tile svg")?.getAttribute("class")).toContain("lucide-database");
    expect(SOURCE_TYPES["mysql"]?.label).toBe("MySQL");
  });


  it("an admin with a source has Add source: a menu of CSV file, PostgreSQL and MySQL or MariaDB, which open the forms", async () => {
    const { user } = renderApp(setup([SRC]), { hash: "#/sources" });
    const add = await screen.findByRole("button", { name: "Add source" });
    expect(add.className).toContain("pl-button--secondary");
    expect(add.closest(".screen-toolbar")).not.toBeNull();
    await user.click(add);
    expect(document.querySelector(".pl-menu__popover")?.className).toContain("pl-menu__popover--start");
    expect(screen.getAllByRole("menuitem").map((i) => i.textContent)).toEqual(["CSV file", "PostgreSQL", "MySQL or MariaDB"]);
    await user.click(screen.getByRole("menuitem", { name: "CSV file" }));
    expect(await screen.findByRole("dialog", { name: "Upload CSV" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await user.click(screen.getByRole("button", { name: "Add source" }));
    await user.click(screen.getByRole("menuitem", { name: "PostgreSQL" }));
    expect(await screen.findByRole("dialog", { name: "Connect PostgreSQL" })).toBeTruthy();
  });

  it("each menu item has its icon before the label: file-text for CSV, database for both databases", async () => {
    const { user } = renderApp(setup([SRC]), { hash: "#/sources" });
    await user.click(await screen.findByRole("button", { name: "Add source" }));
    const icons = screen.getAllByRole("menuitem").map((i) => i.querySelector(".pl-menu-item__lead svg")?.getAttribute("class") ?? "");
    expect(icons.map((c) => c.match(/lucide-[a-z-]+/)?.[0])).toEqual(["lucide-file-text", "lucide-database", "lucide-database"]);
    // the icon is before the label in the row
    const item = screen.getByRole("menuitem", { name: "MySQL or MariaDB" });
    expect(item.firstElementChild?.classList.contains("pl-menu-item__lead")).toBe(true);
    // the trigger keeps the plus before and the chevron after its label
    const add = screen.getByRole("button", { name: "Add source" });
    expect(add.firstElementChild?.getAttribute("class")).toContain("lucide-plus");
    expect(add.lastElementChild?.getAttribute("class")).toContain("lucide-chevron-down");
  });

  it.each([
    ["MySQL or MariaDB", "Connect MySQL or MariaDB", "MySQL or MariaDB", "3306"],
    ["PostgreSQL", "Connect PostgreSQL", "PostgreSQL", "5432"],
  ])("the menu item %s opens the dialog %s with the Type control on %s and port %s", async (item, title, chosen, port) => {
    const { user } = renderApp(setup([SRC]), { hash: "#/sources" });
    await user.click(await screen.findByRole("button", { name: "Add source" }));
    await user.click(screen.getByRole("menuitem", { name: item }));
    const dialog = await screen.findByRole("dialog", { name: title });
    expect(within(dialog).getByRole("radio", { name: chosen }).getAttribute("aria-checked")).toBe("true");
    expect((within(dialog).getByLabelText("Port") as HTMLInputElement).value).toBe(port);
  });

  it("an editor has no Add source", async () => {
    const api = setup([SRC]);
    api.on("GET", "/api/v1/session", { body: { actor: { kind: "token", role: "editor", label: "Ed" } } });
    renderApp(api, { hash: "#/sources" });
    await screen.findByRole("link", { name: "View data of CRM" });
    expect(screen.queryByRole("button", { name: "Add source" })).toBeNull();
  });

  it("a click on the card outside its controls is the link: the link is stretched over the card, and the menu and Create dashboard are not inside it", async () => {
    renderApp(setup([SRC]), { hash: "#/sources" });
    const link = await screen.findByRole("link", { name: "View data of CRM" });
    expect(link.className).toContain("pl-scard__link");
    for (const name of ["Actions for CRM", "Create dashboard on CRM"]) {
      const c = screen.getByRole(name.startsWith("Actions") ? "button" : "link", { name });
      expect(link.contains(c)).toBe(false);
      expect(link.closest(".pl-scard")!.contains(c)).toBe(true);
    }
  });

  it("each source has Create dashboard for an editor: it opens a draft on that source, stores nothing and remembers nothing", async () => {
    window.localStorage.clear();
    const api = setup([SRC, SALES]);
    api.on("GET", "/api/v1/dashboards", { body: { dashboards: [] } });
    const { user } = renderApp(api, { hash: "#/sources" });
    await screen.findByText("CRM");
    expect(screen.getAllByRole("link", { name: /^Create dashboard on / }).map((a) => a.textContent)).toEqual(["Create dashboard", "Create dashboard"]);
    await user.click(screen.getByRole("link", { name: "Create dashboard on Sales" }));
    expect(window.location.hash).toBe("#/dashboards/new");
    expect(await screen.findByRole("heading", { level: 1, name: "Untitled dashboard" })).toBeTruthy();
    expect((await screen.findByLabelText(/^Data source /)).textContent).toContain("Sales");
    expect(api.callsTo("POST", "/api/v1/dashboards")).toHaveLength(0);
    expect(window.localStorage.getItem("paneloom.chat.source")).toBeNull();
    window.localStorage.clear();
  });

  it("StrictMode: a source card's draft keeps its source through the double effects", async () => {
    window.localStorage.clear();
    const api = setup([SRC, SALES]);
    api.on("GET", "/api/v1/dashboards", { body: { dashboards: [] } });
    const { user } = renderApp(api, { hash: "#/sources", strict: true });
    await screen.findByText("CRM");
    await user.click(screen.getByRole("link", { name: "Create dashboard on Sales" }));
    await waitFor(() => expect(screen.getByLabelText("Data source").textContent).toBe("Sales"));
    window.localStorage.clear();
  });

  it("a viewer has no Create dashboard", async () => {
    const api = setup([SRC]);
    api.on("GET", "/api/v1/session", { body: { actor: { kind: "token", role: "viewer", label: "Vi" } } });
    renderApp(api, { hash: "#/sources" });
    await screen.findByText("CRM");
    expect(screen.queryByRole("link", { name: /^Create dashboard/ })).toBeNull();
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
  await openForm(r.user, "Connect PostgreSQL");
  return { ...r, dialog: screen.getByRole("dialog", { name: "Connect PostgreSQL" }) };
}

const PEM = "-----BEGIN CERTIFICATE-----\nMIIBkTCB+wIJAKHBfpegPjMCMA0GCSqGSIb3DQEBCwUAMBExDzANBgNVBAMMBnRl\n-----END CERTIFICATE-----\n";
type Who = ReturnType<typeof renderApp>["user"];
const input = (label: string) => screen.getByLabelText(label) as HTMLInputElement;
const typeInto = async (user: Who, label: string, value: string) => {
  await user.clear(input(label));
  await user.type(input(label), value);
};
const GOOD = { name: "CRM", host: "db.internal", database: "crm", user: "reader", password: "pw" };
const LABELS = { name: "Name", host: "Host", database: "Database", user: "User", password: "Password", schema: "Schema (optional)" } as const;
async function fill(user: Who, o: Partial<Record<keyof typeof LABELS, string>>) {
  for (const [k, label] of Object.entries(LABELS)) if (o[k as keyof typeof LABELS] !== undefined) await user.type(input(label), o[k as keyof typeof LABELS]!);
}
const advanced = () => document.querySelector("details.advanced") as HTMLDetailsElement;
const openAdvanced = (user: Who) => user.click(screen.getByText("Advanced"));
const connect = () => screen.getByRole("button", { name: "Connect" }) as HTMLButtonElement;
const testButton = () => screen.getByRole("button", { name: "Test connection" }) as HTMLButtonElement;
const T = `${S}/test`;
const REASON: Record<string, string> = connectReason;

describe("connect PostgreSQL", () => {
  it("has the fields of the designer's frame, a closed Advanced, and Test connection on the left of the footer", async () => {
    const { dialog } = await openConnect(setup());
    for (const n of ["Name", "Host", "Port", "Database", "User", "Password"]) expect(within(dialog).getByRole(n === "Password" ? "button" : "textbox", { name: n === "Password" ? "Show password" : n }) ).toBeTruthy();
    for (const n of ["Name", "Host", "Port", "Database", "User", "Password"]) expect(input(n).getAttribute("aria-required")).toBe("true");
    expect(input("Port").value).toBe("5432");
    expect(input("Password").type).toBe("password");
    expect(input("Password").getAttribute("autocomplete")).toBe("off");
    expect(screen.getByText("Use a read-only role. Paneloom only reads data.")).toBeTruthy();
    expect(screen.queryByLabelText("Key")).toBeNull();
    expect(screen.queryByLabelText("Connection URL")).toBeNull();
    expect(dialog.textContent).not.toMatch(/CREATE ROLE|\*/);
    expect(advanced().open).toBe(false);
    for (const n of ["Schema (optional)", "SSL mode", "CA certificate (optional)"]) expect(advanced().contains(screen.getByLabelText(n))).toBe(true);
    expect(advanced().contains(screen.getByLabelText(/Show money values in/))).toBe(true);
    const footer = dialog.querySelector(".pl-dialog__footer") as HTMLElement;
    expect([...footer.querySelectorAll("button")].map((b) => b.textContent)).toEqual(["Test connection", "Cancel", "Connect"]);
    expect(footer.querySelector(".pl-dialog__start")?.textContent).toBe("Test connection");
    // the Type control is the first field: it takes the initial focus, on its selected segment
    expect(document.activeElement).toBe(screen.getByRole("radio", { name: "PostgreSQL" }));
  });

  it("connects with the fields, no key and no url, and focuses the new row", async () => {
    const api = setup();
    api.on("POST", S, { status: 201, body: SRC });
    const { user } = await openConnect(api);
    await fill(user, GOOD);
    await user.click(connect());
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect((await api.waitForCalls("POST", S, 1))[0]?.body).toEqual({ name: "CRM", type: "postgres", host: "db.internal", port: 5432, database: "crm", user: "reader", password: "pw" });
    const item = (await screen.findByRole("link", { name: "View data of CRM" })).closest("li");
    await waitFor(() => expect(document.activeElement).toBe(item));
    // the new card is washed once, not framed (the frame is :focus-visible only, in ui.css)
    expect(item?.querySelector(".pl-scard--new")).not.toBeNull();
    // the person stays on Sources (nothing navigates by itself) and the new card has Create dashboard
    expect(window.location.hash).toBe("#/sources");
    expect(within(item as HTMLElement).getByRole("link", { name: "Create dashboard on CRM" })).toBeTruthy();
    for (const type of ["animationend", "webkitAnimationEnd"]) fireEvent(item as Element, new Event(type, { bubbles: true }));
    expect(item?.querySelector(".pl-scard--new")).toBeNull();
  });

  it("Advanced: schema, SSL mode, the CA certificate and the currency are sent", async () => {
    const api = setup();
    api.on("POST", S, { status: 201, body: SRC });
    const { user } = await openConnect(api);
    await fill(user, GOOD);
    await openAdvanced(user);
    expect(advanced().open).toBe(true);
    await fill(user, { schema: "sales" });
    await pick(user, screen.getByLabelText("SSL mode"), "Verify full");
    await user.click(screen.getByLabelText("CA certificate (optional)"));
    await user.paste(PEM);
    await user.click(screen.getByLabelText(/Show money values in/));
    await user.type(screen.getByRole("combobox", { name: "Search currencies" }), "eur{Enter}");
    await user.click(connect());
    const body = (await api.waitForCalls("POST", S, 1))[0]?.body as Record<string, unknown>;
    expect(body).toMatchObject({ schema: "sales", sslmode: "verify-full", caCertificate: PEM, currency: "EUR" });
    expect(body).not.toHaveProperty("key");
    expect(body).not.toHaveProperty("url");
  });

  it("SSL mode: the four options with their hints, the CA field only for Default and Verify full, kept and not sent while hidden", async () => {
    const api = setup();
    api.on("POST", S, { status: 422, body: { error: "source_unreachable", reason: "other" } });
    const { user } = await openConnect(api);
    const ssl = screen.getByLabelText("SSL mode");
    expect(await optionTexts(user, ssl)).toEqual(["Default", "Verify full", "Encrypt without verifying", "Disable"]);
    const hint = () => document.getElementById(ssl.getAttribute("aria-describedby")!)!.textContent;
    expect(hint()).toBe("Verifies the server for remote hosts. No encryption for localhost.");
    await pick(user, ssl, "Encrypt without verifying");
    expect(hint()).toBe("Encrypts, but does not check who the server is. Does not stop a man-in-the-middle.");
    await pick(user, ssl, "Disable");
    expect(hint()).toBe("Sends the password and the data without encryption. Does not stop a man-in-the-middle.");
    expect(screen.queryByLabelText("CA certificate (optional)")).toBeNull();
    await pick(user, ssl, "Default");
    const ca = screen.getByLabelText("CA certificate (optional)") as HTMLTextAreaElement;
    expect(ca.tagName).toBe("TEXTAREA");
    expect(ca.rows).toBe(6);
    await user.click(ca);
    await user.paste(PEM);
    await fill(user, GOOD);
    await pick(user, ssl, "Disable");
    await user.click(connect());
    await screen.findByRole("alert");
    await pick(user, ssl, "Default");
    expect((screen.getByLabelText("CA certificate (optional)") as HTMLTextAreaElement).value).toBe(PEM);
    await user.type(input("Password"), "pw");
    await user.click(connect());
    const calls = await api.waitForCalls("POST", S, 2);
    expect(calls[0]?.body).toMatchObject({ sslmode: "disable" });
    expect(calls[0]?.body).not.toHaveProperty("caCertificate");
    expect(calls[1]?.body).toMatchObject({ caCertificate: PEM });
    expect(calls[1]?.body).not.toHaveProperty("sslmode");
  });

  it("the key hint follows the name and counts the loaded keys; with no name there is no key", async () => {
    const { user } = await openConnect(setup([{ ...SRC, key: "shop_orders" }]));
    const hint = () => document.getElementById(input("Name").getAttribute("aria-describedby")!)!.textContent;
    expect(hint()).toBe("Shown in Sources and in the chat.");
    await user.type(input("Name"), "Shop orders");
    expect(hint()).toBe("Shown in Sources and in the chat. Key: shop_orders_2");
    await user.clear(input("Name"));
    expect(hint()).toBe("Shown in Sources and in the chat.");
  });

  it("validation: nothing is reported while typing, a format error shows when the field is left, an empty submit sends nothing and focuses the first invalid field", async () => {
    const api = setup();
    const { user } = await openConnect(api);
    await user.type(input("Host"), "postgres://db");
    expect(input("Host").getAttribute("aria-invalid")).toBeNull();
    await user.tab();
    const err = (el: HTMLElement) => document.getElementById(el.getAttribute("aria-describedby")!)!.textContent;
    expect(err(input("Host"))).toBe("Enter only the host name or IP address, without postgres://, a port or a path.");
    expect(connect().disabled).toBe(false);
    await user.click(connect());
    expect(api.callsTo("POST", S)).toHaveLength(0);
    expect(err(input("Name"))).toBe("Enter a name for this source.");
    expect(err(input("Database"))).toBe("Enter the name of the database.");
    expect(err(input("User"))).toBe("Enter the database user.");
    expect(err(input("Password"))).toBe("Enter the password of this user.");
    expect(document.activeElement).toBe(input("Name"));
    await user.clear(input("Host"));
    await user.type(input("Host"), "::1");
    expect(input("Host").getAttribute("aria-invalid")).toBeNull();
    await typeInto(user, "Port", "70000");
    await user.tab();
    expect(err(input("Port"))).toBe("Enter a port number from 1 to 65535.");
  });

  it("a CA certificate that is not a certificate shows its message on blur and blocks Connect", async () => {
    const api = setup();
    const { user } = await openConnect(api);
    await fill(user, GOOD);
    await openAdvanced(user);
    const ca = screen.getByLabelText("CA certificate (optional)");
    await user.type(ca, "hello");
    await user.tab();
    expect(document.getElementById(ca.getAttribute("aria-describedby")!)!.textContent).toBe(
      "Paste the certificate in PEM format, starting with -----BEGIN CERTIFICATE-----. It must be smaller than 512 KB.",
    );
    await user.click(connect());
    expect(api.callsTo("POST", S)).toHaveLength(0);
    expect(document.activeElement).toBe(ca);
  });
});

describe("connect MySQL or MariaDB (mysql-adapter 3.5)", () => {
  const MY = { ...SRC, id: "s9", key: "shop", name: "Shop", type: "mysql", flavor: "mysql" };
  const chooseMysql = (user: Who) => user.click(screen.getByRole("radio", { name: "MySQL or MariaDB" }));

  it("the Type control comes first; choosing MySQL or MariaDB keeps what was typed, sets the title and port 3306, and has no Schema", async () => {
    const { user, dialog } = await openConnect(setup());
    const group = within(dialog).getByRole("radiogroup", { name: "Type" });
    expect(within(group).getAllByRole("radio").map((r) => [r.textContent, r.getAttribute("aria-checked")])).toEqual([["PostgreSQL", "true"], ["MySQL or MariaDB", "false"]]);
    // the control is before Name in document order (reachable by keyboard first)
    expect(group.compareDocumentPosition(input("Name")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await fill(user, { name: "Shop", host: "db" });
    await chooseMysql(user);
    expect(screen.getByRole("dialog", { name: "Connect MySQL or MariaDB" })).toBe(dialog);
    expect(input("Name").value).toBe("Shop");
    expect(input("Host").value).toBe("db");
    expect(input("Port").value).toBe("3306");
    expect(screen.queryByLabelText("Schema (optional)")).toBeNull();
    for (const n of ["SSL mode", "CA certificate (optional)"]) expect(advanced().contains(screen.getByLabelText(n))).toBe(true);
    expect(advanced().contains(screen.getByLabelText(/Show money values in/))).toBe(true);
    expect(screen.getByText("The database Paneloom reads. Its tables are the data source.")).toBeTruthy();
    // back to PostgreSQL: the default port and the Schema field return
    await user.click(screen.getByRole("radio", { name: "PostgreSQL" }));
    expect(screen.getByRole("dialog", { name: "Connect PostgreSQL" })).toBeTruthy();
    expect(input("Port").value).toBe("5432");
    expect(screen.getByLabelText("Schema (optional)")).toBeTruthy();
    expect(screen.queryByText("The database Paneloom reads. Its tables are the data source.")).toBeNull();
  });

  it("a typed port is kept when the type changes; arrow keys choose the type", async () => {
    const { user } = await openConnect(setup());
    await typeInto(user, "Port", "6000");
    screen.getByRole("radio", { name: "PostgreSQL" }).focus();
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("dialog", { name: "Connect MySQL or MariaDB" })).toBeTruthy();
    expect(input("Port").value).toBe("6000");
  });

  it("connects with type mysql, port 3306 and no schema, even when a schema was typed for PostgreSQL", async () => {
    const api = setup();
    api.on("POST", S, { status: 201, body: MY });
    const { user } = await openConnect(api);
    await openAdvanced(user);
    await fill(user, { schema: "sales" });
    await chooseMysql(user);
    await fill(user, { name: "Shop", host: "db.example.com", database: "shop", user: "reader", password: "pw-typed" });
    await user.click(connect());
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect((await api.waitForCalls("POST", S, 1))[0]?.body).toEqual({ name: "Shop", type: "mysql", host: "db.example.com", port: 3306, database: "shop", user: "reader", password: "pw-typed" });
    expect(await screen.findByRole("link", { name: "View data of Shop" })).toBeTruthy();
  });

  it("Test connection sends type mysql and the same fields, and stores nothing", async () => {
    const api = setup();
    api.on("POST", T, { body: { ok: true, tables: 4 } });
    const { user } = await openConnect(api);
    await chooseMysql(user);
    await fill(user, { host: "db", database: "shop", user: "reader", password: "pw" });
    await user.click(testButton());
    expect((await screen.findByRole("status")).textContent).toBe("Connectedreader can read 4 tables. Nothing was changed in the database.");
    expect((await api.waitForCalls("POST", T, 1))[0]?.body).toEqual({ type: "mysql", host: "db", port: 3306, database: "shop", user: "reader", password: "pw" });
    expect(api.callsTo("POST", S)).toHaveLength(0);
  });

  it("a failure: the same sentence, the password emptied, and neither the host nor the password in the DOM", async () => {
    const api = setup();
    api.on("POST", T, { status: 422, body: { error: "source_unreachable", reason: "auth_unsupported", plugin: "client_ed25519" } });
    api.on("POST", S, { status: 422, body: { error: "source_role_writable", message: "x" } });
    const { user } = await openConnect(api);
    await chooseMysql(user);
    await fill(user, { name: "Shop", host: "host-canary.invalid", database: "shop", user: "reader", password: "pw-canary" });
    await user.click(testButton());
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("client_ed25519");
    await waitFor(() => expect(document.activeElement).toBe(input("User")));
    expect(input("Password").value).toBe("");
    await user.type(input("Password"), "pw-canary");
    await user.click(connect());
    expect((await screen.findByRole("alert")).textContent).toBe("Couldn’t connectThis database user can change data. Use a read-only role.");
    expect(input("Password").value).toBe("");
    expect(document.body.innerHTML).not.toContain("pw-canary");
    expect(document.body.innerHTML.replace(/value="host-canary\.invalid"/, "")).not.toContain("host-canary");
    expect(screen.queryByRole("link", { name: "View data of Shop" })).toBeNull();
  });

  it("the list names the engine in the first meta line: PostgreSQL, MySQL, MariaDB and CSV, with no badge; a MariaDB warning names the database", async () => {
    renderApp(setup([SRC, MY, { ...MY, id: "s10", key: "shop_2", name: "Billing", flavor: "mariadb", warnings: [{ code: "role_can_create", schema: "shop" }] }, SALES]), { hash: "#/sources" });
    await screen.findByRole("link", { name: "View data of Billing" });
    const firsts = [...document.querySelectorAll(".pl-scard")].map((c) => c.querySelector(".pl-scard__meta")!.textContent!.split(" · ")[0]);
    expect(firsts).toEqual(["PostgreSQL", "MySQL", "MariaDB", "CSV"]);
    expect(document.querySelector(".badge")).toBeNull();
    expect(screen.getByText("This role can create tables in shop. Use a role that can only read.")).toBeTruthy();
  });
});

describe("the warning of a role that can create tables", () => {
  it("shows on the new row, and a plain source has none (audit L4)", async () => {
    const api = setup();
    api.on("POST", S, { status: 201, body: { ...SRC, warnings: [{ code: "role_can_create", schema: "crm" }] } });
    const { user } = await openConnect(api);
    await fill(user, GOOD);
    await user.click(connect());
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    const item = screen.getByRole("link", { name: "View data of CRM" }).closest("li")!;
    expect(item.textContent).toContain("This role can create tables in crm. Use a role that can only read.");
    const notice = item.querySelector(".pl-notice--warning");
    expect(notice).toBeTruthy();
    expect(notice!.hasAttribute("role")).toBe(false); // page text, present on load: not an alert, not a status
    expect(within(item).queryByRole("alert")).toBeNull();
  });

  it("is shown from the list after a reload, with no connect in this session (source-role-warnings 2.1)", async () => {
    renderApp(setup([{ ...SRC, warnings: [{ code: "role_can_create", schema: "crm" }] }, { ...SRC, id: "s3", key: "erp", name: "ERP" }]), { hash: "#/sources" });
    const first = (await screen.findByRole("link", { name: "View data of CRM" })).closest("li")!;
    const second = screen.getByRole("link", { name: "View data of ERP" }).closest("li")!;
    expect(first.querySelector(".pl-notice--warning")?.textContent).toBe("This role can create tables in crm. Use a role that can only read.");
    expect(second.querySelector(".pl-notice")).toBeNull();
  });
});

describe("the query cost guard note (designer review 4: only in Connect)", () => {
  const NOTE = "The query cost guard is not available for this source.";
  it("is not on the Sources card, whatever the source's capabilities", async () => {
    renderApp(setup([{ ...SRC, capabilities: { estimate: false } }]), { hash: "#/sources" });
    const item = (await screen.findByRole("link", { name: "View data of CRM" })).closest("li")!;
    expect(item.textContent).not.toContain(NOTE);
    expect(item.querySelector(".pl-notice")).toBeNull();
  });
  it("is its own line of the Test connection success Notice when the answer says estimate false, and only then", async () => {
    const api = setup();
    api.on("POST", T, { body: { ok: true, tables: 3, capabilities: { estimate: false } } });
    const { user } = await openConnect(api);
    await fill(user, { host: "db", database: "crm", user: "u", password: "pw" });
    await user.click(testButton());
    const note = await screen.findByRole("status");
    expect([...note.querySelectorAll("p:not(.pl-notice__title)")].map((p) => p.textContent)).toEqual(["u can read 3 tables. Nothing was changed in the database.", NOTE]);
  });
  it("is absent from the success Notice without capabilities", async () => {
    const api = setup();
    api.on("POST", T, { body: { ok: true, tables: 3 } });
    const { user } = await openConnect(api);
    await fill(user, { host: "db", database: "crm", user: "u", password: "pw" });
    await user.click(testButton());
    expect((await screen.findByRole("status")).textContent).not.toContain(NOTE);
  });
});

describe("Test connection", () => {
  it("success: a status Notice, the body has no name and no currency, the password stays, the list is unchanged and focus stays on the button", async () => {
    const api = setup();
    api.on("POST", T, { body: { ok: true, tables: 12 } });
    const { user } = await openConnect(api);
    await fill(user, { host: "db", database: "crm", user: "paneloom_reader", password: "pw" });
    await pick(user, screen.getByLabelText("SSL mode"), "Disable");
    await user.click(testButton());
    const note = await screen.findByRole("status");
    expect(note.textContent).toBe("Connectedpaneloom_reader can read 12 tables. Nothing was changed in the database.");
    expect((await api.waitForCalls("POST", T, 1))[0]?.body).toEqual({ type: "postgres", host: "db", port: 5432, database: "crm", user: "paneloom_reader", password: "pw", sslmode: "disable" });
    expect(api.callsTo("POST", S)).toHaveLength(0);
    expect(input("Password").value).toBe("pw");
    expect(screen.getByRole("dialog", { name: "Connect PostgreSQL" })).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(testButton()));
    expect(note.compareDocumentPosition(document.querySelector(".pl-dialog__footer")!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("one table, a truncated count and no tables", async () => {
    const api = setup();
    const answers = [{ ok: true, tables: 1 }, { ok: true, tables: 200, truncated: true }, { ok: true, tables: 0 }];
    let n = 0;
    api.on("POST", T, () => ({ body: answers[n++] }));
    const { user } = await openConnect(api);
    await fill(user, { host: "db", database: "crm", user: "u", password: "pw" });
    await user.click(testButton());
    await screen.findByText("u can read 1 table. Nothing was changed in the database.");
    await user.click(testButton());
    await screen.findByText("u can read at least 200 tables. Nothing was changed in the database.");
    await user.click(testButton());
    const note = await screen.findByRole("alert");
    expect(note.textContent).toBe("Connected, but nothing to readu can connect, but the schema has no tables or views it can read. Check the user's rights.");
    expect(note.className).toContain("pl-notice--warning");
  });

  it("shows 'Testing...' with both buttons disabled while it runs", async () => {
    const api = setup();
    api.on("POST", T, never);
    const { user } = await openConnect(api);
    await fill(user, { host: "db", database: "crm", user: "u", password: "pw" });
    await user.click(testButton());
    const busy = await screen.findByRole("button", { name: "Testing..." });
    expect((busy as HTMLButtonElement).disabled).toBe(true);
    expect(busy.firstElementChild?.tagName.toLowerCase()).toBe("svg");
    expect(connect().disabled).toBe(true);
  });

  it("an empty form sends nothing and focuses Host; Name is not needed; the button was not disabled", async () => {
    const api = setup();
    const { user } = await openConnect(api);
    await user.type(input("Name"), "CRM");
    expect(testButton().disabled).toBe(false);
    await user.click(testButton());
    expect(api.callsTo("POST", T)).toHaveLength(0);
    expect(input("Host").getAttribute("aria-invalid")).toBe("true");
    expect(input("Database").getAttribute("aria-invalid")).toBe("true");
    expect(input("User").getAttribute("aria-invalid")).toBe("true");
    expect(input("Password").getAttribute("aria-invalid")).toBe("true");
    expect(document.activeElement).toBe(input("Host"));
  });

  it("Escape during a test aborts the request and closes the form", async () => {
    const api = setup();
    api.on("POST", T, never);
    const { user } = await openConnect(api);
    await fill(user, { host: "db", database: "crm", user: "u", password: "pw" });
    await user.click(testButton());
    const [call] = await api.waitForCalls("POST", T, 1);
    await user.keyboard("{Escape}");
    expect(call?.signal?.aborted).toBe(true);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("any edit removes the result", async () => {
    const api = setup();
    api.on("POST", T, { body: { ok: true, tables: 3 } });
    const { user } = await openConnect(api);
    await fill(user, { host: "db", database: "crm", user: "u", password: "pw" });
    await user.click(testButton());
    await screen.findByRole("status");
    await user.type(input("Host"), "x");
    expect(screen.queryByRole("status")).toBeNull();
    await user.click(testButton());
    await screen.findByRole("status");
    await pick(user, screen.getByLabelText("SSL mode"), "Disable");
    expect(screen.queryByRole("status")).toBeNull();
  });
});

describe("a failed Test or Connect", () => {
  const FOCUS: Record<string, string> = {
    host_unreachable: "Host",
    auth_failed: "Password",
    auth_unsupported: "User",
    database_missing: "Database",
    schema_missing: "Schema (optional)",
    ssl_required: "SSL mode",
    ssl_unsupported: "SSL mode",
    ssl_failed: "SSL mode",
    certificate_untrusted: "CA certificate (optional)",
  };
  const REASONS = [...Object.keys(connectReason), "never_heard_of_it"];

  it.each(REASONS)("%s: its own sentence in an alert, the password emptied, focus on the field, Advanced opened when it is there", async (reason) => {
    const api = setup();
    api.on("POST", T, { status: 422, body: { error: "source_unreachable", reason } });
    const { user } = await openConnect(api);
    await fill(user, { host: "db", database: "crm", user: "u-canary", password: "pw-canary" });
    await user.click(testButton());
    const alert = await screen.findByRole("alert");
    const known = Object.hasOwn(REASON, reason) ? reason : "other";
    expect(alert.textContent).toBe(`Couldn’t connect${REASON[known]}`);
    // the two plugin names the sentence advises are the only words with an underscore
    expect(alert.textContent!.replace(/caching_sha2_password|mysql_native_password/g, "")).not.toMatch(/[a-z]_[a-z]|\b\d{3}\b|db/);
    expect(input("Password").value).toBe("");
    expect(input("Password").getAttribute("aria-invalid")).toBeNull();
    const want = FOCUS[known];
    if (want) await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText(want)));
    else await waitFor(() => expect(document.activeElement).toBe(testButton()));
    expect(advanced().open).toBe(["schema_missing", "ssl_required", "ssl_unsupported", "ssl_failed", "certificate_untrusted"].includes(known));
    expect(document.body.innerHTML).not.toContain("pw-canary");
  });

  it("every reason of the server has a sentence", async () => {
    const { readFileSync } = await import("node:fs");
    const list = readFileSync(resolve(import.meta.dirname, "../../data/src/postgres/tls.ts"), "utf8").match(/connectionReasons = \[([^\]]*)\]/)![1]!.match(/"(\w+)"/g)!.map((x) => x.slice(1, -1));
    expect(list).toHaveLength(10);
    for (const r of list) expect(REASON[r], r).toBeTruthy();
  });

  const ADMIN = "Use a user that signs in with a password (caching_sha2_password or mysql_native_password), or ask the database admin to switch this user to one.";
  it.each([
    ["client_ed25519", `The server asks this user to sign in with client_ed25519, which Paneloom does not support. ${ADMIN}`],
    [undefined, `The server asks this user to sign in in a way Paneloom does not support. ${ADMIN}`],
  ])("auth_unsupported with plugin %s: the designer's sentence, focus on User, password emptied", async (plugin, text) => {
    const api = setup();
    api.on("POST", T, { status: 422, body: { error: "source_unreachable", reason: "auth_unsupported", ...(plugin ? { plugin } : {}) } });
    const { user } = await openConnect(api);
    await fill(user, { host: "db", database: "crm", user: "u-canary", password: "pw-canary" });
    await user.click(testButton());
    expect((await screen.findByRole("alert")).textContent).toBe(`Couldn’t connect${text}`);
    expect(input("Password").value).toBe("");
    await waitFor(() => expect(document.activeElement).toBe(input("User")));
    expect(advanced().open).toBe(false);
  });

  it.each(["<img src=x onerror=alert(1)>", "a".repeat(65), "1abc", ""])("auth_unsupported with a hostile or malformed plugin %j is dropped and creates no element", async (plugin) => {
    const api = setup();
    api.on("POST", T, { status: 422, body: { error: "source_unreachable", reason: "auth_unsupported", plugin } });
    const { user } = await openConnect(api);
    await fill(user, { host: "db", database: "crm", user: "u", password: "pw" });
    await user.click(testButton());
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("sign in in a way Paneloom does not support");
    expect(alert.textContent).not.toContain(plugin || "\0");
    expect(document.body.querySelector("img")).toBeNull();
    expect(alert.querySelector("img, script")).toBeNull();
  });

  it("Connect uses the same sentences; the other fields keep their values, the password is empty and has focus", async () => {
    const api = setup();
    api.on("POST", S, { status: 422, body: { error: "source_unreachable", reason: "auth_failed" } });
    const { user } = await openConnect(api);
    await fill(user, GOOD);
    await user.click(connect());
    expect((await screen.findByRole("alert")).textContent).toBe("Couldn’t connectThe user or password was refused. Check them and try again.");
    expect(input("Name").value).toBe("CRM");
    expect(input("Host").value).toBe("db.internal");
    expect(input("Password").value).toBe("");
    await waitFor(() => expect(document.activeElement).toBe(input("Password")));
    expect(screen.queryByText("Enter the password of this user.")).toBeNull();
  });

  it("localhost in Docker, a certificate that a CA was sent for, and a role that can change data", async () => {
    const api = setup();
    const answers = [
      { status: 422, body: { error: "source_unreachable", reason: "host_unreachable" } },
      { status: 422, body: { error: "source_unreachable", reason: "certificate_untrusted" } },
      { status: 422, body: { error: "source_role_writable" } },
    ];
    let n = 0;
    api.on("POST", T, () => answers[n++] ?? { status: 500 });
    const { user } = await openConnect(api);
    await fill(user, { host: "localhost", database: "crm", user: "u", password: "pw" });
    await user.click(testButton());
    expect((await screen.findByRole("alert")).textContent).toMatch(/where Paneloom runs\. From inside Docker, localhost is the container, not your computer\.$/);
    await openAdvanced(user);
    await pick(user, screen.getByLabelText("SSL mode"), "Verify full");
    await user.click(screen.getByLabelText("CA certificate (optional)"));
    await user.paste(PEM);
    await user.type(input("Password"), "pw");
    await user.click(testButton());
    await waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(/could not be verified with this CA certificate\./));
    await user.type(input("Password"), "pw");
    await user.click(testButton());
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("Couldn’t connectThis database user can change data. Use a read-only role."));
  });

  it("a 429 and a network failure have fixed sentences", async () => {
    const api = setup();
    const answers = [{ status: 429, body: { error: "rate_limited" } }, { status: 500 }];
    let n = 0;
    api.on("POST", T, () => answers[n++] ?? { status: 500 });
    const { user } = await openConnect(api);
    await fill(user, { host: "db", database: "crm", user: "u", password: "pw" });
    await user.click(testButton());
    expect((await screen.findByRole("alert")).textContent).toBe("Couldn’t connectToo many requests. Wait a moment and try again.");
    await user.type(input("Password"), "pw");
    await user.click(testButton());
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("Couldn’t connectSomething went wrong. Try again."));
  });

  it("a 400 names the field by its path: the sentence is on the field, with focus, and Advanced opens for the fields inside it", async () => {
    const api = setup();
    const answers = [
      { status: 400, body: { error: "invalid_request", issues: [{ path: "/host", message: "x" }] } },
      { status: 400, body: { error: "invalid_request", issues: [{ path: "/schema", message: "x" }] } },
      { status: 400, body: { error: "invalid_request", issues: [{ path: "/caCertificate", message: "The CA certificate is larger than 512 KB." }] } },
    ];
    let n = 0;
    api.on("POST", S, () => answers[n++] ?? { status: 500 });
    const { user } = await openConnect(api);
    await fill(user, GOOD);
    await user.click(connect());
    await screen.findByText("Enter only the host name or IP address, without postgres://, a port or a path.");
    await waitFor(() => expect(document.activeElement).toBe(input("Host")));
    expect(screen.queryByRole("alert")).toBeNull();
    await user.type(input("Password"), "pw");
    await user.click(connect());
    await screen.findByText("Enter a schema name of up to 63 characters.");
    expect(advanced().open).toBe(true);
    await waitFor(() => expect(document.activeElement).toBe(input("Schema (optional)")));
    await user.type(input("Password"), "pw");
    await user.click(connect());
    await screen.findByText("The CA certificate is larger than 512 KB.");
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText("CA certificate (optional)")));
  });

  it("the secrets stay out of the DOM after a success and after a failure", async () => {
    const api = setup();
    api.on("POST", S, { status: 422, body: { error: "source_unreachable", reason: "other" } });
    api.on("POST", T, { body: { ok: true, tables: 2 } });
    const { user } = await openConnect(api);
    await fill(user, { name: "CRM", host: "db", database: "crm", user: "u", password: "pw-canary" });
    await user.click(screen.getByRole("button", { name: "Show password" }));
    await user.click(screen.getByRole("button", { name: "Hide password" }));
    await user.click(testButton());
    await screen.findByRole("status");
    await user.click(connect());
    await screen.findByRole("alert");
    expect(input("Password").value).toBe("");
    expect(document.body.innerHTML).not.toContain("pw-canary");
  });
});

const csv = () => new File(["a,b,c\n1,2,3\n"], "sales.csv", { type: "text/csv" });
const fileInput = (root: HTMLElement | Document = document) => within(root as HTMLElement).getByLabelText("CSV file", { selector: "input" }) as HTMLInputElement;

/** Opens a form: from the empty page's button, or from the Add source menu when there is a source. */
async function openForm(user: ReturnType<typeof renderApp>["user"], name: "Upload CSV" | "Connect PostgreSQL") {
  const empty = name === "Upload CSV" ? "Upload CSV" : "Connect Postgres";
  // the menu item of the form: "CSV file" or "PostgreSQL"
  const item = name === "Upload CSV" ? "CSV file" : "PostgreSQL";
  const first = await screen.findByRole("button", { name: new RegExp(`^(${empty}|Add source)$`) });
  await user.click(first);
  if (first.textContent === "Add source") await user.click(screen.getByRole("menuitem", { name: item }));
}

async function openUpload(api: ReturnType<typeof fakeApi>, file: File | null = csv()) {
  const r = renderApp(api, { hash: "#/sources" });
  await openForm(r.user, "Upload CSV");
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
    await fill(user, GOOD);
    await user.click(connect());
    expect((await screen.findByRole("alert")).textContent).toBe(`Couldn’t connect${connectReason.other}`);
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("upload a CSV", () => {
  it("shows the hint, chooses a file and prefills the name; there is no Key field", async () => {
    const { user } = await openUpload(setup(), null);
    expect(screen.getByRole("group", { name: "CSV file" })).toBeTruthy();
    expect(zoneLine()).toBe("Comma, semicolon or tab separated. Up to 50 MB, 1,000,000 rows and 200 columns.");
    expect(document.activeElement).toBe(fileInput());
    await user.upload(fileInput(), csv());
    expect(screen.getByText("sales.csv")).toBeTruthy();
    expect(screen.getByText("Choose another file")).toBeTruthy();
    expect(screen.queryByLabelText("Key")).toBeNull();
    expect((screen.getByLabelText("Name") as HTMLInputElement).value).toBe("Sales");
  });

  it("the hint under Name shows the key the server will derive", async () => {
    const { user } = await openUpload(setup([{ ...SRC, key: "shop_orders" }]), null);
    await user.upload(fileInput(), new File(["a\n1\n"], "Shop orders.csv", { type: "text/csv" }));
    expect(document.getElementById(screen.getByLabelText("Name").getAttribute("aria-describedby")!)!.textContent).toBe("Shown in Sources and in the chat. Key: shop_orders_2");
  });

  it("uploads", async () => {
    const api = setup();
    api.on("POST", `${S}/csv`, { status: 201, body: { ...SALES, dataset: { table: "sales", rowCount: 2, columns: [1, 2, 3] } } });
    const { user } = await openUpload(api);
    expect(screen.getByText("The file is stored in this server's sandbox database. Formulas are not run.").closest(".pl-notice--info")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Upload" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    const c = (await api.waitForCalls("POST", `${S}/csv`, 1))[0];
    expect(c?.query.has("key")).toBe(false);
    expect(c?.query.get("name")).toBe("Sales");
    expect(c?.headers["content-type"]).toBe("text/csv");
    expect(c?.headers["x-paneloom-filename"]).toBe("sales.csv");
    expect(screen.getByText("CSV · 2 rows · 3 columns")).toBeTruthy();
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
    expect(screen.getByLabelText("Name").getAttribute("aria-invalid")).toBe("true");
  });

  it("an empty name on submit shows its message and takes focus", async () => {
    const api = setup();
    const { user } = await openUpload(api);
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
    // two files dropped on the zone. The message is read from the zone line: the zone repeats it in its live region (role status), so findByText finds two elements once that renders
    const dropped = (files: File[]) => {
      const e = new Event("drop", { bubbles: true, cancelable: true });
      Object.defineProperty(e, "dataTransfer", { value: { types: ["Files"], files } });
      zone.dispatchEvent(e);
    };
    dropped([csv(), csv()]);
    await waitFor(() => expect(zoneLine()).toBe("Drop one file at a time. Choose the file you want to upload."));
    dropped([new File(["x"], "notes.txt", { type: "text/plain" })]);
    await waitFor(() => expect(zoneLine()).toBe("That is not a CSV or TSV file. Choose a file that ends in .csv or .tsv. In a spreadsheet, use Save as and pick CSV."));
    dropped([new File([], "empty.csv", { type: "text/csv" })]);
    await waitFor(() => expect(zoneLine()).toBe("The file is empty. Choose a file whose first line holds the column names."));
    const big = new File(["x"], "big.csv", { type: "text/csv" });
    Object.defineProperty(big, "size", { value: 52_428_801 });
    dropped([big]);
    await waitFor(() => expect(zoneLine()).toMatch(/^That file is larger than 50 MB\./));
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
    expect((screen.getByLabelText("Name") as HTMLInputElement).value).toBe("Sales");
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
      expect(screen.getByRole("alert").textContent).toBe(zoneLine()); // one alert: the zone line
      expect((screen.getByLabelText("Name") as HTMLInputElement).value).toBe("Sales");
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
      "Some details are not valid. Check the name.",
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

  it("the name error of a 400 is on Name", async () => {
    const api = setup();
    api.on("POST", `${S}/csv`, { status: 400, body: { error: "invalid_request", issues: [{ path: "/name" }] } });
    const { user } = await openUpload(api);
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

describe("source card menu", () => {
  it("has Delete last, after a divider, with the trash icon in the danger tone", async () => {
    const { user } = renderApp(setup([SRC]), { hash: "#/sources" });
    await user.click(await screen.findByRole("button", { name: "Actions for CRM" }));
    const items = screen.getAllByRole("menuitem");
    // View data is the card's link, not a second place in the menu; Replace file is for a CSV only
    expect(items.map((i) => i.textContent)).toEqual(["Rename", "Currency…", "Activity", "Delete source"]);
    const del = items[3]!;
    expect(del.className).toContain("pl-menu-item--danger");
    expect(del.querySelector("svg")).not.toBeNull();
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
    await waitFor(() => expect(api.callsTo("GET", LIST).some((c) => c.query.get("sourceId") === "s1")).toBe(true));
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
    expect(await screen.findByRole("heading", { name: "Add your data" })).toBeTruthy();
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
    expect(screen.getByText("CRM", { selector: ".pl-scard__link" })).toBeTruthy();
    await user.click(within(dialog).getByRole("button", { name: "Delete source and 3 dashboards" }));
    await waitFor(() => expect(screen.queryByText("CRM", { selector: ".pl-scard__link" })).toBeNull());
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
    expect(screen.getByText("CRM", { selector: ".pl-scard__link" })).toBeTruthy();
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
    expect(document.activeElement).toBe(screen.getByRole("radio", { name: "PostgreSQL" }));
    const footer = dialog.querySelector(".pl-dialog__footer") as HTMLElement;
    expect([...footer.querySelectorAll("button")].map((b) => b.textContent)).toEqual(["Test connection", "Cancel", "Connect"]);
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
    expect(input("Name").value).toBe("CRM");
    await user.click(within(dialog).getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("Connect: a chosen currency alone also counts as typed", async () => {
    const { user, dialog } = await openConnect(setup());
    await user.click(screen.getByLabelText(/Show money values in/));
    await user.type(screen.getByRole("combobox", { name: "Search currencies" }), "usd{Enter}");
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
