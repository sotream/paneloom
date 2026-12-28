import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, createFixtures, json, SRC_URL, startService, TOKEN, type Service } from "./api-harness.js";
import { withClient } from "./helpers.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box tests of openspec/changes/merge-values-on-rules-page (value-rules, source-screens, value-merge-chat), written from the delta specs
 * and docs/api.md only. The model is the harness's scripted fake (no billed call). Source tables are named `pt_mp*.t`.
 * The browser part skips (and says so) with no build or no browser (`A11Y_BROWSER`).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
const sb = (p: string) => pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules", p)).href;
const DROP = "DO $$ DECLARE s text; BEGIN FOR s IN SELECT nspname FROM pg_namespace WHERE nspname ~ '^pt_mp[0-9]*$' LOOP EXECUTE format('DROP SCHEMA %I CASCADE', s); END LOOP; END $$;";
let svc: Service;
let browser: Any;
let editor = "";
let viewer = "";
const rep = (v: string, n: number): string[] => Array.from({ length: n }, () => v);
const CHANNELS = [...rep("email", 10), ...rep("Email", 3), ...rep("in_app", 6), ...rep("In_app", 2), ...rep("phone", 4), ...rep("sms", 2)];
const api = (m: string, p: string, b?: unknown, token?: string) => svc.api(m, p, b, token ? { token } : {});

beforeAll(async () => {
  await createFixtures();
  await admin(DROP, "pa_src");
  svc = await startService(existsSync(resolve(dist, "index.html")) ? { STATIC_DIR: dist } : {});
  editor = (await api("POST", "/api/v1/tokens", { name: "mp-ed", role: "editor" })).body.token;
  viewer = (await api("POST", "/api/v1/tokens", { name: "mp-vi", role: "viewer" })).body.token;
  try {
    const pw = await import(sb("playwright-core/index.mjs"));
    if (existsSync(resolve(dist, "index.html"))) browser = await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
  } catch (e) {
    console.warn(`tester-value-merge-page: browser part skipped (${String(e).split("\n")[0]})`);
  }
}, 180_000);
afterAll(async () => {
  await browser?.close();
  await svc?.stop();
  await admin(DROP, "pa_src");
});

