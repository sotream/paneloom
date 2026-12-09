import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { expect } from "vitest";
import { createFixtures, D, SRC_URL, startService, type Service } from "./api-harness.js";
import { startFakeIssuer, type FakeIssuer } from "./fake-issuer.js";

/*
 * Shared setup of the black-box browser tests of widget-rows (#922), interaction side (canvas "Moving a widget by hand", "Resizing a
 * widget by hand", "Moving and resizing by keyboard", "A layout change is saved into the current version"; widget-shell "The move grip,
 * the drag chip and the resize handle"). Written from the delta specs only. The real backend (OIDC mode, fake issuer) serves the built
 * app; people sign in through /auth/login. Dashboards are seeded through the public API (POST, then PUT /layout). Real mouse and
 * keyboard input through playwright. Without a build or a browser the suites skip and say so.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Any = any;
export type Layout = { col: number; row: number; w: number; h: number };
export type Req = { method: string; url: string; body: Any };
export const dist = resolve(import.meta.dirname, "../../frontend/dist");
const sb = (p: string) => pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules", p)).href;

export const WHO = {
  nina: { sub: "wr-nina", name: "Nina Editor", groups: ["analytics"] },
  finn: { sub: "wr-finn", name: "Finn Editor", groups: ["analytics"] },
  vera: { sub: "wr-vera", name: "Vera Viewer", groups: ["eng"] },
  ada: { sub: "wr-ada", name: "Ada Admin", groups: ["platform"] },
} as const;
export type Who = keyof typeof WHO;

export const env = {
  browser: undefined as Any,
  s: undefined as unknown as Service,
  issuer: undefined as unknown as FakeIssuer,
  ready: false,
  sourceId: "",
};
const contexts: Any[] = [];
export const closeContexts = () =>
  Promise.all(contexts.splice(0).map((c) => Promise.race([c.close().catch(() => undefined), new Promise((r) => setTimeout(r, 5000))])));
export const bearer = (w: Who) => ({ token: env.issuer.token({ ...WHO[w] }) });

export async function setup(name: string) {
  if (!existsSync(resolve(dist, "index.html"))) return console.warn(`${name}: skipped, packages/frontend/dist is not built`);
  try {
    const pw = await import(sb("playwright-core/index.mjs"));
    env.browser = await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
  } catch (e) {
    return console.warn(`${name}: skipped, no browser (${String(e).split("\n")[0]})`);
  }
  await createFixtures();
  env.issuer = await startFakeIssuer();
  env.s = await startService({
    STATIC_DIR: dist,
    AUTH_MODE: "oidc",
    OIDC_ISSUER: env.issuer.url,
    OIDC_CLIENT_ID: env.issuer.clientId,
    PUBLIC_URL: "http://127.0.0.1:{port}",
    OIDC_ROLE_MAP: "viewer=eng,editor=analytics,admin=platform",
    SOURCE_QUERY_BUDGET: "100000",
  });
  const src = await env.s.api("POST", "/api/v1/sources", { name: "CRM", key: "crm", type: "postgres", url: SRC_URL, schema: "crm" }, bearer("ada"));
  expect(src.status, JSON.stringify(src.body)).toBe(201);
  env.sourceId = src.body.id;
  for (const w of Object.keys(WHO) as Who[]) await env.s.api("GET", "/api/v1/dashboards", undefined, bearer(w)); // everyone signs in once
  env.ready = true;
}
export async function teardown() {
  await closeContexts();
  await env.browser?.close();
  await env.s?.stop();
  await env.issuer?.close();
}

// ---- seeding ----
export const KPI = (id: string, title: string, layout: Layout): Any => ({ ...W[0], id, props: { ...W[0].props, title }, layout });
const W = D.widgets as Any[]; // leads-total KpiCard, leads-per-month LineChart, leads-by-stage BarChart, recent-leads DataTable
export const FIX = W;
export const BAR = (id: string, title: string, layout: Layout): Any => ({ ...W[2], id, props: { ...W[2].props, title }, layout });
export const TABLE = (id: string, title: string, layout: Layout): Any => ({ ...W[3], id, props: { ...W[3].props, title }, layout });
/** A chart widget of the fixtures (LineChart "Leads per month" / BarChart "Leads by stage") with its own id, title and layout. */
export const LINE = (id: string, title: string, layout: Layout): Any => ({ ...W[1], id, props: { ...W[1].props, title }, layout });
export const L = (col: number, row: number, w: number, h: number): Layout => ({ col, row, w, h });
export const title = (w: Any) => w.props.title as string;

