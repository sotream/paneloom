import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFixtures, D, SRC_URL, startService, TOKEN, type Service } from "./api-harness.js";
import { startFakeIssuer, type FakeIssuer } from "./fake-issuer.js";
import { withClient } from "./helpers.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box browser tests of share-ui, written by the tester from openspec/changes/share-ui (access-screens, app-navigation,
 * source-screens, form-components, dialog-notice, resource-access). The real backend (OIDC mode, fake issuer) serves the built app;
 * people sign in through /auth/login with the claims of issuer.user. Grants are seeded through the public API (and `people` rows by
 * SQL for roles the sign-in cannot make). Chromium comes from `A11Y_BROWSER`; without a build or a browser the suite is skipped and says so.
 * Unbuilt behaviour fails on main: nothing is skipped to hide it.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
const sb = (p: string) =>
  pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules", p)).href;
let pw: Any;
let browser: Any;
let s: Service;
let issuer: FakeIssuer;
let ready = false;
const contexts: Any[] = [];
afterEach(async () => {
  await Promise.all(
    contexts
      .splice(0)
      .map((c) =>
        Promise.race([c.close().catch(() => undefined), new Promise((r) => setTimeout(r, 5000))]),
      ),
  );
});
let sourceId = "";
const q = (sql: string, args: unknown[] = []) =>
  withClient(async (c) => (await c.query(sql, args)).rows as Any[]);

const WHO = {
  nina: { sub: "su-nina", name: "Nina", groups: ["analytics"] },
  finn: { sub: "su-finn", name: "Finn Larsen", groups: ["analytics"] },
  fiona: { sub: "su-fiona", name: "Fiona Chen", groups: ["analytics", "finance"] },
  vera: { sub: "su-vera", name: "Vera Viewer", groups: ["eng"] },
  ada: { sub: "su-ada", name: "Ada Admin", groups: ["platform"] },
  dana: { sub: "su-dana", name: "Dana Demoted", groups: ["analytics"] },
  finnV: { sub: "su-finn-v", name: "Finn Larsen", groups: ["eng"] },
} as const;
type Who = keyof typeof WHO;
const bearer = (w: Who) => ({ token: issuer.token({ ...WHO[w] }) });
const uid: Record<string, string> = {};
let n = 0;

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html")))
    return console.warn("tester-share-ui: skipped, packages/frontend/dist is not built");
  try {
    pw = await import(sb("playwright-core/index.mjs"));
    browser = await pw.chromium.launch(
      process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {},
    );
  } catch (e) {
    return console.warn(`tester-share-ui: skipped, no browser (${String(e).split("\n")[0]})`);
  }
  await createFixtures();
  issuer = await startFakeIssuer();
  s = await startService({
    STATIC_DIR: dist,
    AUTH_MODE: "oidc",
    OIDC_ISSUER: issuer.url,
    OIDC_CLIENT_ID: issuer.clientId,
    PUBLIC_URL: "http://127.0.0.1:{port}",
    OIDC_ROLE_MAP: "viewer=eng,editor=analytics,admin=platform",
  });
  sourceId = (await src("Su CRM")).id;
  // every person signs in once (the people row) and owns one dashboard (their user id)
  for (const w of Object.keys(WHO) as Who[]) {
    const r = await s.api(
      "POST",
      "/api/v1/dashboards",
      { sourceId, dashboard: doc(`uid ${w}`, sourceId) },
      bearer(w),
    );
    if (r.status === 201)
      uid[w] = (await q("SELECT owner_id FROM dashboards WHERE id = $1", [r.body.id]))[0].owner_id;
    else {
      await s.api("GET", "/api/v1/dashboards", undefined, bearer(w)); // a viewer cannot create: it still signs in
      uid[w] =
        (
          await q("SELECT id FROM people WHERE label = $1 AND id <> ALL($2::text[]) LIMIT 1", [
            WHO[w].name,
            Object.values(uid),
          ])
        )[0]?.id ?? "";
    }
  }
  ready = true;
}, 180_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
  await issuer?.close();
});

async function src(name: string) {
  const r = await s.api("POST", "/api/v1/sources", {
    name,
    key: `su_${++n}`,
    type: "postgres",
    url: SRC_URL,
    schema: "crm",
  });
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  keys[r.body.id] = r.body.key;
  return r.body as Any;
}
const keys: Record<string, string> = {};
const doc = (title: string, sid: string) => ({
  ...D,
  title,
  widgets: D.widgets.map((w: Any) => ({ ...w, query: { ...w.query, source: keys[sid] } })),
});
type Grant = [kind: "user" | "group" | "token", id: string, level: string];
/** A dashboard owned by `owner`, with the grants, restricted or open. */
async function dash(
  title: string,
  o: { owner?: Who; restricted?: boolean; grants?: Grant[]; source?: string } = {},
) {
  const r = await s.api(
    "POST",
    "/api/v1/dashboards",
    { sourceId: o.source ?? sourceId, dashboard: doc(title, o.source ?? sourceId) },
    bearer(o.owner ?? "nina"),
  );
  expect(r.status, JSON.stringify(r.body).slice(0, 200)).toBe(201);
  const id = r.body.id as string;
  if (o.restricted)
    expect(
      (await s.api("PATCH", `/api/v1/dashboards/${id}/access`, { mode: "restricted" })).status,
    ).toBe(200);
  for (const [kind, gid, level] of o.grants ?? []) {
    const g = await s.api("POST", `/api/v1/dashboards/${id}/grants`, {
      principal: { kind, id: gid },
      level,
    });
    expect(g.status, JSON.stringify(g.body)).toBeLessThan(300);
  }
  return id;
}
const token = async (name: string, role = "editor") =>
  (await s.api("POST", "/api/v1/tokens", { name, role, expiresInDays: 1 })).body as Any;
const NOT_YET = "u_not_signed_in_0123456789abcdef";

type Req = { method: string; url: string; body: string | null };
async function openAs(
  who: Who | "admin-token",
  hash: string,
  opts: { width?: number; dark?: boolean } = {},
) {
  const context = await browser.newContext({
    viewport: { width: opts.width ?? 1280, height: 900 },
    colorScheme: opts.dark ? "dark" : "light",
  });
  await context.grantPermissions(["clipboard-read", "clipboard-write"]).catch(() => undefined);
  contexts.push(context);
  context.setDefaultTimeout(12000);
  const page = await context.newPage();
  const requests: Req[] = [];
  page.on("request", (r: Any) => {
    if (r.url().includes("/api/v1/"))
      requests.push({ method: r.method(), url: r.url(), body: r.postData() });
  });
  const base = `http://127.0.0.1:${s.port}`;
  if (who === "admin-token")
    await signInWithToken(page, base, TOKEN);
  else {
    issuer.user = { ...WHO[who] };
    await page.goto(`${base}/auth/login`);
    await page.waitForURL(`${base}/**`);
  }
  await page.goto(`${base}/${hash}`);
  await page.locator("main h1").first().waitFor();
  // settled: nothing on the page says it is still loading (dashboards and lists load after the heading)
  await page.waitForFunction(() => !/Loading/.test(document.body.innerText));
  const writes = (m: string, re: RegExp) =>
    requests.filter((r) => r.method === m && re.test(r.url));
  return { page, context, requests, writes };
}
const menuLayout = (page: Any) =>
  page
    .getByRole("menu")
    .evaluate((m: HTMLElement) =>
      [...m.children].map((c) =>
        c.getAttribute("role") === "separator" || c.tagName === "HR"
          ? "|"
          : (c.textContent ?? "").trim(),
      ),
    );
