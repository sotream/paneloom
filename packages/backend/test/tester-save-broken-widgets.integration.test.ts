/* eslint-disable @typescript-eslint/no-explicit-any -- loose JSON bodies */
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, createFixtures, crmBody, D, startService, TOKEN, type Service } from "./api-harness.js";
import { withClient } from "./helpers.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box tests of change save-with-preexisting-widget-issues (dashboards-api delta: "A save is checked without the hidden columns").
 * Two ways a column is gone: `email` is hidden by Settings, `region` is dropped from the source after the dashboard was stored.
 */
let svc: Service;
let sourceId = "";
const clone = <T>(v: T): T => structuredClone(v);
const W = (D as unknown as { widgets: any[] }).widgets;

const table = (id: string, field: string, row: number, col = 0, extra: Record<string, unknown> = {}) => {
  const w = clone(W[3]);
  return {
    ...w,
    id,
    props: { title: id, columns: [{ field, label: field, type: "text", priority: 1 }] },
    query: { ...w.query, measures: [], dimensions: [{ field, alias: field }], filters: [], orderBy: [], limit: 100 },
    layout: { col, row, w: 6, h: 4 },
    ...extra,
  };
};
const HIDDEN = table("broken-hidden", "email", 1, 0);
const DROPPED = table("broken-dropped", "region", 1, 6);
const HEALTHY = table("healthy", "stage", 5, 0);
const FILTER = { id: "stage-filter", component: "Filter", props: { label: "Stage", control: "select", targets: ["broken-hidden", "healthy"] }, confidence: 0.9, layout: { col: 0, row: 0, w: 3, h: 1 }, query: { ...clone(W[3].query), measures: [], dimensions: [{ field: "stage", alias: "stage" }], filters: [], orderBy: [], limit: 50 } };

const settings = (redactColumns: string[]) => svc.api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns });
const heal = async () => {
  await admin("ALTER TABLE crm.leads ADD COLUMN IF NOT EXISTS region text", "pa_src");
  expect((await settings([])).status).toBe(200);
};
const breakColumns = async () => {
  await admin("ALTER TABLE crm.leads DROP COLUMN IF EXISTS region", "pa_src");
  expect((await settings(["email"])).status).toBe(200);
};

let n = 0;
/** Stored while every column exists, then the columns go away. */
async function broken(widgets: any[] = [HIDDEN, DROPPED, HEALTHY]) {
  await heal();
  const dashboard = { version: 2, title: `Broken ${++n}`, widgets: clone(widgets) };
  const r = await svc.api("POST", "/api/v1/dashboards", { sourceId, dashboard });
  expect(r.status, JSON.stringify(r.body).slice(0, 600)).toBe(201);
  await breakColumns();
  return { id: r.body.id as string, dashboard };
}
const latest = async (id: string) => (await svc.api("GET", `/api/v1/dashboards/${id}`)).body;
const put = (id: string, dashboard: unknown, baseVersion = 1) => svc.api("PUT", `/api/v1/dashboards/${id}`, { baseVersion, dashboard });
const ok = async (id: string, dashboard: any, baseVersion = 1) => {
  const r = await put(id, dashboard, baseVersion);
  expect(r.status, JSON.stringify(r.body).slice(0, 600)).toBe(200);
  const now = await latest(id);
  expect(now.version).toBe(baseVersion + 1);
  return now;
};
const refused = async (id: string, dashboard: any, baseVersion = 1) => {
  const r = await put(id, dashboard, baseVersion);
  expect([r.status, r.body.error], JSON.stringify(r.body).slice(0, 600)).toEqual([422, "invalid_dashboard"]);
  expect((await latest(id)).version, "nothing stored").toBe(baseVersion);
  return r.body.issues as { code: string; path: string; widgetId?: string }[];
};
const run = (id: string, widgetId: string) => svc.api("POST", `/api/v1/dashboards/${id}/widgets/${widgetId}/run`);
const without = (d: any, ...ids: string[]) => ({ ...clone(d), widgets: clone(d).widgets.filter((w: any) => !ids.includes(w.id)) });
const changed = (d: any, id: string, f: (w: any) => void) => {
  const c = clone(d);
  f(c.widgets.find((w: any) => w.id === id));
  return c;
};

beforeAll(async () => {
  await createFixtures();
  await admin(
    `ALTER TABLE crm.leads ADD COLUMN email text, ADD COLUMN region text;
     UPDATE crm.leads SET email = 'person' || id || '@example.test';
     GRANT SELECT ON ALL TABLES IN SCHEMA crm TO pa_reader;`,
    "pa_src",
  );
  const dist = resolve(import.meta.dirname, "../../frontend/dist");
  svc = await startService(existsSync(dist) ? { STATIC_DIR: dist } : {});
  sourceId = (await svc.api("POST", "/api/v1/sources", crmBody)).body.id;
}, 180_000);
afterAll(async () => {
  await svc?.stop();
});

