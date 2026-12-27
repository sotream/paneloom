import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { fakeApi, renderApp, SRC } from "./helpers.js";

const CRM = { ...SRC, id: "s1", name: "Sales CRM", dashboardCount: 2 };
const g = (id: string, kind: string, pid: string, label: string, extra: object = {}) => ({ id, principal: { kind, id: pid, label }, level: "use", effectiveLevel: "use", createdAt: "2026-10-01T10:00:00.000Z", createdBy: { label: "Nina" }, ...extra });
const GRANTS = {
  mode: "restricted",
  grants: [g("g1", "user", "u-finn", "Finn Larsen"), g("g2", "group", "finance", "finance"), g("g3", "user", "u-new", "", { effectiveLevel: null, limit: "inactive" }), g("g4", "token", "t-ci", "CI exports")],
};

function setup(o: { kind?: string; role?: string; source?: object; grants?: object } = {}) {
  const api = fakeApi();
  api.on("GET", "/api/v1/session", { body: { version: "1", actor: { kind: o.kind ?? "user", role: o.role ?? "admin", label: "Ada" } } });
  api.on("GET", "/api/v1/sources", { body: { sources: [{ ...CRM, ...o.source }] } });
  api.on("GET", "/api/v1/sources/s1/grants", { body: o.grants ?? GRANTS });
  return api;
}
const openAccess = async (user: ReturnType<typeof renderApp>["user"]) => {
  await user.click(await screen.findByRole("button", { name: "Actions for Sales CRM" }));
  await user.click(screen.getByRole("menuitem", { name: "Access…" }));
  return screen.findByRole("dialog", { name: "Access to “Sales CRM”" });
};

describe("Access… on a source card", () => {
  it("is in the menu of an admin's person session, after Currency (and Replace file), before the divider; not in token mode", async () => {
    const { user, unmount } = renderApp(setup(), { hash: "#/sources" });
    await user.click(await screen.findByRole("button", { name: "Actions for Sales CRM" }));
    const kids = [...screen.getByRole("menu").children].map((k) => (k.getAttribute("role") === "separator" ? "|" : k.textContent));
    expect(kids).toEqual(["Rename", "Currency…", "Access…", "Activity", "|", "Delete source"]);
    unmount();
    const t = renderApp(setup({ kind: "static" }), { hash: "#/sources" });
    await t.user.click(await screen.findByRole("button", { name: "Actions for Sales CRM" }));
    expect(screen.queryByRole("menuitem", { name: "Access…" })).toBeNull();
  });
});