/* ---------- data ---------- */
let n = 0;
type World = { schema: string; src: string; dash: string; key: string };
const bar = (key: string) => ({
  id: "by-channel", component: "BarChart", props: { title: "By channel" }, confidence: 0.9, layout: { col: 0, row: 0, w: 6, h: 3 },
  query: { source: key, table: "t", measures: [{ agg: "count", alias: "n" }], dimensions: [{ field: "channel", alias: "channel" }], filters: [], orderBy: [{ by: "n", dir: "desc" }], limit: 50 },
});
const dashboard = async (src: string, key: string, title: string) => {
  const d = await api("POST", "/api/v1/dashboards", { sourceId: src, dashboard: { version: 2, title, widgets: [bar(key)] } });
  expect(d.status, JSON.stringify(d.body).slice(0, 300)).toBe(201);
  return d.body.id as string;
};
async function world(values: string[] = CHANNELS, dashboards = 1): Promise<World> {
  const schema = `pt_mp${++n}`;
  const key = `pt_mp_${schema}`;
  await admin(`CREATE SCHEMA ${schema}; CREATE TABLE ${schema}.t (id serial PRIMARY KEY, channel text);
    INSERT INTO ${schema}.t (channel) VALUES ${values.map((v) => `('${v}')`).join(",")}; GRANT USAGE ON SCHEMA ${schema} TO pa_reader; GRANT SELECT ON ${schema}.t TO pa_reader;`, "pa_src");
  const s = await api("POST", "/api/v1/sources", { name: "Shop orders", key, type: "postgres", url: SRC_URL, schema });
  expect(s.status, JSON.stringify(s.body).slice(0, 300)).toBe(201);
  let dash = "";
  for (let i = 0; i < dashboards; i++) {
    const id = await dashboard(s.body.id, key, `Board ${i}`);
    dash ||= id;
  }
  return { schema, src: s.body.id, dash, key };
}
const chat = async (w: World, message: string) => {
  svc.script([json({ outcome: "message", text: "Fine." })] as never);
  const version = (await api("GET", `/api/v1/dashboards/${w.dash}`)).body.version;
  const r = await api("POST", `/api/v1/dashboards/${w.dash}/chat`, { message, baseVersion: version });
  expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
  return ((await api("GET", `/api/v1/dashboards/${w.dash}/chat`)).body.messages as Any[]).filter((m) => m.outcome === "propose_merge").at(-1);
};
const pick = async (w: World, messageId: string, action = "merge") => {
  const r = await api("POST", `/api/v1/dashboards/${w.dash}/chat/finding`, { messageId, action });
  expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
  return r.body;
};
const hand = async (w: World, text: string) => pick(w, (await chat(w, text)).id);
const base = (w: World) => `/api/v1/sources/${w.src}/value-rules`;
const rules = async (w: World) => (await api("GET", base(w))).body.rules as Any[];
const rule = async (w: World, name: string) => (await rules(w)).find((r) => r.name === name);
/** The rules `email` (email, Email; 13 rows) and `in_app` (in_app, In_app; 8 rows), made by the chat. */
async function channels(values?: string[], dashboards?: number) {
  const w = await world(values, dashboards);
  await hand(w, "merge email and Email as email");
  await hand(w, "merge in_app and In_app as in_app");
  return { w, email: (await rule(w, "email")).id as string, inApp: (await rule(w, "in_app")).id as string };
}
const strings = (r: Any) => r.values.map((v: Any) => v.value).sort();
const shape = async (w: World) => (await rules(w)).map((r) => [r.id, r.name, strings(r)]).sort((a, b) => String(a[1]).localeCompare(String(b[1])));
const tally = async (w: World) => {
  const r = await api("POST", `/api/v1/dashboards/${w.dash}/widgets/by-channel/run`, {});
  return Object.fromEntries((r.body.rows as Any[]).map((x) => [String(x.channel), Number(x.n)]));
};
const version = async (w: World) => (await api("GET", `/api/v1/dashboards/${w.dash}`)).body.version as number;
const activity = async (w: World) => ((await api("GET", "/api/v1/runs?kind=settings&limit=200")).body.runs as Any[]).filter((r) => r.sourceId === w.src);
const sourceState = async (w: World) => {
  let out: unknown;
  const u = new URL(process.env.TEST_DATABASE_URL!);
  u.pathname = "/pa_src";
  const pg = (await import("pg")).default;
  const c = new pg.Client({ connectionString: u.toString() });
  await c.connect();
  try {
    out = [
      (await c.query(`SELECT md5(string_agg(t::text, ',' ORDER BY id)) AS h FROM ${w.schema}.t t`)).rows,
      (await c.query("SELECT table_name FROM information_schema.tables WHERE table_schema = $1 ORDER BY 1", [w.schema])).rows,
    ];
  } finally {
    await c.end();
  }
  return out;
};
const merge = (w: World, id: string, body: unknown, token?: string) => api("POST", `${base(w)}/${id}/merge`, body, token);
const unmerge = (w: World, id: string, token?: string) => api("POST", `${base(w)}/${id}/unmerge`, undefined, token);
const options = (w: World, id: string, token?: string) => api("GET", `${base(w)}/${id}/merge-options`, undefined, token);
const code = (r: { status: number; body: Any }) => [r.status, r.body?.error];