describe("the three scenarios", () => {
  it("a hand save over a hidden column: POST 422 unknown_column", async () => {
    await breakColumns();
    for (const w of [HIDDEN, DROPPED]) {
      const r = await svc.api("POST", "/api/v1/dashboards", { sourceId, dashboard: { version: 2, title: "p", widgets: [w] } });
      expect([r.status, r.body.error]).toEqual([422, "invalid_dashboard"]);
      expect(r.body.issues.map((i: any) => i.code)).toContain("unknown_column");
    }
  });

  for (const gone of ["broken-hidden", "broken-dropped", "healthy"])
    it(`removing ${gone} of two broken and one healthy: 200, new version`, async () => {
      const { id, dashboard } = await broken();
      const now = await ok(id, without(dashboard, gone));
      expect(now.dashboard.widgets.map((w: any) => w.id)).toEqual(without(dashboard, gone).widgets.map((w: any) => w.id));
    });

  it("a changed title of a broken widget: 422, the issues point at that widget", async () => {
    const { id, dashboard } = await broken();
    for (const target of ["broken-hidden", "broken-dropped"]) {
      const issues = await refused(id, changed(dashboard, target, (w) => (w.props.title = "New")));
      // the answer may also list the other broken widget's issues; the scenario only asks that the changed one is named
      expect(issues.map((i) => i.widgetId)).toContain(target);
      expect(issues.map((i) => i.code)).toContain("unknown_column");
    }
  });
});

describe("adversarial", () => {
  it("a new widget over a hidden or dropped column is refused, also when it copies a broken one under a new id", async () => {
    const { id, dashboard } = await broken();
    for (const extra of [table("new-hidden", "email", 9), table("new-dropped", "region", 9), { ...clone(HIDDEN), id: "copy", layout: { col: 0, row: 9, w: 6, h: 4 } }]) {
      const issues = await refused(id, { ...dashboard, widgets: [...dashboard.widgets, extra] });
      expect(issues.map((i) => i.widgetId)).toContain(extra.id);
    }
  });

  it("a healthy widget changed to read a gone column is refused", async () => {
    const { id, dashboard } = await broken();
    await refused(id, changed(dashboard, "healthy", (w) => Object.assign(w, table("healthy", "email", 5))));
  });

  it("a broken widget whose query, assumptions or confidence changes is refused", async () => {
    const { id, dashboard } = await broken();
    await refused(id, changed(dashboard, "broken-hidden", (w) => (w.query.limit = 99)));
    await refused(id, changed(dashboard, "broken-hidden", (w) => (w.assumptions = ["x"])));
    await refused(id, changed(dashboard, "broken-hidden", (w) => (w.confidence = 0.5)));
  });

  it("ids swapped between two broken widgets, renamed, or given to another: refused", async () => {
    const { id, dashboard } = await broken();
    const swap = clone(dashboard);
    [swap.widgets[0].id, swap.widgets[1].id] = [swap.widgets[1].id, swap.widgets[0].id];
    await refused(id, swap);
    await refused(id, changed(dashboard, "broken-hidden", (w) => (w.id = "renamed")));
    await refused(id, changed(without(dashboard, "healthy"), "broken-hidden", (w) => (w.id = "healthy")));
  });

  it("an exact duplicate of a broken widget (same id) is refused", async () => {
    const { id, dashboard } = await broken();
    await refused(id, { ...dashboard, widgets: [...dashboard.widgets, { ...clone(HIDDEN), layout: { col: 0, row: 9, w: 6, h: 4 } }] });
    await refused(id, { ...dashboard, widgets: [...dashboard.widgets, clone(HIDDEN)] });
  });

  it("layout only, widget order or key order: 200", async () => {
    const { id, dashboard } = await broken();
    const moved = changed(dashboard, "broken-hidden", (w) => (w.layout = { col: 0, row: 12, w: 8, h: 5 }));
    await ok(id, moved);
    const reordered = { ...moved, widgets: clone(moved).widgets.reverse().map((w: any) => Object.fromEntries(Object.entries(w).reverse())) };
    await ok(id, reordered, 2);
    await ok(id, { ...reordered, title: "Renamed" }, 3);
  });

  it("layout of a broken widget is still checked: overlap and out of bounds are refused", async () => {
    const { id, dashboard } = await broken();
    await refused(id, changed(dashboard, "broken-dropped", (w) => (w.layout = { col: 0, row: 5, w: 6, h: 4 })));
    await refused(id, changed(dashboard, "broken-dropped", (w) => (w.layout = { col: 10, row: 1, w: 6, h: 4 })));
    await refused(id, changed(dashboard, "broken-dropped", (w) => (w.layout = { col: 6, row: 1, w: 1, h: 1 })));
  });

  it("an unchanged Filter left with a dangling target is refused (all else is checked)", async () => {
    const { id, dashboard } = await broken([FILTER, HIDDEN, DROPPED, HEALTHY]);
    const issues = await refused(id, without(dashboard, "broken-hidden"));
    expect(issues.map((i) => i.code)).toContain("invalid_target");
  });

  it("an unchanged Filter pushed below a moved target is refused", async () => {
    const { id, dashboard } = await broken([{ ...FILTER, layout: { col: 0, row: 1, w: 3, h: 1 } }, { ...HIDDEN, layout: { col: 6, row: 1, w: 6, h: 4 } }, { ...HEALTHY, layout: { col: 0, row: 5, w: 6, h: 4 } }]);
    await refused(id, changed(dashboard, "broken-hidden", (w) => (w.layout = { col: 6, row: 0, w: 6, h: 4 })));
  });

  it("the previous version is what counts: after the widget is fixed, putting the broken one back is refused", async () => {
    const { id, dashboard } = await broken();
    const fixed = changed(dashboard, "broken-hidden", (w) => Object.assign(w, table("broken-hidden", "name", 1)));
    await ok(id, fixed);
    await refused(id, dashboard, 2);
  });

  it("after a save, a run of a broken widget is still refused and reads nothing", async () => {
    const { id, dashboard } = await broken();
    await ok(id, without(dashboard, "healthy"));
    for (const w of ["broken-hidden", "broken-dropped"]) {
      const r = await run(id, w);
      expect(r.status).toBe(422);
      expect(JSON.stringify(r.body)).not.toContain("example.test");
    }
  });

  it("spellings and value rules naming the gone column: the unchanged widget saves, a new one is refused", async () => {
    const spelled = table("spelled", "stage", 9, 0, { assumptions: ["emails are merged"], spellings: [{ assumption: 0, column: "email" }] });
    const { id, dashboard } = await broken([HIDDEN, spelled, HEALTHY]);
    await withClient((c) =>
      c.query("INSERT INTO value_rules (source_id, kind, table_name, column_name, name, \"values\", actor_id, actor_kind, actor_label) VALUES ($1, 'merge', 'leads', 'region', 'North', '[\"north\",\"North\"]', 'static', 'static', 'static token')", [sourceId]),
    );
    const now = await ok(id, without(dashboard, "broken-hidden"));
    expect(now.dashboard.widgets.find((w: any) => w.id === "spelled").spellings).toEqual(spelled.spellings);
    const runs = { spelled: (await run(id, "spelled")).status, healthy: (await run(id, "healthy")).status };
    console.log("runs with spellings/value rule over a gone column", runs);
    expect(runs.healthy).toBe(200);
    await refused(id, { ...now.dashboard, widgets: [...now.dashboard.widgets, { ...clone(spelled), id: "spelled-2", layout: { col: 6, row: 9, w: 6, h: 4 } }] }, 2);
    await refused(id, changed(now.dashboard, "spelled", (w) => (w.props.title = "New")), 2);
    await withClient((c) => c.query("DELETE FROM value_rules"));
  });
});