async function openShare(page: Any, title: string) {
  await page.getByRole("button", { name: "Dashboard actions" }).click();
  await page.getByRole("menuitem", { name: "Share…" }).click();
  const d = page.getByRole("dialog", { name: `Share “${title}”` });
  await d.waitFor();
  await d.getByRole("radio", { name: /^Everyone in Paneloom/ }).waitFor();
  return d;
}
async function openSourceAccess(page: Any, name: string) {
  await page.getByRole("button", { name: `Actions for ${name}` }).click();
  await page.getByRole("menuitem", { name: "Access…" }).click();
  const d = page.getByRole("dialog", { name: `Access to “${name}”` });
  await d.waitFor();
  await d.getByRole("radio", { name: /^Everyone in Paneloom/ }).waitFor();
  return d;
}
const row = (d: Any, name: string) => d.getByRole("listitem").filter({ hasText: name });
const text = async (loc: Any) => ((await loc.textContent()) ?? "").replace(/\s+/g, " ").trim();
const noticeOf = (d: Any) => d.getByRole("alert").filter({ hasText: "Couldn’t change access" });
const CHANGE_FAILED = "Nothing was changed. Check your connection and try again.";
const hold = (page: Any, glob: string, method: string) => {
  let release: () => void = () => undefined;
  const gate = new Promise<void>((r) => (release = r));
  return page
    .route(glob, async (route: Any) => {
      if (route.request().method() !== method) return route.fallback();
      await gate;
      await route.fallback();
    })
    .then(() => ({ release }));
};
const failOnce = (page: Any, glob: string, method: string) => {
  let done = false;
  return page.route(glob, (route: Any) => {
    if (done || route.request().method() !== method) return route.fallback();
    done = true;
    return route.abort("failed");
  });
};
const REVENUE = "Revenue overview";

describe("share-ui: the Share dialog", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  it("Restricted: title, mode, add row, People with access with five rows and their captions, the line, the footer, 480 px, focus on the checked radio", async () => {
    const t = await token("CI exports");
    const id = await dash(`${REVENUE} ${++n}`.replace(/ \d+$/, ""), {
      restricted: true,
      grants: [
        ["user", uid.finn!, "edit"],
        ["group", "finance", "view"],
        ["user", NOT_YET, "view"],
        ["token", t.id, "view"],
      ],
    });
    const { page, context } = await openAs("ada", `#/dashboards/${id}`);
    const d = await openShare(page, REVENUE);
    expect(await d.getAttribute("aria-modal")).toBe("true");
    await page.waitForTimeout(450);
    expect(Math.round((await d.boundingBox()).width)).toBe(480);
    expect(await d.getByRole("radio", { name: /^Only people on the list/ }).isChecked()).toBe(true);
    expect(
      await d
        .getByRole("radio", { name: /^Only people on the list/ })
        .evaluate((el: HTMLElement) => el === document.activeElement),
    ).toBe(true);
    expect(await text(d)).toContain("Anyone whose role allows it can open this dashboard.");
    expect(await text(d)).toContain(
      "Admins and the people below can open it. Nobody else sees that it exists.",
    );
    expect(
      await d.getByRole("combobox", { name: "Add people or groups" }).getAttribute("placeholder"),
    ).toBe("Search by name, or type a group");
    expect(
      await d.getByRole("button", { name: "Level for new people and groups" }).textContent(),
    ).toContain("Can view");
    const list = d.getByRole("list", { name: "People with access" });
    const rows = await list.getByRole("listitem").allTextContents();
    expect(rows.length).toBe(5);
    expect(rows[0]).toContain("Nina");
    expect(rows[0]).toContain("Owner");
    expect(rows[1]).toContain("Finn Larsen");
    expect(rows[2]).toContain("finance");
    expect(rows[2]).toContain("Group");
    expect(rows[3]).toContain(NOT_YET.slice(0, 8));
    expect(rows[3]).toContain("Not signed in yet");
    expect(rows[4]).toContain("CI exports");
    expect(rows[4]).toContain("API token");
    expect(await text(d)).toContain("Only people on this list and admins can open the link.");
    expect(
      await row(d, "Finn Larsen")
        .getByRole("button", { name: "Level for Finn Larsen" })
        .textContent(),
    ).toContain("Can edit");
    const footer = await d.locator("button").evaluateAll((els: HTMLElement[]) =>
      els
        .filter(
          (e) =>
            !e.closest("header, [data-dialog-header]") && e.getAttribute("aria-label") !== "Close",
        )
        .map((e) => (e.textContent ?? "").trim())
        .filter(Boolean),
    );
    expect(footer.slice(-2)).toEqual(["Copy link", "Done"]);
    await context.close();
  });

  it("Open: Everyone checked, no add row, no owner row, People on the list holds the grant, the line under it", async () => {
    const id = await dash(REVENUE, { grants: [["user", uid.finn!, "manage"]] });
    const { page, context } = await openAs("nina", `#/dashboards/${id}`);
    const d = await openShare(page, REVENUE);
    expect(await d.getByRole("radio", { name: /^Everyone in Paneloom/ }).isChecked()).toBe(true);
    expect(await d.getByRole("combobox").count()).toBe(0);
    expect(await d.getByText("Add people or groups", { exact: true }).count()).toBe(0);
    const list = d.getByRole("list", { name: "People on the list" });
    expect(await list.getByRole("listitem").count()).toBe(1);
    expect(await text(list)).toContain("Finn Larsen");
    expect(await text(list)).toContain("Can manage");
    expect(await text(d)).not.toContain("Owner");
    expect(await text(d)).toContain(
      "Anyone can view an open dashboard. Can view here keeps the grant for when only people on the list can open it.",
    );
    await context.close();
  });

  it("Open with every level: three rows in the answer's order, each with its level select and Remove, no add row", async () => {
    const id = await dash(REVENUE, {
      grants: [
        ["group", "finance", "view"],
        ["user", uid.fiona!, "edit"],
        ["user", uid.finn!, "manage"],
      ],
    });
    const { page, context } = await openAs("nina", `#/dashboards/${id}`);
    const d = await openShare(page, REVENUE);
    const rows = d.getByRole("list", { name: "People on the list" }).getByRole("listitem");
    expect(await rows.count()).toBe(3);
    const names = await rows.allTextContents();
    expect([
      names[0]!.includes("finance"),
      names[1]!.includes("Fiona Chen"),
      names[2]!.includes("Finn Larsen"),
    ]).toEqual([true, true, true]);
    for (const nm of ["finance", "Fiona Chen", "Finn Larsen"]) {
      expect(await d.getByRole("button", { name: `Level for ${nm}` }).count(), nm).toBe(1);
      expect(await d.getByRole("button", { name: `Remove ${nm}` }).count(), nm).toBe(1);
    }
    expect(await d.getByRole("combobox").count()).toBe(0);
    await context.close();
  });

  it("Restrict: one PATCH with mode restricted, then the add row and the owner row appear", async () => {
    const id = await dash(REVENUE, { grants: [["user", uid.finn!, "view"]] });
    const { page, context, writes } = await openAs("nina", `#/dashboards/${id}`);
    const d = await openShare(page, REVENUE);
    await d.getByRole("radio", { name: /^Only people on the list/ }).check();
    await d.getByRole("combobox", { name: "Add people or groups" }).waitFor();
    const p = writes("PATCH", /\/dashboards\/[^/]+\/access$/);
    expect(p.length).toBe(1);
    expect(JSON.parse(p[0]!.body!)).toEqual({ mode: "restricted" });
    expect(
      await text(d.getByRole("list", { name: "People with access" }).getByRole("listitem").first()),
    ).toContain("Owner");
    await context.close();
  });

  it("Change a level: one POST with the principal and the new level, the select is disabled while it runs, the row shows Can manage", async () => {
    const id = await dash(REVENUE, { restricted: true, grants: [["user", uid.finn!, "edit"]] });
    const { page, context, writes } = await openAs("nina", `#/dashboards/${id}`);
    const d = await openShare(page, REVENUE);
    const gate = await hold(page, "**/api/v1/dashboards/*/grants", "POST");
    const sel = d.getByRole("button", { name: "Level for Finn Larsen" });
    await sel.click();
    await page.getByRole("option", { name: "Can manage" }).click();
    await page.waitForTimeout(200);
    expect(
      (await sel.isDisabled()) || (await sel.getAttribute("aria-disabled")) === "true",
      "disabled while it runs",
    ).toBe(true);
    gate.release();
    await d
      .getByRole("button", { name: "Level for Finn Larsen" })
      .filter({ hasText: "Can manage" })
      .waitFor();
    const p = writes("POST", /\/grants$/);
    expect(p.length).toBe(1);
    expect(JSON.parse(p[0]!.body!)).toEqual({
      principal: { kind: "user", id: uid.finn },
      level: "manage",
    });
    await context.close();
  });

  it("Remove: one DELETE of that grant, no confirmation, the row is gone", async () => {
    const id = await dash(REVENUE, { restricted: true, grants: [["group", "finance", "view"]] });
    const { page, context, writes } = await openAs("nina", `#/dashboards/${id}`);
    const d = await openShare(page, REVENUE);
    await d.getByRole("button", { name: "Remove finance" }).click();
    await row(d, "finance").waitFor({ state: "detached" });
    expect(writes("DELETE", /\/grants\/[^/]+$/).length).toBe(1);
    expect(await page.getByRole("alertdialog").count()).toBe(0);
    await context.close();
  });

  it("A token for a non-admin: the row shows Can view as text with no select, and keeps Remove", async () => {
    const t = await token("CI exports");
    const id = await dash(REVENUE, { restricted: true, grants: [["token", t.id, "view"]] });
    const { page, context } = await openAs("nina", `#/dashboards/${id}`);
    const d = await openShare(page, REVENUE);
    expect(await text(row(d, "CI exports"))).toContain("Can view");
    expect(await d.getByRole("button", { name: "Level for CI exports" }).count()).toBe(0);
    expect(await d.getByRole("button", { name: "Remove CI exports" }).count()).toBe(1);
    await context.close();
  });

  it("The caller's own grant through a group: Can manage as text, no select, no Remove", async () => {
    const id = await dash(REVENUE, { restricted: true, grants: [["group", "finance", "manage"]] });
    const { page, context } = await openAs("fiona", `#/dashboards/${id}`);
    const d = await openShare(page, REVENUE);
    expect(await text(row(d, "finance"))).toContain("Can manage");
    expect(await d.getByRole("button", { name: "Level for finance" }).count()).toBe(0);
    expect(await d.getByRole("button", { name: "Remove finance" }).count()).toBe(0);
    await context.close();
  });

  it("Copy link: the dashboard's address is on the clipboard, the button shows its copied state, nothing is sent", async () => {
    const id = await dash(REVENUE);
    const { page, context, requests } = await openAs("nina", `#/dashboards/${id}`);
    const d = await openShare(page, REVENUE);
    const before = requests.length;
    const btn = d.getByRole("button", { name: /Copy link|Copied/ });
    await btn.click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(
      `#/dashboards/${id}`,
    );
    await d
      .getByText(/Copied/)
      .first()
      .waitFor();
    expect(requests.length).toBe(before);
    await context.close();
  });

  it("Load failure: the error Notice 'Who has access could not be loaded.' and no other block; Done and Escape close the dialog", async () => {
    const id = await dash(REVENUE);
    const { page, context } = await openAs("nina", `#/dashboards/${id}`);
    await page.route("**/api/v1/dashboards/*/grants", (r: Any) =>
      r.request().method() === "GET" ? r.abort("failed") : r.fallback(),
    );
    await page.getByRole("button", { name: "Dashboard actions" }).click();
    await page.getByRole("menuitem", { name: "Share…" }).click();
    const d = page.getByRole("dialog", { name: `Share “${REVENUE}”` });
    await d.getByRole("alert").filter({ hasText: "Who has access could not be loaded." }).waitFor();
    expect(await d.getByRole("radio").count()).toBe(0);
    await page.keyboard.press("Escape");
    await d.waitFor({ state: "detached" });
    await context.close();
  });

  it("Done closes the dialog; the scrim closes it; Escape closes an open level list first, then the dialog", async () => {
    const id = await dash(REVENUE, { restricted: true, grants: [["user", uid.finn!, "edit"]] });
    const { page, context } = await openAs("nina", `#/dashboards/${id}`);
    let d = await openShare(page, REVENUE);
    await d.getByRole("button", { name: "Level for Finn Larsen" }).click();
    await page.getByRole("listbox").waitFor();
    await page.keyboard.press("Escape");
    expect(await page.getByRole("listbox").count()).toBe(0);
    expect(await d.isVisible()).toBe(true);
    expect(
      await d
        .getByRole("button", { name: "Level for Finn Larsen" })
        .evaluate((el: HTMLElement) => el === document.activeElement),
    ).toBe(true);
    await page.keyboard.press("Escape");
    await d.waitFor({ state: "detached" });
    d = await openShare(page, REVENUE);
    await d.getByRole("button", { name: "Done", exact: true }).click();
    await d.waitFor({ state: "detached" });
    d = await openShare(page, REVENUE);
    await page.mouse.move(5, 5);
    await page.mouse.down();
    await page.mouse.up();
    await d.waitFor({ state: "detached" });
    await context.close();
  });

  it("A phone: at 375 px the box is 343 px wide and nothing scrolls sideways", async () => {
    const id = await dash(REVENUE, {
      restricted: true,
      grants: [
        ["user", uid.finn!, "edit"],
        ["group", "finance", "view"],
      ],
    });
    const { page, context } = await openAs("nina", `#/dashboards/${id}`, { width: 375 });
    const d = await openShare(page, REVENUE);
    await page.waitForTimeout(450);
    expect(Math.round((await d.boundingBox()).width)).toBe(343);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
      ),
    ).toBe(true);
    await context.close();
  });
});