let n = 0;
/**
 * Creates a dashboard (owner nina) with the widgets as stored (any layout), then, when `rows` is given, saves their layouts with
 * PUT .../layout so the stored layout is in rows. Returns the id.
 */
export async function seed(widgets: Any[], opts: { restricted?: boolean; grants?: [string, string, string][] } = {}) {
  const r = await env.s.api("POST", "/api/v1/dashboards", { sourceId: env.sourceId, dashboard: { ...D, title: `Rows UI ${++n}`, widgets } }, bearer("nina"));
  expect(r.status, JSON.stringify(r.body).slice(0, 400)).toBe(201);
  const id = r.body.id as string;
  if (opts.restricted) expect((await env.s.api("PATCH", `/api/v1/dashboards/${id}/access`, { mode: "restricted" }, bearer("ada"))).status).toBe(200);
  for (const [kind, gid, level] of opts.grants ?? []) {
    const g = await env.s.api("POST", `/api/v1/dashboards/${id}/grants`, { principal: { kind, id: gid }, level }, bearer("ada"));
    expect(g.status, JSON.stringify(g.body)).toBeLessThan(300);
  }
  return id;
}
/** Seeds a dashboard whose layout is saved in rows through the layout route (stored form). */
export async function seedRows(widgets: Any[]) {
  const id = await seed(widgets);
  const v = await view(id);
  const layout = Object.fromEntries(widgets.map((w) => [w.id, w.layout]));
  const r = await env.s.api("PUT", `/api/v1/dashboards/${id}/layout`, { baseVersion: v.version, layoutRevision: v.layoutRevision ?? 0, layout }, bearer("nina"));
  expect(r.status, JSON.stringify(r.body).slice(0, 400)).toBe(200);
  return id;
}
export const view = async (id: string, who: Who = "nina") => (await env.s.api("GET", `/api/v1/dashboards/${id}`, undefined, bearer(who))).body as Any;
/** The stored layouts of the current version by widget id. */
export const stored = async (id: string) => {
  const v = await view(id);
  return Object.fromEntries((v.dashboard.widgets as Any[]).map((w) => [w.id, w.layout as Layout]));
};
/** Rows as stored: widgets grouped by `row`, ordered by `col`, as ids. */
export const rowsOf = (lay: Record<string, Layout>) => {
  const by = new Map<number, [string, Layout][]>();
  for (const [id, l] of Object.entries(lay)) by.set(l.row, [...(by.get(l.row) ?? []), [id, l]]);
  return [...by.entries()].sort((a, b) => a[0] - b[0]).map(([, ws]) => ws.sort((a, b) => a[1].col - b[1].col));
};
export const shape = (lay: Record<string, Layout>) => rowsOf(lay).map((r) => ({ ids: r.map(([id]) => id), w: r.map(([, l]) => l.w), h: r.map(([, l]) => l.h) }));