/* ---------- API ---------- */
describe("merge options", () => {
  it("every other rule and every raw value no rule holds, with rows, and the count of dashboards (hidden ones included, none named)", async () => {
    const { w, email, inApp } = await channels(CHANNELS, 2);
    const other = ((await api("GET", `/api/v1/dashboards?sourceId=${w.src}`)).body.dashboards as Any[]).find((d) => d.id !== w.dash)!.id;
    expect((await api("PATCH", `/api/v1/dashboards/${other}/access`, { mode: "restricted" })).status).toBe(200);
    expect((await api("GET", `/api/v1/dashboards/${other}`, undefined, editor)).status).toBe(404);
    const r = await options(w, inApp, editor);
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
    expect(r.body.dashboards).toBe(2);
    expect(JSON.stringify(r.body)).not.toContain("Board");
    expect(r.body.options.map((o: Any) => [o.ruleId ?? o.value, o.values.map((v: Any) => `${v.value} ${v.rows}`).sort()])).toEqual([
      [email, ["Email 3", "email 10"]],
      ["phone", ["phone 4"]],
      ["sms", ["sms 2"]],
    ]);
  });
  it("viewer 403, unknown rule 404", async () => {
    const { w, inApp } = await channels();
    expect(code(await options(w, inApp, viewer))).toEqual([403, "forbidden"]);
    expect(code(await options(w, "00000000-0000-4000-8000-000000000000"))).toEqual([404, "rule_not_found"]);
  });
  it("refuses as the name check does: hidden column, column over the caps, source unreachable", async () => {
    const { w, inApp } = await channels();
    expect((await api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: ["t.channel"] })).status).toBe(200);
    try {
      expect(code(await options(w, inApp))).toEqual([422, "column_hidden"]);
    } finally {
      await api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: [] });
    }
    await admin(`INSERT INTO ${w.schema}.t (channel) VALUES (repeat('a', 101))`, "pa_src");
    expect((await api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: ["pt_clean"] })).status).toBe(200);
    expect(code(await options(w, inApp))).toEqual([422, "column_too_large"]);
    await api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: [] });
    await admin("ALTER ROLE pa_reader NOLOGIN; SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE usename = 'pa_reader'", "pa_src");
    try {
      expect(code(await options(w, inApp))).toEqual([422, "source_unreachable"]);
    } finally {
      await admin("ALTER ROLE pa_reader LOGIN", "pa_src");
    }
  });
});