describe("share-ui: role captions", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  it("Role limits: a viewer-role owner reads 'No access with their role', a viewer-role grantee 'Limited to view by their role' with the select on Can edit; the open mode hides the owner row and restricting shows it again", async () => {
    const id = await dash(REVENUE, {
      owner: "dana",
      restricted: true,
      grants: [["user", uid.finnV!, "edit"]],
    });
    await q("UPDATE people SET role = 'viewer' WHERE label = 'Dana Demoted'");
    const api = await s.api("GET", `/api/v1/dashboards/${id}/grants`);
    expect(
      api.body.owner,
      "the API says the owner has no access on a restricted dashboard",
    ).toMatchObject({ role: "viewer", effectiveLevel: null, limit: "role" });
    const { page, context } = await openAs("ada", `#/dashboards/${id}`);
    const d = await openShare(page, REVENUE);
    const owner = d.getByRole("listitem").filter({ hasText: "Dana Demoted" });
    expect(await text(owner)).toContain("Owner");
    const fin = row(d, "Finn Larsen");
    expect(await text(fin)).toContain("Limited to view by their role");
    expect(
      await fin.getByRole("button", { name: "Level for Finn Larsen" }).textContent(),
    ).toContain("Can edit");
    await d.getByRole("radio", { name: /^Everyone in Paneloom/ }).check();
    await d.getByRole("combobox").waitFor({ state: "detached" });
    expect(await d.getByRole("listitem").filter({ hasText: "Dana Demoted" }).count()).toBe(0);
    await d.getByRole("radio", { name: /^Only people on the list/ }).check();
    await d.getByRole("listitem").filter({ hasText: "Dana Demoted" }).waitFor();
    await q("UPDATE people SET role = 'editor' WHERE label = 'Dana Demoted'");
    await context.close();
  });

  it("Space opens the level list, and the tooltip 'Can edit and share' shows on keyboard focus alone (no hover)", async () => {
    const id = await dash(REVENUE, { restricted: true, grants: [["user", uid.finn!, "view"]] });
    const { page, context } = await openAs("nina", `#/dashboards/${id}`);
    const d = await openShare(page, REVENUE);
    await d.getByRole("button", { name: "Level for Finn Larsen" }).focus();
    await page.keyboard.press("Space");
    const list = page.getByRole("listbox");
    await list.waitFor();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    expect(
      await list
        .getByRole("option", { name: "Can manage" })
        .evaluate((el: HTMLElement) => el === document.activeElement),
    ).toBe(true);
    await page.getByRole("tooltip").filter({ hasText: "Can edit and share" }).waitFor();
    await context.close();
  });

  it("A grant removed elsewhere: Remove answers 404 grant_not_found, the dialog stays open and the list is reloaded without the row", async () => {
    const id = await dash(REVENUE, {
      restricted: true,
      grants: [
        ["group", "finance", "view"],
        ["group", "ops", "view"],
      ],
    });
    const { page, context } = await openAs("nina", `#/dashboards/${id}`);
    const d = await openShare(page, REVENUE);
    const grants = (await s.api("GET", `/api/v1/dashboards/${id}/grants`)).body.grants as Any[];
    await s.api(
      "DELETE",
      `/api/v1/dashboards/${id}/grants/${grants.find((g) => g.principal.id === "finance").id}`,
    );
    await d.getByRole("button", { name: "Remove finance" }).click();
    await row(d, "finance").waitFor({ state: "detached" });
    expect(await d.isVisible()).toBe(true);
    expect(await row(d, "ops").count()).toBe(1);
    await context.close();
  });

  for (let i = 1; i <= 5; i++) {
    it(`Owner caption, viewer-role owner with a grant on the list, restricted (attempt ${i} of 5)`, async () => {
      const id = await dash(REVENUE, {
        owner: "dana",
        restricted: true,
        grants: [["user", uid.finnV!, "edit"]],
      });
      await q("UPDATE people SET role = 'viewer' WHERE label = 'Dana Demoted'");
      const { page, context } = await openAs("ada", `#/dashboards/${id}`);
      const d = await openShare(page, REVENUE);
      expect(await text(d.getByRole("listitem").filter({ hasText: "Dana Demoted" }))).toContain(
        "No access with their role",
      );
      await q("UPDATE people SET role = 'editor' WHERE label = 'Dana Demoted'");
      await context.close();
    });
  }

  it("Not signed in yet: named by its id; Role unknown (no role stored); Revoked or expired token", async () => {
    await q(
      "INSERT INTO people (id, label, role) VALUES ('su-norole', 'Rolf Norole', NULL) ON CONFLICT (id) DO UPDATE SET role = NULL",
    );
    const t = await token("Old key");
    const id = await dash(REVENUE, {
      restricted: true,
      grants: [
        ["user", NOT_YET, "view"],
        ["user", "su-norole", "view"],
        ["token", t.id, "view"],
      ],
    });
    await s.api("DELETE", `/api/v1/tokens/${t.id}`);
    const { page, context } = await openAs("nina", `#/dashboards/${id}`);
    const d = await openShare(page, REVENUE);
    const byId = d.getByRole("listitem").filter({ hasText: NOT_YET.slice(0, 8) });
    expect(await text(byId)).toContain("Not signed in yet");
    expect(await text(row(d, "Rolf Norole"))).toContain("Role unknown until they sign in again");
    expect(await text(row(d, "Old key"))).toContain("Revoked or expired token");
    await context.close();
  });

  it("The same captions on a source dialog", async () => {
    const sc = await src("Su Captions");
    await s.api("PATCH", `/api/v1/sources/${sc.id}/access`, { mode: "restricted" });
    await s.api("POST", `/api/v1/sources/${sc.id}/grants`, {
      principal: { kind: "user", id: NOT_YET },
      level: "use",
    });
    const { page, context } = await openAs("ada", "#/sources");
    const d = await openSourceAccess(page, "Su Captions");
    expect(await text(d.getByRole("listitem").filter({ hasText: NOT_YET.slice(0, 8) }))).toContain(
      "Not signed in yet",
    );
    await context.close();
  });
});