// task 2.1 in the app
describe("in the app", () => {
  it("a healthy widget is removed from a dashboard with two broken ones", async () => {
    const sb = pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules/playwright-core/index.mjs")).href;
    expect(existsSync(resolve(import.meta.dirname, "../../frontend/dist/index.html")), "frontend is built").toBe(true);
    const pw = await import(sb);
    const browser = await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
    try {
      const { id } = await broken();
      const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
      await signInWithToken(page, `http://127.0.0.1:${svc.port}`, TOKEN);
      await page.goto(`http://127.0.0.1:${svc.port}/#/dashboards/${id}`);
      await page.getByRole("button", { name: "Edit healthy", exact: true }).click();
      const insp = page.getByRole("complementary", { name: "healthy" });
      const tab = insp.getByRole("tab", { name: "Edit", exact: true });
      if ((await tab.getAttribute("aria-selected")) !== "true") await tab.click();
      await insp.getByRole("button", { name: "Remove widget", exact: true }).click();
      const saved = page.waitForResponse((r: any) => r.request().method() === "PUT" && r.url().endsWith(`/dashboards/${id}`), { timeout: 15_000 });
      await page.getByRole("alertdialog").getByRole("button", { name: "Remove widget", exact: true }).click();
      expect((await saved).status()).toBe(200);
      await page.getByRole("group", { name: "healthy", exact: true }).waitFor({ state: "detached" });
      await page.reload();
      await page.getByRole("group", { name: "broken-hidden", exact: true }).waitFor();
      expect(await page.getByRole("group", { name: "healthy", exact: true }).count()).toBe(0);
      expect((await latest(id)).version).toBe(2);
    } finally {
      await browser.close();
    }
  });
});