describe("merge and unmerge routes", () => {
  it("two rules become one; no dashboard version; one Activity row; canUndo and merged; unmerge restores both; the data source is not written", async () => {
    const { w, email, inApp } = await channels();
    const before = await shape(w);
    const source = await sourceState(w);
    const v = await version(w);
    const rows = (await activity(w)).length;
    const r = await merge(w, inApp, { with: [{ ruleId: email }], name: "email" }, editor);
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
    expect(r.body).toMatchObject({ id: inApp, name: "email" });
    expect(await shape(w)).toEqual([[inApp, "email", ["Email", "In_app", "email", "in_app"]]]);
    expect((await tally(w)).email).toBe(21);
    expect(await version(w)).toBe(v);
    const added = (await activity(w)).slice(0, (await activity(w)).length - rows);
    expect(added).toHaveLength(1);
    expect(added[0].text).toMatch(/^Value rule added: /);
    expect(added[0].dashboardId).toBeNull();
    expect(JSON.stringify(added[0])).not.toMatch(/in_app|In_app/);
    const one = (await rules(w))[0];
    expect(one.canUndo).toBe(true);
    expect(one.merged.map((m: Any) => m.values.map((x: Any) => `${x.value} ${x.rows}`).sort())).toEqual([["Email 3", "email 10"], ["In_app 2", "in_app 6"]]);

    const u = await unmerge(w, inApp, editor);
    expect(u.status, JSON.stringify(u.body).slice(0, 300)).toBe(200);
    expect(await shape(w)).toEqual(before);
    expect(await tally(w)).toMatchObject({ email: 13, in_app: 8 });
    expect((await activity(w))[0].text).toMatch(/^Value rule undone in “channel”/);
    expect((await rules(w)).map((x) => x.canUndo)).toEqual([false, false]);
    expect(code(await unmerge(w, inApp))).toEqual([409, "nothing_to_undo"]);
    expect(await version(w)).toBe(v);
    expect(await sourceState(w)).toEqual(source);
  });
  it("several values at once come apart together; earlier merges stay undoable in turn; a rename keeps the Undo", async () => {
    const { w, inApp } = await channels();
    const before = await shape(w);
    expect((await merge(w, inApp, { with: [{ value: "sms" }], name: "in_app" })).status).toBe(200);
    const middle = await shape(w);
    const email = (await rule(w, "email")).id;
    expect((await merge(w, inApp, { with: [{ ruleId: email }, { value: "phone" }], name: "email" })).status).toBe(200);
    expect(strings((await rules(w))[0])).toEqual(["Email", "In_app", "email", "in_app", "phone", "sms"]);
    expect((await rules(w))[0].merged).toHaveLength(4);
    expect((await api("PATCH", `${base(w)}/${inApp}`, { name: "Messages" })).status).toBe(200);
    expect((await rules(w))[0].canUndo).toBe(true);
    expect((await unmerge(w, inApp)).status).toBe(200);
    expect(await shape(w)).toEqual(middle);
    expect((await rule(w, "in_app")).canUndo).toBe(true);
    expect((await unmerge(w, inApp)).status).toBe(200);
    expect(await shape(w)).toEqual(before);
  });
  it("refusals change nothing: a third value's name, a gone option, over 100 spellings, an empty list, a viewer", async () => {
    const { w, email, inApp } = await channels();
    const before = await shape(w);
    const rows = (await activity(w)).length;
    const taken = await merge(w, inApp, { with: [{ ruleId: email }], name: " Phone " });
    expect(code(taken)).toEqual([409, "name_taken"]);
    expect(code(await merge(w, inApp, { with: [{ ruleId: "00000000-0000-4000-8000-000000000000" }], name: "in_app" }))).toEqual([409, "finding_decided"]);
    expect(code(await merge(w, inApp, { with: [{ ruleId: email }, { value: "no such value" }], name: "in_app" }))).toEqual([409, "finding_decided"]);
    expect(code(await merge(w, inApp, { with: [{ value: "Email" }], name: "in_app" }))).toEqual([409, "finding_decided"]); // held by a rule: not a raw option
    expect(code(await merge(w, inApp, { with: [], name: "in_app" }))).toEqual([400, "invalid_request"]);
    expect(code(await merge(w, inApp, { with: [{ ruleId: email }], name: "email" }, viewer))).toEqual([403, "forbidden"]);
    expect(code(await unmerge(w, inApp, viewer))).toEqual([403, "forbidden"]);
    expect(await shape(w)).toEqual(before);
    await withClient((c) => c.query('UPDATE value_rules SET "values" = $1 WHERE id = $2', [JSON.stringify(Array.from({ length: 100 }, (_, i) => `v${i}`)), email]));
    expect(code(await merge(w, inApp, { with: [{ ruleId: email }], name: "in_app" }))).toEqual([422, "limit_reached"]);
    expect(await rules(w)).toHaveLength(2);
    expect((await activity(w)).length).toBe(rows);
  });
  it("the chat adding a spelling ends the Undo and the merged list", async () => {
    const { w, email, inApp } = await channels();
    expect((await merge(w, inApp, { with: [{ ruleId: email }], name: "email" })).status).toBe(200);
    await admin(`INSERT INTO ${w.schema}.t (channel) VALUES ('Email ')`, "pa_src");
    for (const redactColumns of [["pt_clean"], []]) await api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns });
    const f = await chat(w, "sort by amount");
    expect(f, "a finding for the new spelling").toBeDefined();
    await pick(w, f.id, "add");
    const one = (await rules(w))[0];
    expect(strings(one)).toContain("Email ");
    expect(one.canUndo).toBe(false);
    expect(one.merged ?? []).toEqual([]);
    expect(code(await unmerge(w, inApp))).toEqual([409, "nothing_to_undo"]);
  });
});