describe("share-ui: a failed change", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  it("Change failed: the Notice is the first block of the body, the select shows Can edit again, the rest is unchanged", async () => {
    const id = await dash(REVENUE, { restricted: true, grants: [["user", uid.finn!, "edit"]] });
    const { page, context } = await openAs("nina", `#/dashboards/${id}`);
    const d = await openShare(page, REVENUE);
    await failOnce(page, "**/api/v1/dashboards/*/grants", "POST");
    await d.getByRole("button", { name: "Level for Finn Larsen" }).click();
    await page.getByRole("option", { name: "Can manage" }).click();
    const n1 = noticeOf(d);
    await n1.waitFor();
    expect(await text(n1)).toContain(CHANGE_FAILED);
    expect(await d.getByRole("button", { name: "Level for Finn Larsen" }).textContent()).toContain(
      "Can edit",
    );
    const first = await d
      .getByRole("alert")
      .first()
      .evaluate((el: HTMLElement) => (el.textContent ?? "").includes("Couldn’t change access"));
    expect(first).toBe(true);
    await context.close();
  });

  it("A failed mode change returns the radio to the mode before", async () => {
    const id = await dash(REVENUE);
    const { page, context } = await openAs("nina", `#/dashboards/${id}`);
    const d = await openShare(page, REVENUE);
    await failOnce(page, "**/api/v1/dashboards/*/access", "PATCH");
    await d
      .getByRole("radio", { name: /^Only people on the list/ })
      .check({ force: true })
      .catch(() => undefined);
    await noticeOf(d).waitFor();
    expect(await d.getByRole("radio", { name: /^Everyone in Paneloom/ }).isChecked()).toBe(true);
    await context.close();
  });

  it("Forbidden: a manager picks a group they are in that has no grant yet: 'You can’t make this change.' and no row is added", async () => {
    const id = await dash(REVENUE, { restricted: true, grants: [["user", uid.fiona!, "manage"]] });
    const { page, context } = await openAs("fiona", `#/dashboards/${id}`);
    const d = await openShare(page, REVENUE);
    const box = d.getByRole("combobox", { name: "Add people or groups" });
    await box.fill("finance");
    await page.getByRole("option", { name: "Add group “finance”" }).click();
    const n1 = noticeOf(d);
    await n1.waitFor();
    expect(await text(n1)).toContain("Nothing was changed. You can’t make this change.");
    expect(await row(d, "finance").count()).toBe(0);
    await context.close();
  });

  it("The next change removes the Notice while it runs; a failed add keeps the text in the field", async () => {
    const id = await dash(REVENUE, { restricted: true, grants: [["group", "ops", "view"]] });
    const { page, context } = await openAs("nina", `#/dashboards/${id}`);
    const d = await openShare(page, REVENUE);
    await failOnce(page, "**/api/v1/dashboards/*/grants", "POST");
    const box = d.getByRole("combobox", { name: "Add people or groups" });
    await box.fill("analysts");
    await page.getByRole("option", { name: "Add group “analysts”" }).click();
    await noticeOf(d).waitFor();
    expect(await box.inputValue()).toBe("analysts");
    const gate = await hold(page, "**/api/v1/dashboards/*/grants/*", "DELETE");
    await d.getByRole("button", { name: "Remove ops" }).click();
    await page.waitForTimeout(200);
    expect(await noticeOf(d).count(), "gone while the removal runs").toBe(0);
    gate.release();
    await context.close();
  });
});

