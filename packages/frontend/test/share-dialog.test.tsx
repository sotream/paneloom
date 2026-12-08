import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { D, fakeApi, renderApp, SRC } from "./helpers.js";
import { captionOf } from "../src/screens/share-captions.js";
import { restrictText } from "../src/screens/share-dialog.js";

const REC = { id: "d1", sourceId: "s1", title: "Revenue overview", version: 3, updatedAt: "2026-10-01T10:00:00.000Z", dashboard: D };
const g = (id: string, kind: string, pid: string, label: string, level: string, extra: object = {}) => ({ id, principal: { kind, id: pid, label }, level, effectiveLevel: level, createdAt: "2026-10-01T10:00:00.000Z", createdBy: { label: "Nina" }, ...extra });
const LIST = {
  mode: "restricted",
  owner: { principal: { kind: "user", id: "u-nina", label: "Nina" }, role: "editor", effectiveLevel: "manage" },
  grants: [
    g("g1", "user", "u-finn", "Finn Larsen", "edit"),
    g("g2", "group", "finance", "finance", "view"),
    g("g3", "user", "u-new", "", "view", { effectiveLevel: null, limit: "inactive" }),
    g("g4", "token", "t-ci", "CI exports", "view"),
  ],
};

function setup(o: { role?: string; kind?: string; level?: string; list?: object; sources?: object[]; grantsStatus?: number } = {}) {
  const api = fakeApi();
  api.on("GET", "/api/v1/session", { body: { version: "1", actor: { kind: o.kind ?? "user", role: o.role ?? "editor", label: "Ada" } } });
  api.on("GET", "/api/v1/sources", { body: { sources: o.sources ?? [SRC] } });
  api.on("GET", "/api/v1/dashboards/d1", { body: { ...REC, access: { mode: "restricted", level: o.level ?? "manage" } } });
  api.on("GET", "/api/v1/dashboards/d1/grants", { status: o.grantsStatus ?? 200, body: o.list ?? LIST });
  for (const w of D.widgets) api.on("POST", `/api/v1/dashboards/d1/widgets/${w.id}/run`, { body: { columns: [], rows: [], rowCount: 0, truncated: false, durationMs: 1, sql: "SELECT 1", params: [] } });
  return api;
}
const openShare = async (user: ReturnType<typeof renderApp>["user"]) => {
  await user.click(await screen.findByRole("button", { name: "Dashboard actions" }));
  await user.click(screen.getByRole("menuitem", { name: "Share…" }));
  return screen.findByRole("dialog", { name: "Share “Revenue overview”" });
};

describe("the Share menu item", () => {
  it("is between Copy for AI and Email report… for a person with manage", async () => {
    const { user } = renderApp(setup(), { hash: "#/dashboards/d1" });
    await user.click(await screen.findByRole("button", { name: "Dashboard actions" }));
    const kids = [...screen.getByRole("menu").children].map((k) => (k.getAttribute("role") === "separator" ? "|" : k.textContent));
    expect(kids.slice(0, 3)).toEqual(["Copy link", "Copy for AI", "Share…"]);
  });
  it("is absent below manage and in token mode", async () => {
    const { user, unmount } = renderApp(setup({ level: "edit" }), { hash: "#/dashboards/d1" });
    await user.click(await screen.findByRole("button", { name: "Dashboard actions" }));
    expect(screen.queryByRole("menuitem", { name: "Share…" })).toBeNull();
    unmount();
    const t = renderApp(setup({ kind: "static", role: "admin" }), { hash: "#/dashboards/d1" });
    await t.user.click(await screen.findByRole("button", { name: "Dashboard actions" }));
    expect(screen.queryByRole("menuitem", { name: "Share…" })).toBeNull();
  });
  it("a view-only editor has the note in the meta row and no pencil; a viewer has no note", async () => {
    const { unmount } = renderApp(setup({ level: "view" }), { hash: "#/dashboards/d1" });
    const h1 = await screen.findByRole("heading", { level: 1, name: "Revenue overview" });
    expect(h1.closest("main")!.querySelector(".pl-page-header__meta")!.textContent).toMatch(/ · You can view this dashboard but not edit it$/);
    expect(screen.queryByRole("button", { name: "Rename dashboard" })).toBeNull();
    unmount();
    renderApp(setup({ level: "view", role: "viewer" }), { hash: "#/dashboards/d1" });
    const v = await screen.findByRole("heading", { level: 1, name: "Revenue overview" });
    expect(v.closest("main")!.querySelector(".pl-page-header__meta")!.textContent).not.toContain("You can view");
  });
});