// ---- the browser ----
export type Opened = { page: Any; context: Any; requests: Req[]; layoutPuts: () => Req[]; runs: () => Req[]; writes: () => Req[] };
export async function open(
  id: string,
  o: { who?: Who; width?: number; height?: number; touch?: boolean; route?: (page: Any) => Promise<void> } = {},
): Promise<Opened> {
  const context = await env.browser.newContext({
    viewport: { width: o.width ?? 1440, height: o.height ?? 1400 },
    ...(o.touch ? { hasTouch: true, isMobile: true } : {}),
  });
  contexts.push(context);
  context.setDefaultTimeout(12000);
  const page = await context.newPage();
  const base = `http://127.0.0.1:${env.s.port}`;
  env.issuer.user = { ...WHO[o.who ?? "nina"] };
  await page.goto(`${base}/auth/login`);
  await page.waitForURL(`${base}/**`);
  await o.route?.(page);
  const requests: Req[] = [];
  page.on("request", (r: Any) => {
    if (!r.url().includes("/api/v1/")) return;
    const raw = r.postData();
    let body: Any = raw;
    try {
      body = JSON.parse(raw ?? "null");
    } catch {
      /* raw */
    }
    requests.push({ method: r.method(), url: r.url(), body });
  });
  await page.goto(`${base}/#/dashboards/${id}`);
  await page.locator("main h1").first().waitFor();
  const first = page.locator("section.widget").first();
  await first.waitFor({ timeout: 15000 }).catch(() => undefined);
  await page.waitForTimeout(600);
  return {
    page,
    context,
    requests,
    layoutPuts: () => requests.filter((r) => r.method === "PUT" && /\/dashboards\/[^/]+\/layout$/.test(r.url)),
    // every request that is neither a GET nor the layout save is a (re)run of a widget query for this purpose
    runs: () => requests.filter((r) => r.method === "POST" && /\/widgets\/[^/]+\/run$/.test(r.url)),
    writes: () => requests.filter((r) => r.method !== "GET"),
  };
}

/** The section of a widget by its accessible name. */
export const sec = (page: Any, t: string) => page.getByRole("group", { name: t, exact: true });
export const grip = (page: Any, t: string) => page.getByRole("button", { name: `Move ${t}`, exact: true });
export const box = async (loc: Any) => {
  const b = await loc.boundingBox();
  expect(b, "element has a box").not.toBeNull();
  return b as { x: number; y: number; width: number; height: number };
};
export const rect = async (page: Any, t: string) => box(sec(page, t));
/** The header of a widget: its heading element's row (the region's first child band). */
export async function headerPoint(page: Any, t: string, dx = 0.5) {
  const b = await box(sec(page, t).locator("header, [data-slot=header], h2, h3").first());
  return { x: b.x + b.width * dx, y: b.y + b.height / 2, b };
}
export const live = (page: Any) => page.locator("[aria-live=polite]").filter({ hasText: /row \d+, place/ });
export const settle = (page: Any, ms = 700) => page.waitForTimeout(ms);
/** Widths in px of the sections in DOM order, by title. */
export const rects = async (page: Any, titles: string[]) => {
  const out: Record<string, { x: number; y: number; w: number; h: number }> = {};
  for (const t of titles) {
    const b = await rect(page, t);
    out[t] = { x: b.x, y: b.y, w: b.width, h: b.height };
  }
  return out;
};