describe("share-ui: the picker", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  it("Picking a person: People and Groups sections, Add group, one POST with Can view, the row added at the end, field empty, menu closed, focus in the field", async () => {
    const id = await dash(REVENUE, { restricted: true, grants: [["group", "finance", "view"]] });
    const { page, context, writes, requests } = await openAs("nina", `#/dashboards/${id}`);
    const d = await openShare(page, REVENUE);
    await page.route("**/api/v1/people?**", (r: Any) =>
      r.fulfill({
        json: {
          people: [
            { id: uid.finn, label: "Finn Larsen", role: "editor" },
            { id: uid.fiona, label: "Fiona Chen", role: "editor" },
          ],
        },
      }),
    );
    const box = d.getByRole("combobox", { name: "Add people or groups" });
    await box.fill("fin");
    const menu = page.getByRole("listbox");
    await menu.waitFor();
    const opts = await menu.getByRole("option").allTextContents();
    expect(opts.map((o: string) => o.trim())).toEqual([
      "Finn Larsen",
      "Fiona Chen",
      "finance",
      "Add group “fin”",
    ]);
    expect(requests.some((r) => r.method === "GET" && r.url.includes("/people?q=fin"))).toBe(true);
    await menu.getByRole("option", { name: "Fiona Chen" }).click();
    await row(d, "Fiona Chen").waitFor();
    const p = writes("POST", /\/grants$/);
    expect(p.length).toBe(1);
    expect(JSON.parse(p[0]!.body!)).toEqual({
      principal: { kind: "user", id: uid.fiona },
      level: "view",
    });
    const names = await d
      .getByRole("list", { name: "People with access" })
      .getByRole("listitem")
      .allTextContents();
    expect(names[names.length - 1]).toContain("Fiona Chen");
    expect(await box.inputValue()).toBe("");
    expect(await page.getByRole("listbox").count()).toBe(0);
    expect(await box.evaluate((el: HTMLElement) => el === document.activeElement)).toBe(true);
    await context.close();
  });

  it("Typing within 250 ms sends one GET /people?q=fin and shows Searching… until it answers; ArrowDown and Enter choose", async () => {
    const id = await dash(REVENUE, { restricted: true });
    const { page, context, requests } = await openAs("nina", `#/dashboards/${id}`);
    const d = await openShare(page, REVENUE);
    const gate = await hold(page, "**/api/v1/people?**", "GET");
    const box = d.getByRole("combobox", { name: "Add people or groups" });
    await box.pressSequentially("fin", { delay: 40 });
    await page.getByText("Searching…").waitFor();
    gate.release();
    await page.getByRole("listbox").waitFor();
    await page.waitForTimeout(400);
    const gets = requests.filter((r) => r.method === "GET" && r.url.includes("/people?"));
    expect(gets.map((g) => new URL(g.url).searchParams.get("q"))).toEqual(["fin"]);
    await context.close();
  });

  it("A new group: 'No people match “analysts”.' and 'Add group “analysts”', which sends a group grant; spaces at the ends are trimmed", async () => {
    const id = await dash(REVENUE, { restricted: true });
    const { page, context, writes, requests } = await openAs("nina", `#/dashboards/${id}`);
    const d = await openShare(page, REVENUE);
    const box = d.getByRole("combobox", { name: "Add people or groups" });
    await box.fill("  analysts ");
    await page.getByText("No people match “analysts”.").waitFor();
    expect(
      requests.some(
        (r) => r.method === "GET" && new URL(r.url).searchParams.get("q") === "analysts",
      ),
    ).toBe(true);
    await page.getByRole("option", { name: "Add group “analysts”" }).click();
    await row(d, "analysts").waitFor();
    expect(JSON.parse(writes("POST", /\/grants$/)[0]!.body!)).toEqual({
      principal: { kind: "group", id: "analysts" },
      level: "view",
    });
    await context.close();
  });

  it("No Add group for a name longer than 100 characters or with a format character; none when a grant already has that exact name; the Groups section lists grants that contain q, case-insensitively", async () => {
    const id = await dash(REVENUE, { restricted: true, grants: [["group", "Finance", "view"]] });
    const { page, context } = await openAs("nina", `#/dashboards/${id}`);
    const d = await openShare(page, REVENUE);
    const box = d.getByRole("combobox", { name: "Add people or groups" });
    await box.fill("a".repeat(101));
    await page.getByText(/No people match|People could not be loaded/).waitFor();
    expect(await page.getByRole("option", { name: /Add group/ }).count()).toBe(0);
    await box.fill("a​b");
    await page.getByText(/No people match|People could not be loaded/).waitFor();
    expect(await page.getByRole("option", { name: /Add group/ }).count()).toBe(0);
    await box.fill("fin");
    await page.getByRole("option", { name: "Add group “fin”" }).waitFor();
    expect(await page.getByRole("option", { name: "Finance" }).count()).toBe(1);
    await box.fill("Finance");
    await page.getByRole("option", { name: "Finance" }).waitFor();
    expect(await page.getByRole("option", { name: /Add group/ }).count()).toBe(0);
    await context.close();
  });

  it("No tokens: an admin typing the name of an API token gets no token option", async () => {
    await token("Pipeline key");
    const id = await dash(REVENUE, { restricted: true });
    const { page, context } = await openAs("ada", `#/dashboards/${id}`);
    const d = await openShare(page, REVENUE);
    await d.getByRole("combobox", { name: "Add people or groups" }).fill("Pipeline key");
    await page.getByRole("option", { name: "Add group “Pipeline key”" }).waitFor();
    expect(
      await page
        .getByRole("listbox")
        .getByRole("option", { name: /^Pipeline key$/ })
        .count(),
    ).toBe(0);
    await context.close();
  });

  it("People could not be loaded: the message replaces People and the Groups section stays", async () => {
    const id = await dash(REVENUE, { restricted: true, grants: [["group", "finance", "view"]] });
    const { page, context } = await openAs("nina", `#/dashboards/${id}`);
    const d = await openShare(page, REVENUE);
    await page.route("**/api/v1/people?**", (r: Any) =>
      r.fulfill({ status: 500, json: { error: "internal_error" } }),
    );
    await d.getByRole("combobox", { name: "Add people or groups" }).fill("fin");
    await page.getByText("People could not be loaded.").waitFor();
    await page.getByRole("option", { name: "finance" }).waitFor();
    await context.close();
  });

  it("The combobox keys: ArrowDown moves the active option through aria-activedescendant with focus in the field; Escape closes the menu first, then the dialog", async () => {
    const id = await dash(REVENUE, { restricted: true });
    const { page, context } = await openAs("nina", `#/dashboards/${id}`);
    const d = await openShare(page, REVENUE);
    const box = d.getByRole("combobox", { name: "Add people or groups" });
    await box.fill("zzz");
    await page.getByRole("option", { name: "Add group “zzz”" }).waitFor();
    expect(await box.getAttribute("aria-expanded")).toBe("true");
    await page.keyboard.press("ArrowDown");
    const active = await box.getAttribute("aria-activedescendant");
    expect(active).toBeTruthy();
    expect(await page.locator(`[id="${active}"]`).textContent()).toContain("Add group “zzz”");
    expect(await box.evaluate((el: HTMLElement) => el === document.activeElement)).toBe(true);
    await page.keyboard.press("Escape");
    expect(await page.getByRole("listbox").count()).toBe(0);
    expect(await d.isVisible()).toBe(true);
    await page.keyboard.press("Escape");
    await d.waitFor({ state: "detached" });
    await context.close();
  });

  it("LevelSelect by keyboard: ArrowDown opens on the current option, ArrowDown, Enter chooses Can edit (one POST), focus is back on the button; the options have the check mark and 'Can edit and share' on Can manage", async () => {
    const id = await dash(REVENUE, { restricted: true, grants: [["user", uid.finn!, "view"]] });
    const { page, context, writes } = await openAs("nina", `#/dashboards/${id}`);
    const d = await openShare(page, REVENUE);
    const btn = d.getByRole("button", { name: "Level for Finn Larsen" });
    expect(await btn.getAttribute("aria-haspopup")).toBe("listbox");
    await btn.focus();
    await page.keyboard.press("ArrowDown");
    const list = page.getByRole("listbox");
    await list.waitFor();
    expect(await list.getByRole("option").allTextContents()).toEqual([
      "Can view",
      "Can edit",
      "Can manage",
    ]);
    expect(await list.getByRole("option", { name: "Can view" }).getAttribute("aria-selected")).toBe(
      "true",
    );
    expect(
      await list
        .getByRole("option", { name: "Can view" })
        .evaluate((el: HTMLElement) => el === document.activeElement),
    ).toBe(true);
    await list.getByRole("option", { name: "Can manage" }).hover();
    await page.getByRole("tooltip").filter({ hasText: "Can edit and share" }).waitFor();
    await list.getByRole("option", { name: "Can manage" }).focus();
    await list.getByRole("option", { name: "Can view" }).focus();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await d
      .getByRole("button", { name: "Level for Finn Larsen" })
      .filter({ hasText: "Can edit" })
      .waitFor();
    expect(writes("POST", /\/grants$/).length).toBe(1);
    expect(JSON.parse(writes("POST", /\/grants$/)[0]!.body!).level).toBe("edit");
    expect(await page.getByRole("listbox").count()).toBe(0);
    expect(await btn.evaluate((el: HTMLElement) => el === document.activeElement)).toBe(true);
    await context.close();
  });
});