describe("the Share dialog", () => {
  it("shows the restricted mode: add row, owner and grants with captions, the line, and Copy link and Done", async () => {
    const api = setup();
    const { user } = renderApp(api, { hash: "#/dashboards/d1" });
    const d = await openShare(user);
    await within(d).findByRole("radio", { name: /Only people on the list/ });
    expect(within(d).getByRole("radio", { name: /Only people on the list/ })).toHaveProperty("checked", true);
    expect(within(d).getByText("Admins and the people below can open it. Nobody else sees that it exists.")).toBeTruthy();
    expect(within(d).getByRole("combobox", { name: "Add people or groups" }).getAttribute("placeholder")).toBe("Search by name, or type a group");
    expect(within(d).getByRole("button", { name: /^Level for new people and groups/ }).textContent).toBe("Can view");
    const rows = within(within(d).getByRole("list", { name: "People with access" })).getAllByRole("listitem");
    expect(rows.map((r) => r.textContent)).toEqual([
      "NinaOwner",
      expect.stringContaining("Finn Larsen"),
      expect.stringContaining("Group"),
      expect.stringContaining("Not signed in yet"),
      expect.stringContaining("API token"),
    ]);
    // the person with no label is named by the id
    expect(within(rows[3]!).getByText("u-new")).toBeTruthy();
    // an admin may change a token's level; an editor owner may not
    expect(within(rows[4]!).getByRole("button", { name: "Remove CI exports" })).toBeTruthy();
    expect(within(d).getByText("Only people on this list and admins can open the link.")).toBeTruthy();
    expect(within(d).getByRole("button", { name: "Copy link" })).toBeTruthy();
    expect(within(d).getByRole("button", { name: "Done" })).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(within(d).getByRole("radio", { name: /Only people on the list/ })));
  });

  it("a token grant reads as text, with Remove, for a caller who is not an admin", async () => {
    const { user } = renderApp(setup(), { hash: "#/dashboards/d1" });
    const d = await openShare(user);
    const row = (await within(d).findByText("CI exports")).closest("[role=listitem]") as HTMLElement;
    expect(within(row).queryByRole("button", { name: /Level for/ })).toBeNull();
    expect(within(row).getByText("Can view")).toBeTruthy();
  });

  it("the caller's own grant (self) is text with no Remove", async () => {
    const list = { ...LIST, grants: [g("g2", "group", "finance", "finance", "manage", { self: true })] };
    const { user } = renderApp(setup({ list }), { hash: "#/dashboards/d1" });
    const d = await openShare(user);
    const row = (await within(d).findByText("finance")).closest("[role=listitem]") as HTMLElement;
    expect(within(row).getByText("Can manage")).toBeTruthy();
    expect(within(row).queryByRole("button")).toBeNull();
  });

  it("the open mode lists every grant, with no add row and no owner row, and the note", async () => {
    const list = { mode: "open", owner: LIST.owner, grants: [g("g1", "user", "u-finn", "Finn Larsen", "manage"), g("g2", "group", "finance", "finance", "view")] };
    const { user } = renderApp(setup({ list }), { hash: "#/dashboards/d1" });
    const d = await openShare(user);
    await within(d).findByRole("list", { name: "People on the list" });
    expect(within(d).getByRole("radio", { name: /Everyone in Paneloom/ })).toHaveProperty("checked", true);
    expect(within(d).queryByRole("combobox")).toBeNull();
    expect(within(d).getAllByRole("listitem")).toHaveLength(2);
    expect(within(d).queryByText("Owner")).toBeNull();
    expect(within(d).getByText("Anyone can view an open dashboard. Can view here keeps the grant for when only people on the list can open it.")).toBeTruthy();
  });

  it("a change of level sends one POST and shows the answer; a failure shows the Notice and the old level", async () => {
    const api = setup();
    api.on("POST", "/api/v1/dashboards/d1/grants", { body: g("g1", "user", "u-finn", "Finn Larsen", "manage") });
    const { user } = renderApp(api, { hash: "#/dashboards/d1" });
    const d = await openShare(user);
    await user.click(await within(d).findByRole("button", { name: /^Level for Finn Larsen/ }));
    await user.click(screen.getByRole("option", { name: /Can manage/ }));
    const posts = await api.waitForCalls("POST", "/api/v1/dashboards/d1/grants");
    expect(posts).toHaveLength(1);
    expect(posts[0]!.body).toEqual({ principal: { kind: "user", id: "u-finn" }, level: "manage" });
    await waitFor(() => expect(within(d).getByRole("button", { name: /^Level for Finn Larsen/ }).textContent).toBe("Can manage"));
    // a failure
    api.on("POST", "/api/v1/dashboards/d1/grants", { status: 500, body: { error: "internal" } });
    await user.click(within(d).getByRole("button", { name: /^Level for Finn Larsen/ }));
    await user.click(screen.getByRole("option", { name: "Can view" }));
    const alert = await within(d).findByRole("alert");
    expect(alert.textContent).toContain("Couldn’t change access");
    expect(alert.textContent).toContain("Nothing was changed. Check your connection and try again.");
    expect(within(d).getByRole("button", { name: /^Level for Finn Larsen/ }).textContent).toBe("Can manage");
    // a refusal says so; the Notice goes when the next change starts
    api.on("POST", "/api/v1/dashboards/d1/grants", { status: 403, body: { error: "forbidden" } });
    await user.click(within(d).getByRole("button", { name: /^Level for Finn Larsen/ }));
    await user.click(screen.getByRole("option", { name: "Can edit" }));
    await waitFor(() => expect(within(d).getByRole("alert").textContent).toContain("Nothing was changed. You can’t make this change."));
  });

  it("Remove sends one DELETE with no confirmation and drops the row", async () => {
    const api = setup();
    api.on("DELETE", "/api/v1/dashboards/d1/grants/g2", { status: 204 });
    const { user } = renderApp(api, { hash: "#/dashboards/d1" });
    const d = await openShare(user);
    await user.click(await within(d).findByRole("button", { name: "Remove finance" }));
    await api.waitForCalls("DELETE", "/api/v1/dashboards/d1/grants/g2");
    await waitFor(() => expect(within(d).queryByText("finance")).toBeNull());
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("restricting sends one PATCH and the add row appears; a failure returns the radio", async () => {
    const list = { mode: "open", owner: LIST.owner, grants: [] };
    const api = setup({ list });
    api.on("PATCH", "/api/v1/dashboards/d1/access", { body: { ...REC, access: { mode: "restricted", level: "manage" } } });
    const { user } = renderApp(api, { hash: "#/dashboards/d1" });
    const d = await openShare(user);
    await user.click(await within(d).findByRole("radio", { name: /Only people on the list/ }));
    const c = await api.waitForCalls("PATCH", "/api/v1/dashboards/d1/access");
    expect(c[0]!.body).toEqual({ mode: "restricted" });
    await within(d).findByRole("combobox", { name: "Add people or groups" });
    api.on("PATCH", "/api/v1/dashboards/d1/access", { status: 500, body: {} });
    await user.click(within(d).getByRole("radio", { name: /Everyone in Paneloom/ }));
    await within(d).findByRole("alert");
    expect(within(d).getByRole("radio", { name: /Only people on the list/ })).toHaveProperty("checked", true);
  });

  it("a restricted source disables Everyone in Paneloom; 409 source_restricted does the same with no Notice", async () => {
    const hidden = renderApp(setup({ sources: [] }), { hash: "#/dashboards/d1" });
    const d = await openShare(hidden.user);
    const open = await within(d).findByRole("radio", { name: /Everyone in Paneloom/ });
    expect(open).toHaveProperty("disabled", true);
    expect(within(d).getByText("This dashboard’s source is restricted, so the dashboard stays restricted.")).toBeTruthy();
    hidden.unmount();
    const api = setup({ list: { mode: "restricted", owner: LIST.owner, grants: [] } });
    api.on("PATCH", "/api/v1/dashboards/d1/access", { status: 409, body: { error: "source_restricted" } });
    const { user } = renderApp(api, { hash: "#/dashboards/d1" });
    const d2 = await openShare(user);
    await user.click(await within(d2).findByRole("radio", { name: /Everyone in Paneloom/ }));
    await waitFor(() => expect(within(d2).getByRole("radio", { name: /Everyone in Paneloom/ })).toHaveProperty("disabled", true));
    expect(within(d2).queryByRole("alert")).toBeNull();
    expect(within(d2).getByRole("radio", { name: /Only people on the list/ })).toHaveProperty("checked", true);
  });

  it("a load failure says so and shows nothing else", async () => {
    const { user } = renderApp(setup({ grantsStatus: 500 }), { hash: "#/dashboards/d1" });
    const d = await openShare(user);
    expect((await within(d).findByRole("alert")).textContent).toBe("Who has access could not be loaded.");
    expect(within(d).queryByRole("radio")).toBeNull();
  });

  it("Copy link copies the address and sends nothing", async () => {
    const api = setup();
    const { user } = renderApp(api, { hash: "#/dashboards/d1" });
    const d = await openShare(user);
    const before = api.calls.length;
    Object.defineProperty(navigator, "clipboard", { value: { writeText: async () => undefined }, configurable: true });
    await user.click(await within(d).findByRole("button", { name: "Copy link" }));
    await within(d).findByText("Copied");
    expect(api.calls.length).toBe(before);
  });

  it("a failed Copy link shows the link block, keeps the same element on a second failure, and a success removes it", async () => {
    const { user } = renderApp(setup(), { hash: "#/dashboards/d1" });
    const d = await openShare(user);
    let ok = false;
    Object.defineProperty(navigator, "clipboard", { value: { writeText: async () => { if (!ok) throw new Error("denied"); } }, configurable: true });
    const btn = await within(d).findByRole("button", { name: "Copy link" });
    await user.click(btn);
    const field = (await within(d).findByRole("textbox", { name: "Dashboard link" })) as HTMLInputElement;
    expect(field.readOnly).toBe(true);
    expect(within(d).getByText("Couldn’t copy. Select the link and copy it by hand.")).toBeTruthy();
    expect(field.selectionStart).toBe(0);
    expect(field.selectionEnd).toBe(field.value.length);
    expect(document.activeElement).toBe(btn);
    field.setSelectionRange(0, 0);
    await user.click(btn);
    await waitFor(() => expect(field.selectionEnd).toBe(field.value.length));
    expect(within(d).getByRole("textbox", { name: "Dashboard link" })).toBe(field);
    expect(field.isConnected).toBe(true);
    expect(field.selectionStart).toBe(0);
    expect(document.activeElement).toBe(btn);
    ok = true;
    await user.click(btn);
    await within(d).findByText("Copied");
    expect(within(d).queryByRole("textbox", { name: "Dashboard link" })).toBeNull();
  });
});

describe("the picker", () => {
  const people = (q: URLSearchParams) => ({ body: { people: [{ id: "u-finn", label: "Finn Larsen", role: "editor" }, { id: "u-fiona", label: "Fiona Chen", role: "viewer" }].filter((p) => p.label.toLowerCase().includes((q.get("q") ?? "").toLowerCase())) } });
  it("one GET after the typing stops, sections, then a POST with the level of the select", async () => {
    const api = setup();
    api.on("GET", "/api/v1/people", (c) => people(c.query));
    api.on("POST", "/api/v1/dashboards/d1/grants", { status: 201, body: g("g9", "user", "u-fiona", "Fiona Chen", "view") });
    const { user } = renderApp(api, { hash: "#/dashboards/d1" });
    const d = await openShare(user);
    const field = await within(d).findByRole("combobox", { name: "Add people or groups" });
    await user.type(field, "  fi");
    expect(await screen.findByText("Searching…")).toBeTruthy();
    const list = await screen.findByRole("listbox");
    await within(list).findByRole("option", { name: "Fiona Chen" });
    expect(api.callsTo("GET", "/api/v1/people")).toHaveLength(1);
    expect(api.callsTo("GET", "/api/v1/people")[0]!.query.get("q")).toBe("fi");
    expect(within(list).getByRole("group", { name: "People" })).toBeTruthy();
    expect(within(list).getByRole("option", { name: "Add group “fi”" })).toBeTruthy();
    await user.click(within(list).getByRole("option", { name: "Fiona Chen" }));
    const posts = await api.waitForCalls("POST", "/api/v1/dashboards/d1/grants");
    expect(posts[0]!.body).toEqual({ principal: { kind: "user", id: "u-fiona" }, level: "view" });
    await within(d).findByText("Fiona Chen");
    expect((field as HTMLInputElement).value).toBe("");
    expect(document.activeElement).toBe(field);
  });
  it("a group already in the grants is listed, a new one is offered, and the empty message shows", async () => {
    const api = setup();
    api.on("GET", "/api/v1/people", { body: { people: [] } });
    api.on("POST", "/api/v1/dashboards/d1/grants", { status: 201, body: g("g8", "group", "analysts", "analysts", "view") });
    const { user } = renderApp(api, { hash: "#/dashboards/d1" });
    const d = await openShare(user);
    const field = await within(d).findByRole("combobox", { name: "Add people or groups" });
    await user.type(field, "FIN");
    const list = await screen.findByRole("listbox");
    await within(list).findByText("No people match “FIN”.");
    expect(within(list).getByRole("option", { name: "finance" })).toBeTruthy();
    await user.clear(field);
    await user.type(field, " analysts ");
    await screen.findByText("No people match “analysts”.");
    expect(api.callsTo("GET", "/api/v1/people").at(-1)!.query.get("q")).toBe("analysts");
    await user.click(within(screen.getByRole("listbox")).getByRole("option", { name: "Add group “analysts”" }));
    const posts = await api.waitForCalls("POST", "/api/v1/dashboards/d1/grants");
    expect(posts[0]!.body).toEqual({ principal: { kind: "group", id: "analysts" }, level: "view" });
  });
  it("a failed search says so and keeps Add group; Escape closes the menu first and the dialog second", async () => {
    const api = setup();
    api.on("GET", "/api/v1/people", { status: 500, body: {} });
    const { user } = renderApp(api, { hash: "#/dashboards/d1" });
    const d = await openShare(user);
    const field = await within(d).findByRole("combobox", { name: "Add people or groups" });
    await user.type(field, "x");
    await screen.findByText("People could not be loaded.");
    expect(screen.getByRole("option", { name: "Add group “x”" })).toBeTruthy();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(screen.getByRole("dialog", { name: "Share “Revenue overview”" })).toBeTruthy();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Share “Revenue overview”" })).toBeNull());
  });
  it("offers no group longer than 100 characters", async () => {
    const api = setup();
    api.on("GET", "/api/v1/people", { body: { people: [] } });
    const { user } = renderApp(api, { hash: "#/dashboards/d1" });
    const d = await openShare(user);
    const field = await within(d).findByRole("combobox", { name: "Add people or groups" });
    await user.click(field);
    await user.paste("g".repeat(101));
    await screen.findByText(/No people match/);
    expect(screen.queryByRole("option", { name: /Add group/ })).toBeNull();
  });
});

describe("the caption of a role limit", () => {
  const rows: [string, Parameters<typeof captionOf>[0], string | undefined][] = [
    ["a person limited to view", { kind: "user", limit: "role", effectiveLevel: "view" }, "Limited to view by their role"],
    ["a token limited to view", { kind: "token", limit: "role", effectiveLevel: "view" }, "Limited to view by their role"],
    ["an owner with no access", { kind: "user", limit: "role", effectiveLevel: null, owner: true }, "No access with their role"],
    ["an owner limited to view", { kind: "user", limit: "role", effectiveLevel: "view", owner: true }, "Limited to view by their role"],
    ["a person with no stored role", { kind: "user", limit: "unknown_role", effectiveLevel: null }, "Role unknown until they sign in again"],
    ["a person who never signed in", { kind: "user", limit: "inactive", effectiveLevel: null }, "Not signed in yet"],
    ["a revoked token", { kind: "token", limit: "inactive", effectiveLevel: null }, "Revoked or expired token"],
    ["a group", { kind: "group", effectiveLevel: "view" }, "Group"],
    ["a token", { kind: "token", effectiveLevel: "view" }, "API token"],
    ["a person", { kind: "user", effectiveLevel: "view" }, undefined],
  ];
  for (const [name, row, caption] of rows) it(name, () => expect(captionOf(row)).toBe(caption));
});

describe("the restrict confirmation text", () => {
  it("is plural, singular, and leaves out the jobs sentence when there is no job", () => {
    const two = [{ id: "a", title: "Shop sales", jobs: 1 }, { id: "b", title: "Delivery time by city", jobs: 2 }];
    expect(restrictText({ dashboards: two, jobs: 3 })).toBe("2 dashboards use this source and are open to everyone. They will become restricted too: Shop sales, Delivery time by city. 3 alerts and reports may pause unless their creators get access first.");
    expect(restrictText({ dashboards: [two[0]!], jobs: 1 })).toBe("1 dashboard uses this source and is open to everyone. It will become restricted too: Shop sales. 1 alert or report may pause unless its creator gets access first.");
    expect(restrictText({ dashboards: [two[0]!], jobs: 0 })).toBe("1 dashboard uses this source and is open to everyone. It will become restricted too: Shop sales.");
  });
});

describe("404 answers", () => {
  it("grant_not_found keeps the dialog and shows the list as it is now", async () => {
    const api = setup();
    api.on("DELETE", "/api/v1/dashboards/d1/grants/g2", { status: 404, body: { error: "grant_not_found" } });
    const { user } = renderApp(api, { hash: "#/dashboards/d1" });
    const d = await openShare(user);
    api.on("GET", "/api/v1/dashboards/d1/grants", { body: { ...LIST, grants: LIST.grants.filter((x) => x.id !== "g2") } });
    await user.click(await within(d).findByRole("button", { name: "Remove finance" }));
    await waitFor(() => expect(within(d).queryByText("finance")).toBeNull());
    expect(screen.getByRole("dialog", { name: "Share “Revenue overview”" })).toBeTruthy();
  });
  it("dashboard_not_found on a change shows the not-found screen", async () => {
    const api = setup();
    api.on("DELETE", "/api/v1/dashboards/d1/grants/g2", { status: 404, body: { error: "dashboard_not_found" } });
    const { user } = renderApp(api, { hash: "#/dashboards/d1" });
    const d = await openShare(user);
    await user.click(await within(d).findByRole("button", { name: "Remove finance" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Can’t open this dashboard" })).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  it("dashboard_not_found on the first load does too, with no load error", async () => {
    const api = setup({ grantsStatus: 404 });
    api.on("GET", "/api/v1/dashboards/d1/grants", { status: 404, body: { error: "dashboard_not_found" } });
    const { user } = renderApp(api, { hash: "#/dashboards/d1" });
    await user.click(await screen.findByRole("button", { name: "Dashboard actions" }));
    await user.click(screen.getByRole("menuitem", { name: "Share…" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Can’t open this dashboard" })).toBeTruthy();
    expect(screen.queryByText("Who has access could not be loaded.")).toBeNull();
  });
});

describe("the owner's caption follows the server, in either order of arrival", () => {
  const viewerOwner = (effectiveLevel: string | null) => ({ principal: { kind: "user", id: "u-nina", label: "Nina" }, role: "viewer", effectiveLevel, limit: "role" });
  const open = { mode: "open", owner: viewerOwner("view"), grants: [g("g1", "user", "u-finn", "Finn Larsen", "edit")] };
  async function restrict(slowLevel: boolean) {
    const api = setup({ list: open });
    api.on("PATCH", "/api/v1/dashboards/d1/access", { body: { ...REC, access: { mode: "restricted", level: "manage" } } });
    let release: () => void = () => undefined;
    const gate = new Promise<void>((r) => (release = r));
    api.on("POST", "/api/v1/dashboards/d1/grants", async () => {
      if (slowLevel) await gate;
      return { body: g("g1", "user", "u-finn", "Finn Larsen", "view") };
    });
    const { user } = renderApp(api, { hash: "#/dashboards/d1" });
    const d = await openShare(user);
    if (slowLevel) {
      await user.click(await within(d).findByRole("button", { name: /^Level for Finn Larsen/ }));
      await user.click(screen.getByRole("option", { name: "Can view" }));
    }
    api.on("GET", "/api/v1/dashboards/d1/grants", { body: { mode: "restricted", owner: viewerOwner(null), grants: open.grants } });
    await user.click(await within(d).findByRole("radio", { name: /Only people on the list/ }));
    release();
    return d;
  }
  for (const slow of [false, true]) {
    it(`a viewer owner of a restricted dashboard with a grant reads "No access with their role" (slow level change: ${slow})`, async () => {
      const d = await restrict(slow);
      await waitFor(() => expect(within(d).getByText("No access with their role")).toBeTruthy());
      expect(within(d).queryByText("Limited to view by their role")).toBeNull();
    });
  }
});