describe("a merge by hand takes the whole merged value", () => {
  it("“merge in_app and email” lists four spellings and leaves one rule; Undo restores both", async () => {
    const { w } = await channels();
    const before = (await rules(w)).map((r) => [r.name, strings(r)]).sort();
    const f = await chat(w, "merge in_app and email");
    expect(f.detail.groups[0].values.map((v: Any) => v.value).sort()).toEqual(["Email", "In_app", "email", "in_app"]);
    const p = await pick(w, f.id);
    const after = await rules(w);
    expect(after).toHaveLength(1);
    expect(strings(after[0])).toEqual(["Email", "In_app", "email", "in_app"]);
    const r = await api("POST", `/api/v1/dashboards/${w.dash}/revert`, { toVersion: p.assistant.version - 1, undoTurn: true });
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
    expect((await rules(w)).map((x) => [x.name, strings(x)]).sort()).toEqual(before);
  });
});

/* ---------- browser ---------- */
const flat = (t: string | null) => (t ?? "").replace(/\s+/g, " ").trim();
const btn = (scope: Any, name: string) => scope.getByRole("button", { name, exact: true });
const EFFECT = (dbs: string) => `21 rows will count as one value. ${dbs}Your database stays as it is.`;
for (const dark of [false, true]) {
  describe(`[${dark ? "dark" : "light"}] the Value rules page`, () => {
    const open = async (w: World) => {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: dark ? "dark" : "light" });
      const page = await context.newPage();
      await signInWithToken(page, `http://127.0.0.1:${svc.port}`, TOKEN);
      const sent: string[] = [];
      page.on("request", (r: Any) => r.url().includes("/value-rules") && r.method() !== "GET" && sent.push(r.method()));
      await page.goto(`http://127.0.0.1:${svc.port}/#/sources/${w.src}`);
      const section = page.locator("section[aria-labelledby=value-rules]");
      await section.waitFor();
      return { context, page, section, sent };
    };
    const rowOf = (section: Any, name: string) => section.locator("tbody tr").filter({ has: section.page().getByRole("button", { name: `Actions for ${name}`, exact: true }) });
    const mergeWith = async (page: Any, name: string) => {
      await btn(page, `Actions for ${name}`).click();
      await page.getByRole("menuitem", { name: "Merge with…" }).click();
      const dlg = page.getByRole("dialog");
      await dlg.waitFor();
      return dlg;
    };

    it("step 1 and step 2: search keeps picks, Back keeps picks, Cancel sends nothing; titles, default name, effect line", async (ctx) => {
      if (!browser) ctx.skip();
      const { w } = await channels(CHANNELS, 2);
      const { context, page, sent } = await open(w);
      let dlg = await mergeWith(page, "in_app");
      expect(flat(await dlg.innerText())).toContain("Merge “in_app” with…");
      await page.waitForTimeout(600); // the opening animation
      expect(Math.round((await dlg.boundingBox()).width)).toBe(440);
      expect(await page.evaluate(() => (document.activeElement as HTMLInputElement)?.tagName)).toBe("INPUT");
      expect(await btn(dlg, "Continue").isDisabled()).toBe(true);
      const boxes = dlg.getByRole("checkbox");
      expect(await boxes.count()).toBe(3);
      const list = flat(await dlg.innerText());
      expect(list.indexOf("email")).toBeLessThan(list.indexOf("phone"));
      expect(list.indexOf("phone")).toBeLessThan(list.indexOf("sms"));
      await dlg.getByRole("checkbox", { name: /email/ }).check();
      await dlg.getByRole("checkbox", { name: /phone/ }).check();
      await page.keyboard.press("Shift+Tab");
      await dlg.locator("input:not([type=checkbox])").fill("sms");
      expect(await boxes.count()).toBe(1);
      expect(flat(await dlg.innerText())).toContain("2 selected");
      await btn(dlg, "Continue").click();
      let text = flat(await dlg.innerText());
      expect(text).toContain("Merge 3 values?");
      expect(await dlg.getByRole("textbox", { name: "Name shown on charts" }).inputValue()).toBe("email");
      expect(text).toContain("25 rows will count as one value. The numbers will change in 2 dashboards. Your database stays as it is.");
      await btn(dlg, "Back").click();
      expect(flat(await dlg.innerText())).toContain("2 selected");
      const search = dlg.locator("input:not([type=checkbox])");
      await search.fill("");
      expect(await dlg.getByRole("checkbox", { name: /email/ }).isChecked()).toBe(true);
      expect(await dlg.getByRole("checkbox", { name: /phone/ }).isChecked()).toBe(true);
      await dlg.getByRole("checkbox", { name: /phone/ }).uncheck();
      await btn(dlg, "Continue").click();
      text = flat(await dlg.innerText());
      expect(text).toMatch(/Merge “(in_app” and “email|email” and “in_app)”\?/);
      expect(text).toContain(EFFECT("The numbers will change in 2 dashboards. "));
      await btn(dlg, "Cancel").click();
      await dlg.waitFor({ state: "hidden" });
      dlg = await mergeWith(page, "in_app");
      await page.keyboard.press("Escape");
      await dlg.waitFor({ state: "hidden" });
      expect(sent).toEqual([]);
      expect(await rules(w)).toHaveLength(2);
      await context.close();
    });

    it("no dashboard: the middle sentence is left out", async (ctx) => {
      if (!browser) ctx.skip();
      const { w } = await channels();
      expect((await api("DELETE", `/api/v1/dashboards/${w.dash}`)).status).toBe(204);
      const { context, page } = await open(w);
      const dlg = await mergeWith(page, "in_app");
      await dlg.getByRole("checkbox", { name: /email/ }).check();
      await btn(dlg, "Continue").click();
      expect(flat(await dlg.innerText())).toContain(EFFECT(""));
      await context.close();
    });

    it("a refused name leads to step 2; after Merge one row lists what was merged; Undo merge stands before Edit name and restores both", async (ctx) => {
      if (!browser) ctx.skip();
      const { w } = await channels();
      const { context, page, section } = await open(w);
      const row = rowOf(section, "in_app");
      await btn(row, "Edit name: in_app").click();
      await section.getByRole("textbox", { name: "Name shown on charts" }).fill("email");
      await btn(section, "Save").click();
      await section.getByText("“email” is already a value here. Choose another name, or merge them.").waitFor();
      await section.getByRole("button", { name: "merge them" }).click();
      const dlg = page.getByRole("dialog");
      await dlg.waitFor();
      await btn(dlg, "Merge").waitFor(); // while the values load the dialog still shows step 1
      expect(flat(await dlg.innerText())).toMatch(/Merge “(in_app” and “email|email” and “in_app)”\?/);
      await btn(dlg, "Merge").click();
      await dlg.waitFor({ state: "hidden" });
      await btn(section, "Undo merge: email").or(btn(section, "Undo merge: in_app")).waitFor();
      expect(await section.locator("tbody tr").count()).toBe(1);
      expect(flat(await section.locator("tbody tr td").nth(1).innerText())).toBe("email 10 · Email 3 Merged with in_app 6 · In_app 2");
      const names = (await section.locator("tbody tr").getByRole("button").evaluateAll((els: Element[]) => els.map((e) => e.getAttribute("aria-label") ?? e.textContent))) as string[];
      expect(names[0]).toMatch(/^Undo merge/);
      expect(names[1]).toMatch(/^Edit name/);
      await section.getByRole("button", { name: /^Undo merge/ }).click();
      await section.locator("tbody tr").nth(1).waitFor();
      expect((await rules(w)).map((r) => r.name).sort()).toEqual(["email", "in_app"]);
      expect(await section.getByRole("button", { name: /^Undo merge/ }).count()).toBe(0);
      expect(flat(await section.innerText())).not.toContain("Merged with");
      await context.close();
    });
  });
}