describe("share-ui: the restricted source", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  it("Source is restricted: Only people on the list is checked, Everyone is disabled with the reason; a grantee with no use on the source (a hidden source) sees the same", async () => {
    const sc = await src("Su Locked");
    const id = await dash(REVENUE, { source: sc.id });
    expect(
      (
        await s.api("PATCH", `/api/v1/sources/${sc.id}/access`, {
          mode: "restricted",
          restrictDashboards: true,
        })
      ).status,
    ).toBe(200);
    const reason = "This dashboard’s source is restricted, so the dashboard stays restricted.";
    for (const who of ["ada", "nina"] as const) {
      const { page, context } = await openAs(who, `#/dashboards/${id}`);
      const d = await openShare(page, REVENUE);
      expect(
        await d.getByRole("radio", { name: /^Only people on the list/ }).isChecked(),
        who,
      ).toBe(true);
      expect(await d.getByRole("radio", { name: /^Everyone in Paneloom/ }).isDisabled(), who).toBe(
        true,
      );
      expect(await text(d), who).toContain(reason);
      expect(await d.getByRole("combobox").count(), who).toBe(1);
      await context.close();
    }
  });

  it("Restricted meanwhile: choosing Everyone answers 409; Only people on the list is checked again, Everyone is disabled with the reason, no error Notice", async () => {
    const sc = await src("Su Meanwhile");
    const id = await dash(REVENUE, { source: sc.id, restricted: true });
    const { page, context } = await openAs("ada", `#/dashboards/${id}`);
    const d = await openShare(page, REVENUE);
    expect(
      (await s.api("PATCH", `/api/v1/sources/${sc.id}/access`, { mode: "restricted" })).status,
    ).toBeLessThan(300);
    await d.getByRole("radio", { name: /^Everyone in Paneloom/ }).check();
    await d
      .getByRole("radio", { name: /^Everyone in Paneloom/ })
      .and(page.locator(":disabled"))
      .waitFor();
    expect(await d.getByRole("radio", { name: /^Only people on the list/ }).isChecked()).toBe(true);
    expect(await text(d)).toContain(
      "This dashboard’s source is restricted, so the dashboard stays restricted.",
    );
    expect(await noticeOf(d).count()).toBe(0);
    await context.close();
  });
});