describe("the source access dialog", () => {
  it("shows one level: no level select, no owner, no link line, only Done", async () => {
    const { user } = renderApp(setup({ source: { restricted: true } }), { hash: "#/sources" });
    const d = await openAccess(user);
    await within(d).findByRole("radio", { name: /Only people on the list/ });
    expect(within(d).getByRole("radio", { name: /Only people on the list/ })).toHaveProperty("checked", true);
    expect(within(d).getByText("Who can use it")).toBeTruthy();
    expect(within(d).getByText("Admins and the people below can use it. Others see only the dashboards shared with them.")).toBeTruthy();
    expect(within(d).queryByRole("button", { name: /Level for/ })).toBeNull();
    expect(within(d).queryByText("Owner")).toBeNull();
    expect(within(d).queryByText(/open the link/)).toBeNull();
    const rows = within(within(d).getByRole("list", { name: "People with access" })).getAllByRole("listitem");
    expect(rows).toHaveLength(4);
    for (const r of rows) expect(within(r).getByRole("button", { name: /^Remove / })).toBeTruthy();
    expect(within(d).queryByRole("button", { name: "Copy link" })).toBeNull();
    expect(within(d).getByRole("button", { name: "Done" })).toBeTruthy();
  });

  it("adding a person sends level use", async () => {
    const api = setup({ source: { restricted: true } });
    api.on("GET", "/api/v1/people", { body: { people: [{ id: "u-fiona", label: "Fiona Chen", role: "viewer" }] } });
    api.on("POST", "/api/v1/sources/s1/grants", { status: 201, body: g("g9", "user", "u-fiona", "Fiona Chen") });
    const { user } = renderApp(api, { hash: "#/sources" });
    const d = await openAccess(user);
    await user.type(await within(d).findByRole("combobox", { name: "Add people or groups" }), "fio");
    await user.click(await screen.findByRole("option", { name: "Fiona Chen" }));
    const posts = await api.waitForCalls("POST", "/api/v1/sources/s1/grants");
    expect(posts[0]!.body).toEqual({ principal: { kind: "user", id: "u-fiona" }, level: "use" });
  });

  it("an open source lists its grants with Remove and no add row", async () => {
    const api = setup({ grants: { mode: "open", grants: [g("g2", "group", "finance", "finance")] } });
    const { user } = renderApp(api, { hash: "#/sources" });
    const d = await openAccess(user);
    await within(d).findByRole("list", { name: "People with access" });
    expect(within(d).getByRole("radio", { name: /Everyone in Paneloom/ })).toHaveProperty("checked", true);
    expect(within(d).queryByRole("combobox")).toBeNull();
    expect(within(d).getByRole("button", { name: "Remove finance" })).toBeTruthy();
  });

  const open409 = { error: "dashboards_open", dashboards: [{ id: "a", title: "Shop sales", jobs: 1 }, { id: "b", title: "Delivery time by city", jobs: 2 }], jobs: 3 };
  it("restricting an open source with open dashboards asks first and retries with restrictDashboards", async () => {
    const api = setup({ grants: { mode: "open", grants: [] } });
    api.on("PATCH", "/api/v1/sources/s1/access", (c) => (c.body && (c.body as { restrictDashboards?: boolean }).restrictDashboards ? { body: { ...CRM, restricted: true } } : { status: 409, body: open409 }));
    const { user } = renderApp(api, { hash: "#/sources" });
    const d = await openAccess(user);
    await user.click(await within(d).findByRole("radio", { name: /Only people on the list/ }));
    const c = await screen.findByRole("alertdialog", { name: "Restrict “Sales CRM”?" });
    expect(c.textContent).toContain("2 dashboards use this source and are open to everyone. They will become restricted too: Shop sales, Delivery time by city. 3 alerts and reports may pause unless their creators get access first.");
    expect(document.activeElement).toBe(within(c).getByRole("button", { name: "Cancel" }));
    const ok = within(c).getByRole("button", { name: "Restrict source and 2 dashboards" });
    expect(ok.className).toContain("pl-button--primary");
    await user.click(ok);
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    const patches = api.callsTo("PATCH", "/api/v1/sources/s1/access");
    expect(patches.map((p) => p.body)).toEqual([{ mode: "restricted" }, { mode: "restricted", restrictDashboards: true }]);
    await waitFor(() => expect(within(d).getByRole("radio", { name: /Only people on the list/ })).toHaveProperty("checked", true));
  });

  it("Cancel leaves the source open and sends nothing more", async () => {
    const api = setup({ grants: { mode: "open", grants: [] } });
    api.on("PATCH", "/api/v1/sources/s1/access", { status: 409, body: { ...open409, dashboards: [open409.dashboards[0]], jobs: 0 } });
    const { user } = renderApp(api, { hash: "#/sources" });
    const d = await openAccess(user);
    await user.click(await within(d).findByRole("radio", { name: /Only people on the list/ }));
    const c = await screen.findByRole("alertdialog");
    expect(c.textContent).toContain("1 dashboard uses this source and is open to everyone. It will become restricted too: Shop sales.");
    expect(within(c).getByRole("button", { name: "Restrict source and 1 dashboard" })).toBeTruthy();
    await user.click(within(c).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(api.callsTo("PATCH", "/api/v1/sources/s1/access")).toHaveLength(1);
    expect(within(d).getByRole("radio", { name: /Everyone in Paneloom/ })).toHaveProperty("checked", true);
  });
});

describe("a restricted dashboard card", () => {
  it("starts its meta line with the lock and Restricted ·", async () => {
    const api = fakeApi();
    api.on("GET", "/api/v1/dashboards", {
      body: {
        dashboards: [
          { id: "d1", sourceId: "s1", title: "Sales pipeline", version: 1, updatedAt: "2026-10-01T10:00:00.000Z", widgetCount: 4, layout: [], restricted: true },
          { id: "d2", sourceId: "s1", title: "Open one", version: 1, updatedAt: "2026-10-01T10:00:00.000Z", widgetCount: 1, layout: [] },
        ],
      },
    });
    api.on("GET", "/api/v1/sources", { body: { sources: [CRM] } });
    renderApp(api, { hash: "#/dashboards" });
    const meta = (await screen.findByRole("link", { name: "Sales pipeline" })).closest("li")!.querySelector(".pl-dcard__meta")!;
    expect(meta.textContent).toMatch(/^Restricted · Sales CRM · 4 widgets · Updated /);
    expect(meta.querySelector("svg.pl-dcard__lock")).not.toBeNull();
    const open = screen.getByRole("link", { name: "Open one" }).closest("li")!.querySelector(".pl-dcard__meta")!;
    expect(open.textContent).not.toContain("Restricted");
    expect(open.querySelector("svg")).toBeNull();
  });
});