// ---- pointer helpers ----
export const canvasWidth = async (page: Any) => (await box(page.locator(".canvas-grid"))).width;
/** Opens a dashboard with the viewport sized so that the canvas is `px` wide (the canvas width, not the viewport, decides the rows). */
export async function openAtCanvas(id: string, px: number, o: { who?: Who; route?: (page: Any) => Promise<void> } = {}): Promise<Opened> {
  let width = px + 400;
  const opened = await open(id, { ...o, width });
  for (let i = 0; i < 3; i++) {
    const cw = await canvasWidth(opened.page);
    if (Math.abs(cw - px) <= 1) return opened;
    width += Math.round(px - cw);
    await opened.page.setViewportSize({ width, height: 1400 });
    await opened.page.waitForTimeout(400);
  }
  expect(Math.abs((await canvasWidth(opened.page)) - px), "canvas width reached").toBeLessThanOrEqual(2);
  return opened;
}
export const colPx = async (page: Any) => (await canvasWidth(page)) / 12;
export const ROW = 88; // one row unit plus a gutter, px
/** The drop line shown while a widget is moved (null when none), with its orientation. */
export async function dropLine(page: Any) {
  const b = await page.locator(".canvas-drop-line").first().boundingBox().catch(() => null);
  if (!b) return null;
  return { ...b, upright: b.height > b.width, flat: b.width > b.height };
}
/** The widget titles per drawn line (top to bottom), left to right, from the real positions. */
export async function drawn(page: Any) {
  const items = (await page.evaluate(() => [...document.querySelectorAll("section.widget")].map((s) => { const r = s.getBoundingClientRect(); return { t: s.getAttribute("aria-label"), x: r.x, y: r.y }; }))) as { t: string; x: number; y: number }[];
  const lines: { y: number; ts: { t: string; x: number }[] }[] = [];
  for (const i of items.sort((a, b) => a.y - b.y || a.x - b.x)) {
    const l = lines.find((x) => Math.abs(x.y - i.y) < 4);
    if (l) l.ts.push({ t: i.t, x: i.x });
    else lines.push({ y: i.y, ts: [{ t: i.t, x: i.x }] });
  }
  return lines.map((l) => l.ts.sort((a, b) => a.x - b.x).map((x) => x.t));
}
export const headerOf = (page: Any, t: string) => sec(page, t).locator(".pl-shell__header");
/** Presses the mouse on the header of a widget (not on a button) and moves 12 px, past the 4 px threshold. */
export async function startDrag(page: Any, t: string, dx = 0.5) {
  const b = await box(headerOf(page, t));
  const x = b.x + b.width * dx;
  const y = b.y + b.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 12, y + 3, { steps: 4 });
  await page.waitForTimeout(150);
  return { x: x + 12, y: y + 3 };
}
export async function moveTo(page: Any, x: number, y: number) {
  await page.mouse.move(x, y, { steps: 12 });
  await page.waitForTimeout(150);
}
/** Drags a header to a point and releases there. */
export async function dragDrop(page: Any, t: string, x: number, y: number) {
  await startDrag(page, t);
  await moveTo(page, x, y);
  await page.mouse.up();
  await page.waitForTimeout(900);
}
/** Where the pointer must go for each kind of place, from the current positions: before a widget, after the last of a line, between lines. */
export async function placeBefore(page: Any, t: string) {
  const b = await rect(page, t);
  return { x: b.x + 6, y: b.y + b.height / 2 };
}
export async function placeAfter(page: Any, t: string) {
  const b = await rect(page, t);
  return { x: b.x + b.width - 6, y: b.y + b.height / 2 };
}
export async function gapBelow(page: Any, t: string) {
  const b = await rect(page, t);
  return { x: b.x + b.width / 2, y: b.y + b.height + 8 };
}
export async function resizeBy(page: Any, t: string, dxPx: number, dyPx: number, release = true) {
  const wb = await rect(page, t); // the corner is shown on hover
  await page.mouse.move(wb.x + wb.width / 2, wb.y + wb.height / 2);
  await page.waitForTimeout(250);
  const h = await box(sec(page, t).locator(".pl-shell__handle--resize"));
  const x = h.x + h.width / 2;
  const y = h.y + h.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dxPx, y + dyPx, { steps: 12 });
  await page.waitForTimeout(150);
  if (release) {
    await page.mouse.up();
    await page.waitForTimeout(900);
  }
}
export const hoverWidget = async (page: Any, t: string) => {
  const b = await rect(page, t);
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.waitForTimeout(250);
};
export const gutters = (page: Any, kind: "w" | "h") => page.locator(`.canvas-gutter--${kind}`);
/** The gutter that follows a widget: the width gutter whose name mentions it as the left one, by the accessible name. */
export const widthGutter = (page: Any, left: string, right: string) => page.getByRole("separator", { name: `Width of ${left} and ${right}`, exact: true });
export const heightGutter = (page: Any, r: number) => page.getByRole("separator", { name: `Height of row ${r}`, exact: true });
export async function dragGutter(page: Any, g: Any, dx: number, dy: number, release = true) {
  const b = await box(g);
  const x = b.x + b.width / 2;
  const y = b.y + b.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 12 });
  await page.waitForTimeout(150);
  if (release) {
    await page.mouse.up();
    await page.waitForTimeout(900);
  }
}
export async function dblGutter(page: Any, g: Any) {
  const b = await box(g);
  await page.mouse.dblclick(b.x + b.width / 2, b.y + b.height / 2);
  await page.waitForTimeout(900);
}