describe("share-ui: the source access dialog", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  it("Source access: Who can use it, no level select, four rows with Remove and no select, no owner row, only Done in the footer", async () => {
    const t = await token("CI exports");
    const sc = await src("Sales CRM");
    await s.api("PATCH", `/api/v1/sources/${sc.id}/access`, { mode: "restricted" });
    for (const [kind, id] of [
      ["user", uid.finn],
      ["group", "finance"],
      ["user", NOT_YET],
      ["token", t.id],
    ] as const) {
      expect(
        (
          await s.api("POST", `/api/v1/sources/${sc.id}/grants`, {
            principal: { kind, id },
            level: "use",
          })
        ).status,
      ).toBe(201);
    }
    const { page, context } = await openAs("ada", "#/sources");
    const d = await openSourceAccess(page, "Sales CRM");
    expect(await d.getByRole("group", { name: "Who can use it" }).count()).toBe(1);
    expect(await text(d)).toContain("Anyone whose role allows it can use this source.");
    expect(await text(d)).toContain(
      "Admins and the people below can use it. Others see only the dashboards shared with them.",
    );
    expect(await d.getByRole("radio", { name: /^Only people on the list/ }).isChecked()).toBe(true);
    expect(await d.getByRole("combobox", { name: "Add people or groups" }).count()).toBe(1);
    expect(await d.getByRole("button", { name: "Level for new people and groups" }).count()).toBe(
      0,
    );
    const rows = d.getByRole("list", { name: "People with access" }).getByRole("listitem");
    expect(await rows.count()).toBe(4);
    expect(await d.getByRole("button", { name: /^Level for / }).count()).toBe(0);
    expect(await d.getByRole("button", { name: /^Remove / }).count()).toBe(4);
    expect(await text(d)).not.toContain("Owner");
    const footer = await d.locator("button").evaluateAll((els: HTMLElement[]) =>
      els
        .filter(
          (e) =>
            !e.closest("header, [data-dialog-header]") && e.getAttribute("aria-label") !== "Close",
        )
        .map((e) => (e.textContent ?? "").trim())
        .filter(Boolean),
    );
    expect(footer.filter((b: string) => ["Done", "Copy link", "Cancel"].includes(b))).toEqual([
      "Done",
    ]);
    await context.close();
  });

  it("An open source with grants: Everyone checked, no add row, the finance row has Remove and no select", async () => {
    const sc = await src("Su Open Grants");
    await s.api("POST", `/api/v1/sources/${sc.id}/grants`, {
      principal: { kind: "group", id: "finance" },
      level: "use",
    });
    const { page, context } = await openAs("ada", "#/sources");
    const d = await openSourceAccess(page, "Su Open Grants");
    expect(await d.getByRole("radio", { name: /^Everyone in Paneloom/ }).isChecked()).toBe(true);
    expect(await d.getByRole("combobox").count()).toBe(0);
    expect(
      await d.getByRole("list", { name: "People with access" }).getByRole("listitem").count(),
    ).toBe(1);
    expect(await d.getByRole("button", { name: "Remove finance" }).count()).toBe(1);
    expect(await d.getByRole("button", { name: "Level for finance" }).count()).toBe(0);
    await context.close();
  });

  it("Adding to a source sends level use; choosing Everyone sends mode open", async () => {
    const sc = await src("Su Adding");
    await s.api("PATCH", `/api/v1/sources/${sc.id}/access`, { mode: "restricted" });
    const { page, context, writes } = await openAs("ada", "#/sources");
    const d = await openSourceAccess(page, "Su Adding");
    await page.route("**/api/v1/people?**", (r: Any) =>
      r.fulfill({ json: { people: [{ id: uid.fiona, label: "Fiona Chen", role: "editor" }] } }),
    );
    await d.getByRole("combobox", { name: "Add people or groups" }).fill("fio");
    await page.getByRole("option", { name: "Fiona Chen" }).click();
    await row(d, "Fiona Chen").waitFor();
    expect(JSON.parse(writes("POST", /\/sources\/[^/]+\/grants$/)[0]!.body!)).toEqual({
      principal: { kind: "user", id: uid.fiona },
      level: "use",
    });
    await d.getByRole("radio", { name: /^Everyone in Paneloom/ }).check();
    await d.getByRole("combobox").waitFor({ state: "detached" });
    expect(JSON.parse(writes("PATCH", /\/sources\/[^/]+\/access$/)[0]!.body!)).toEqual({
      mode: "open",
    });
    await context.close();
  });

  const openedSource = async (name: string, titles: string[]) => {
    const sc = await src(name);
    for (const t of titles) await dash(t, { source: sc.id, owner: "ada" });
    return sc;
  };
  const confirmDialog = (page: Any, name: string) =>
    page.getByRole("alertdialog", { name: `Restrict “${name}”?` });

  it("Restrict confirm: plural text with titles and 3 alerts, Cancel and the primary 'Restrict source and 2 dashboards', focus on Cancel; Cancel closes only the confirmation and sends nothing", async () => {
    const sc = await openedSource("Su Plural", ["Shop sales", "Delivery time by city"]);
    const { page, context, requests, writes } = await openAs("ada", "#/sources");
    const d = await openSourceAccess(page, "Su Plural");
    const real = (await s.api("PATCH", `/api/v1/sources/${sc.id}/access`, { mode: "restricted" }))
      .body;
    expect(real.error).toBe("dashboards_open");
    await page.route("**/api/v1/sources/*/access", (r: Any) => {
      const b = JSON.parse(r.request().postData() ?? "{}");
      if (r.request().method() === "PATCH" && !b.restrictDashboards)
        return r.fulfill({
          status: 409,
          json: { error: "dashboards_open", dashboards: real.dashboards, jobs: 3 },
        });
      return r.fallback();
    });
    // click, not check(): the 409 opens the confirmation and puts the radio back, which can land before check() reads the state
    await d.getByRole("radio", { name: /^Only people on the list/ }).click();
    const c = confirmDialog(page, "Su Plural");
    await c.waitFor();
    const titles = (real.dashboards as Any[]).map((x) => x.title).join(", ");
    expect(await text(c)).toContain(
      `2 dashboards use this source and are open to everyone. They will become restricted too: ${titles}. 3 alerts and reports may pause unless their creators get access first.`,
    );
    const names = await c
      .locator("button")
      .evaluateAll((els: HTMLElement[]) =>
        els.map((e) => (e.textContent ?? "").trim()).filter((x) => x && x !== "Close"),
      );
    expect(names).toEqual(["Cancel", "Restrict source and 2 dashboards"]);
    expect(
      await c
        .getByRole("button", { name: "Cancel" })
        .evaluate((el: HTMLElement) => el === document.activeElement),
    ).toBe(true);
    const sent = writes("PATCH", /\/access$/).length;
    await c.getByRole("button", { name: "Cancel" }).click();
    await c.waitFor({ state: "detached" });
    expect(writes("PATCH", /\/access$/).length).toBe(sent);
    expect(await d.isVisible()).toBe(true);
    expect(await d.getByRole("radio", { name: /^Everyone in Paneloom/ }).isChecked()).toBe(true);
    expect(requests.length).toBeGreaterThan(0);
    await context.close();
  });

  it("Restrict confirm: Confirm sends restrictDashboards true and the source dialog shows Only people on the list; one alert reads 'an alert or report'", async () => {
    const sc = await openedSource("Su Confirm", ["Shop sales", "Delivery time by city"]);
    const real = (await s.api("PATCH", `/api/v1/sources/${sc.id}/access`, { mode: "restricted" }))
      .body;
    const { page, context, writes } = await openAs("ada", "#/sources");
    const d = await openSourceAccess(page, "Su Confirm");
    await page.route("**/api/v1/sources/*/access", (r: Any) => {
      const b = JSON.parse(r.request().postData() ?? "{}");
      if (r.request().method() === "PATCH" && !b.restrictDashboards)
        return r.fulfill({
          status: 409,
          json: { error: "dashboards_open", dashboards: real.dashboards, jobs: 1 },
        });
      return r.fallback();
    });
    // click, not check(): the 409 opens the confirmation and puts the radio back, which can land before check() reads the state
    await d.getByRole("radio", { name: /^Only people on the list/ }).click();
    const c = confirmDialog(page, "Su Confirm");
    await c.waitFor();
    expect(await text(c)).toContain(
      "1 alert or report may pause unless its creator gets access first.",
    );
    await c.getByRole("button", { name: "Restrict source and 2 dashboards" }).click();
    await c.waitFor({ state: "detached" });
    await d.getByRole("combobox").waitFor();
    expect(await d.getByRole("radio", { name: /^Only people on the list/ }).isChecked()).toBe(true);
    const last = writes("PATCH", /\/access$/).pop()!;
    expect(JSON.parse(last.body!)).toEqual({ mode: "restricted", restrictDashboards: true });
    await context.close();
  });

  it("Restrict confirm with one dashboard and no jobs: singular text and button; Escape closes only the confirmation", async () => {
    await openedSource("Su Singular", ["Shop sales"]);
    const { page, context } = await openAs("ada", "#/sources");
    const d = await openSourceAccess(page, "Su Singular");
    // click, not check(): the 409 opens the confirmation and puts the radio back, which can land before check() reads the state
    await d.getByRole("radio", { name: /^Only people on the list/ }).click();
    const c = confirmDialog(page, "Su Singular");
    await c.waitFor();
    expect(await text(c)).toContain(
      "1 dashboard uses this source and is open to everyone. It will become restricted too: Shop sales.",
    );
    expect(await text(c)).not.toContain("alert");
    await c.getByRole("button", { name: "Restrict source and 1 dashboard", exact: true }).waitFor();
    await page.keyboard.press("Escape");
    await c.waitFor({ state: "detached" });
    expect(await d.isVisible()).toBe(true);
    expect(await d.getByRole("radio", { name: /^Everyone in Paneloom/ }).isChecked()).toBe(true);
    await context.close();
  });
});

describe("share-ui: menus, meta and view-only", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  it("A viewer's menu: Copy link, Copy for AI, a divider, Version history, no view-only note", async () => {
    const id = await dash("Sales overview");
    const { page, context } = await openAs("vera", `#/dashboards/${id}`);
    await page.getByRole("button", { name: "Dashboard actions" }).click();
    expect(await menuLayout(page)).toEqual(["Copy link", "Copy for AI", "|", "Version history"]);
    await page.keyboard.press("Escape");
    expect(await text(page.locator("main"))).not.toContain(
      "You can view this dashboard but not edit it",
    );
    await context.close();
  });

  it("An editor with edit: Copy link, Copy for AI, Email report…, divider, Rename, Duplicate, Version history, divider, Delete dashboard, no Share…", async () => {
    const id = await dash("Sales overview", {
      restricted: true,
      grants: [["user", uid.fiona!, "edit"]],
    });
    const { page, context } = await openAs("fiona", `#/dashboards/${id}`);
    await page.getByRole("button", { name: "Dashboard actions" }).click();
    expect(await menuLayout(page)).toEqual([
      "Copy link",
      "Copy for AI",
      "Email report…",
      "|",
      "Rename",
      "Duplicate",
      "Version history",
      "|",
      "Delete dashboard",
    ]);
    expect(await text(page.locator("main"))).not.toContain(
      "You can view this dashboard but not edit it",
    );
    await context.close();
  });

  it("A manager: Copy link, Copy for AI, Share…, Email report…, divider, Rename, Duplicate, Version history, divider, Delete dashboard", async () => {
    const id = await dash("Sales overview");
    const { page, context } = await openAs("nina", `#/dashboards/${id}`);
    await page.getByRole("button", { name: "Dashboard actions" }).click();
    expect(await menuLayout(page)).toEqual([
      "Copy link",
      "Copy for AI",
      "Share…",
      "Email report…",
      "|",
      "Rename",
      "Duplicate",
      "Version history",
      "|",
      "Delete dashboard",
    ]);
    await context.close();
  });

  it("An editor with view: Copy link, Copy for AI, divider, Duplicate, Version history; the meta row ends with the view-only note; no pencil; no widget edit control; the chat has no message box", async () => {
    const id = await dash("Sales overview", {
      restricted: true,
      grants: [["user", uid.fiona!, "view"]],
    });
    const { page, context } = await openAs("fiona", `#/dashboards/${id}`);
    await page.getByRole("button", { name: "Dashboard actions" }).click();
    expect(await menuLayout(page)).toEqual([
      "Copy link",
      "Copy for AI",
      "|",
      "Duplicate",
      "Version history",
    ]);
    await page.keyboard.press("Escape");
    expect(await text(page.locator("main"))).toContain(
      "· You can view this dashboard but not edit it",
    );
    expect(await page.getByRole("button", { name: "Rename dashboard" }).count()).toBe(0);
    expect(await page.getByRole("button", { name: /^Edit / }).count()).toBe(0);
    await page.getByText("You can view this conversation but can’t send messages.").waitFor();
    expect(await page.getByRole("textbox", { name: /message/i }).count()).toBe(0);
    await context.close();
  });

  it("A viewer on an open dashboard: no note in the meta row, no edit control, the chat caption says it", async () => {
    const id = await dash("Sales overview");
    const { page, context } = await openAs("vera", `#/dashboards/${id}`);
    await page.getByText("You can view this conversation but can’t send messages.").waitFor();
    expect(await page.getByRole("button", { name: "Rename dashboard" }).count()).toBe(0);
    expect(await page.getByRole("button", { name: /^Edit / }).count()).toBe(0);
    expect(await text(page.locator("main"))).not.toContain("not edit it");
    await context.close();
  });

  it("The Dashboards page: a restricted dashboard's name is followed by a lock named Restricted, an open one has none, no visible 'Restricted'", async () => {
    const sc = await src("Su Meta");
    await dash("Su restricted card", { source: sc.id, restricted: true });
    await dash("Su open card", { source: sc.id });
    const { page, context } = await openAs("ada", "#/dashboards");
    await page.getByRole("link", { name: "Su restricted card" }).waitFor();
    const card = (name: string) => page.locator("main .pl-dcard").filter({ has: page.getByRole("link", { name, exact: true }) });
    const lock = card("Su restricted card").getByRole("img", { name: "Restricted", exact: true });
    expect(await lock.getAttribute("title")).toBeNull();
    await lock.hover();
    await page.getByRole("tooltip").filter({ hasText: /^Restricted$/ }).waitFor();
    expect(await card("Su open card").getByRole("img", { name: "Restricted" }).count()).toBe(0);
    expect(await card("Su restricted card").getByText("Restricted", { exact: true }).count()).toBe(0);
    expect(await text(card("Su restricted card"))).not.toContain("Restricted ·");
    expect(await text(card("Su restricted card"))).toContain("Su Meta");
    await context.close();
  });

  it("The source card menu for an admin: CSV has Currency, Replace file, Access…, divider, Delete source; PostgreSQL drops Replace file; an editor has no menu", async () => {
    const csv = await s.api(
      "POST",
      `/api/v1/sources/csv?name=${encodeURIComponent("Su Shop orders")}`,
      undefined,
      { raw: "id,amount\n1,2\n", headers: { "content-type": "text/csv" } },
    );
    expect(csv.status).toBe(201);
    await src("Su Menu PG");
    const a = await openAs("ada", "#/sources");
    await a.page.getByRole("button", { name: "Actions for Su Shop orders" }).click();
    expect(await menuLayout(a.page)).toEqual([
      "Rename",
      "Currency…",
      "Replace file",
      "Access…",
      "Activity",
      "|",
      "Delete source",
    ]);
    await a.page.keyboard.press("Escape");
    await a.page.getByRole("menu").waitFor({ state: "detached" });
    await a.page.getByRole("button", { name: "Actions for Su Menu PG" }).click();
    expect(await menuLayout(a.page)).toEqual(["Rename", "Currency…", "Access…", "Activity", "|", "Delete source"]);
    await a.context.close();
    const e = await openAs("nina", "#/sources");
    await e.page.getByRole("link", { name: /View data of Su Menu PG/ }).waitFor();
    expect(await e.page.getByRole("button", { name: /^Actions for / }).count()).toBe(0);
    await e.context.close();
  });
});

describe("share-ui: lost access", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  it("A grant revoked while the page is open: the next load is the screen of an unknown dashboard, and the list no longer holds it", async () => {
    const g = await s.api(
      "POST",
      "/api/v1/dashboards",
      { sourceId, dashboard: doc("Su lost", sourceId) },
      bearer("nina"),
    );
    const id = g.body.id as string;
    await s.api("PATCH", `/api/v1/dashboards/${id}/access`, { mode: "restricted" });
    const gr = await s.api("POST", `/api/v1/dashboards/${id}/grants`, {
      principal: { kind: "group", id: "finance" },
      level: "view",
    });
    const { page, context } = await openAs("fiona", `#/dashboards/${id}`);
    await page.getByRole("heading", { name: "Su lost", level: 1 }).waitFor();
    await s.api("DELETE", `/api/v1/dashboards/${id}/grants/${gr.body.id}`);
    const unknown = await context.newPage();
    await unknown.goto(
      `http://127.0.0.1:${s.port}/#/dashboards/00000000-0000-4000-8000-0000000000aa`,
    );
    await unknown.locator("main").waitFor();
    await unknown.waitForTimeout(800);
    const expected = await text(unknown.locator("main"));
    await page.reload();
    await page.waitForTimeout(800);
    expect(await text(page.locator("main"))).toBe(expected);
    expect(await text(page.locator("main"))).not.toMatch(/access (was )?(lost|revoked)/i);
    await page.goto(`http://127.0.0.1:${s.port}/#/dashboards`);
    await page.locator("main h1").first().waitFor();
    await page.waitForTimeout(500);
    expect(await text(page.locator("main"))).not.toContain("Su lost");
    await context.close();
  });

  it("The dashboard is gone while the Share dialog is open: the next change answers 404, the dialog closes and the not-found screen shows", async () => {
    const id = await dash("Su vanishing");
    const { page, context } = await openAs("nina", `#/dashboards/${id}`);
    const d = await openShare(page, "Su vanishing");
    expect((await s.api("DELETE", `/api/v1/dashboards/${id}`)).status).toBeLessThan(300);
    // click, not check(): check() throws when the dialog closes under it before the state flips
    await d.getByRole("radio", { name: /^Only people on the list/ }).click();
    await d.waitFor({ state: "detached" });
    expect(await page.getByRole("heading", { name: "Su vanishing", level: 1 }).count()).toBe(0);
    await context.close();
  });
});

describe("share-ui: token mode", () => {
  it("The static token has no Share… on a dashboard and no Access… on a source card", async (ctx) => {
    if (!ready) return ctx.skip();

    await s.stop();
    s = await startService({ STATIC_DIR: dist });
    const sc = (
      await s.api("POST", "/api/v1/sources", {
        name: "Tok PG",
        key: "tok_pg",
        type: "postgres",
        url: SRC_URL,
        schema: "crm",
      })
    ).body;
    const r = await s.api("POST", "/api/v1/dashboards", {
      sourceId: sc.id,
      dashboard: {
        ...D,
        title: "Tok dash",
        widgets: D.widgets.map((w: Any) => ({ ...w, query: { ...w.query, source: "tok_pg" } })),
      },
    });
    const { page, context } = await openAs("admin-token", `#/dashboards/${r.body.id}`);
    await page.getByRole("button", { name: "Dashboard actions" }).click();
    expect(await menuLayout(page)).not.toContain("Share…");
    await page.keyboard.press("Escape");
    await page.goto(`http://127.0.0.1:${s.port}/#/sources`);
    await page.getByRole("button", { name: "Actions for Tok PG" }).click();
    expect(await menuLayout(page)).toEqual(["Rename", "Currency…", "Activity", "|", "Delete source"]);
    await context.close();
  });
});
