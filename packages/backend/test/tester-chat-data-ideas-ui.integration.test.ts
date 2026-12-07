import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFixtures, D, json, SRC_URL, startService, TOKEN, type Service } from "./api-harness.js";

/*
 * Black-box browser tests of change chat-data-ideas (#913): "Ideas under an answer about the data" (chat-panel delta) and the
 * source link of the dashboard header's meta row (app-navigation delta). Written from the change's delta specs, design.md,
 * docs/api.md and docs/ui.md only. The backend is the real one with the harness's scripted fake model (no billed call); the
 * suggestions come from a route mock unless a test says it reads the real route. Skipped without a build or a browser.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
const sb = (p: string) => pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules", p)).href;
let browser: Any;
let s: Service;
let ready = false;
let sourceId = "";

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html"))) return console.warn("tester-chat-data-ideas-ui: skipped, packages/frontend/dist is not built");
  try {
    const pw = await import(sb("playwright-core/index.mjs"));
    browser = await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
  } catch (e) {
    return console.warn(`tester-chat-data-ideas-ui: skipped, no browser (${String(e).split("\n")[0]})`);
  }
  await createFixtures();
  s = await startService({ STATIC_DIR: dist });
  const src = await s.api("POST", "/api/v1/sources", { name: "CRM", key: "crm", type: "postgres", url: SRC_URL, schema: "crm" });
  sourceId = src.body.id;
  ready = true;
}, 180_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
});
beforeEach((ctx) => {
  if (!ready) ctx.skip();
});

const Q = (o: Any = {}) => ({ source: "crm", table: "leads", measures: [], dimensions: [], filters: [], orderBy: [], limit: 50, ...o });
const KPI = (id: string, title: string, row = 20) => ({ id, component: "KpiCard", props: { title }, confidence: 0.9, layout: { col: 0, row, w: 3, h: 2 }, query: Q({ measures: [{ agg: "count", alias: "n" }], limit: 1 }) });
const W = D.widgets as Any[];
const SUG = [
  { text: "Total mrr", type: "KpiCard" },
  { text: "Mrr per month", type: "LineChart" },
  { text: "Churned accounts by plan", type: "BarChart" },
  { text: "Latest metrics", type: "DataTable" },
];
const ANSWER = "This source has the table leads with the columns id, stage and amount.";

let n = 0;
const newDash = async (widgets: Any[] = W) => {
  const r = await s.api("POST", "/api/v1/dashboards", { sourceId, dashboard: { ...D, title: `Ideas ${++n}`, widgets } });
  expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(201);
  return r.body as { id: string; version: number };
};
const curVersion = async (id: string) => (await s.api("GET", `/api/v1/dashboards/${id}`)).body.version as number;
/** A turn through the API (as an editor), so a page opened afterwards shows it as the thread's latest answer. */
async function apiTurn(id: string, reply: Any, message: string) {
  s.script([json(reply)]);
  const r = await s.api("POST", `/api/v1/dashboards/${id}/chat`, { message, baseVersion: await curVersion(id) });
  expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
  expect(r.body.status).toBe("ok");
  return r.body;
}
const say = (reply: Any, delayMs = 0) => s.script([{ content: JSON.stringify(reply), ...(delayMs ? { delayMs } : {}) }]);

type Req = { method: string; url: string; body: Any };
type Opts = { role?: string; suggestions?: Any[] | "fail" | "real"; sources?: "none"; width?: number };
async function open(hash: string, opts: Opts = {}) {
  const context = await browser.newContext({ viewport: { width: opts.width ?? 1440, height: 900 } });
  const page = await context.newPage();
  await page.addInitScript((t: string) => sessionStorage.setItem("paneloom.token", t), TOKEN);
  if (opts.role)
    await page.route("**/api/v1/session", async (route: Any) => {
      const res = await route.fetch();
      const body = await res.json();
      body.actor = { ...body.actor, role: opts.role };
      await route.fulfill({ response: res, json: body });
    });
  const sugCalls: string[] = [];
  const mode = opts.suggestions ?? SUG;
  await page.route(/\/api\/v1\/sources\/[^/]+\/suggestions$/, async (route: Any) => {
    sugCalls.push(route.request().url());
    if (mode === "real") return route.continue();
    if (mode === "fail") return route.fulfill({ status: 502, contentType: "application/json", body: JSON.stringify({ error: "source_unreachable" }) });
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ suggestions: mode }) });
  });
  if (opts.sources === "none")
    await page.route(/\/api\/v1\/sources(\?[^/]*)?$/, async (route: Any) => {
      if (route.request().method() !== "GET") return route.continue();
      const res = await route.fetch();
      const body = await res.json();
      await route.fulfill({ response: res, json: { ...body, sources: [] } });
    });
  const requests: Req[] = [];
  page.on("request", (r: Any) => {
    if (r.url().includes("/api/v1/") && r.method() !== "GET") {
      const raw = r.postData();
      let body: Any = raw;
      try {
        body = JSON.parse(raw ?? "null");
      } catch {
        /* raw */
      }
      requests.push({ method: r.method(), url: r.url(), body });
    }
  });
  await page.goto(`http://127.0.0.1:${s.port}/${hash}`);
  await page.locator("main h1").first().waitFor();
  return { page, context, requests, sugCalls };
}
const panel = (page: Any) => page.getByRole("complementary", { name: "Ask AI" });
const box = (page: Any) => page.getByRole("textbox", { name: "Message to Ask AI" });
const chatPosts = (reqs: Req[]) => reqs.filter((r) => r.method === "POST" && r.url.endsWith("/chat"));
const settle = (page: Any, ms = 600) => page.waitForTimeout(ms);
const send = async (page: Any, text: string) => {
  await box(page).fill(text);
  await box(page).press("Enter");
};
const idea = (page: Any, text: string) => panel(page).getByRole("button", { name: text, exact: true });
/** The idea buttons that are on screen, by their text. */
async function ideas(page: Any, names: string[] = SUG.map((x) => x.text)) {
  const out: string[] = [];
  for (const t of names) if ((await idea(page, t).count()) > 0) out.push(t);
  return out;
}

describe("Ideas under an answer about the data", () => {
  it("after 'what data this source has?' and a text answer: three buttons, in the API's order, minus the one the dashboard shows (Total mrr); ChatOptions secondary s buttons", async () => {
    const d = await newDash([...W, KPI("mrr", "Total mrr")]);
    const { page, context } = await open(`#/dashboards/${d.id}`);
    say({ outcome: "message", text: ANSWER });
    await send(page, "what data this source has?");
    await panel(page).getByText(ANSWER).waitFor();
    await idea(page, "Mrr per month").waitFor();
    expect(await ideas(page)).toEqual(["Mrr per month", "Churned accounts by plan", "Latest metrics"]);
    expect(await idea(page, "Total mrr").count()).toBe(0);
    for (const t of ["Mrr per month", "Churned accounts by plan", "Latest metrics"]) expect((await idea(page, t).getAttribute("class")) ?? "", t).toMatch(/secondary/);
    // below the answer's text
    const a = await panel(page).getByText(ANSWER).boundingBox();
    const b = await idea(page, "Mrr per month").boundingBox();
    expect(b.y).toBeGreaterThan(a.y);
    await context.close();
  });

  it("at most three: four suggestions with none shown on the dashboard give the first three", async () => {
    const d = await newDash();
    const { page, context } = await open(`#/dashboards/${d.id}`);
    say({ outcome: "message", text: ANSWER });
    await send(page, "what data does this source have");
    await idea(page, "Total mrr").waitFor();
    expect(await ideas(page)).toEqual(["Total mrr", "Mrr per month", "Churned accounts by plan"]);
    await context.close();
  });

  it("the match with a widget title ignores case and surrounding spaces", async () => {
    const d = await newDash([...W, KPI("mrr", "  TOTAL MRR "), KPI("mrr2", "mrr per MONTH", 24)]);
    const { page, context } = await open(`#/dashboards/${d.id}`);
    say({ outcome: "message", text: ANSWER });
    await send(page, "what data this source has?");
    await idea(page, "Latest metrics").waitFor();
    expect(await ideas(page)).toEqual(["Churned accounts by plan", "Latest metrics"]);
    await context.close();
  });

  it("a click sends the idea as a message on the current version (no widgetId), the buttons are gone and the answer to it is shown", async () => {
    const d = await newDash();
    const { page, context, requests } = await open(`#/dashboards/${d.id}`);
    say({ outcome: "message", text: ANSWER });
    await send(page, "what data this source has?");
    await idea(page, "Mrr per month").waitFor();
    const calls0 = s.fake.requests.length;
    say({ outcome: "message", text: "Answer to the idea." });
    await idea(page, "Mrr per month").click();
    await panel(page).getByText("Answer to the idea.").waitFor();
    const posts = chatPosts(requests);
    expect(posts).toHaveLength(2);
    expect(posts[1]!.body).toMatchObject({ message: "Mrr per month", baseVersion: d.version });
    expect(posts[1]!.body).not.toHaveProperty("widgetId");
    expect(s.fake.requests.length, "one model call for the click, none for the ideas").toBe(calls0 + 1);
    expect(await ideas(page)).toEqual([]);
    expect(await panel(page).getByText("Mrr per month").count(), "the sent idea is a user message").toBeGreaterThanOrEqual(1);
    await context.close();
  });

  it("the ideas need no model call: the answer is the only call, and reading the suggestions is a GET", async () => {
    const d = await newDash();
    const { page, context, requests, sugCalls } = await open(`#/dashboards/${d.id}`);
    const c0 = s.fake.requests.length;
    say({ outcome: "message", text: ANSWER });
    await send(page, "what can I ask?");
    await idea(page, "Total mrr").waitFor();
    await settle(page, 400);
    expect(s.fake.requests.length).toBe(c0 + 1);
    expect(sugCalls.length).toBeGreaterThanOrEqual(1);
    expect(requests.filter((r) => r.method !== "GET" && !r.url.endsWith("/chat") && !r.url.endsWith("/run"))).toEqual([]);
    await context.close();
  });

  it("only under the latest answer: another message removes the buttons and they do not come back", async () => {
    const d = await newDash();
    const { page, context } = await open(`#/dashboards/${d.id}`);
    say({ outcome: "message", text: ANSWER });
    await send(page, "what data this source has?");
    await idea(page, "Total mrr").waitFor();
    say({ outcome: "message", text: "Second answer." });
    await send(page, "thanks");
    await panel(page).getByText("Second answer.").waitFor();
    await settle(page);
    expect(await ideas(page)).toEqual([]);
    await page.reload();
    await page.locator("main h1").first().waitFor();
    await panel(page).getByText("Second answer.").waitFor();
    await settle(page);
    expect(await ideas(page), "not after a reload either").toEqual([]);
    await context.close();
  });

  it("a second data question moves the buttons to the newest answer only", async () => {
    const d = await newDash();
    const { page, context } = await open(`#/dashboards/${d.id}`);
    say({ outcome: "message", text: ANSWER });
    await send(page, "what data this source has?");
    await idea(page, "Total mrr").waitFor();
    say({ outcome: "message", text: "Same tables again." });
    await send(page, "which tables are there?");
    await panel(page).getByText("Same tables again.").waitFor();
    await idea(page, "Total mrr").waitFor();
    expect(await idea(page, "Total mrr").count(), "one set of buttons, under the latest").toBe(1);
    await context.close();
  });

  it("the same ideas show again after a reload while the answer is still the latest", async () => {
    const d = await newDash();
    await apiTurn(d.id, { outcome: "message", text: ANSWER }, "what data this source has?");
    const { page, context } = await open(`#/dashboards/${d.id}`);
    await panel(page).getByText(ANSWER).waitFor();
    await idea(page, "Total mrr").waitFor();
    expect(await ideas(page)).toEqual(["Total mrr", "Mrr per month", "Churned accounts by plan"]);
    await page.reload();
    await page.locator("main h1").first().waitFor();
    await idea(page, "Total mrr").waitFor();
    expect(await ideas(page)).toEqual(["Total mrr", "Mrr per month", "Churned accounts by plan"]);
    await context.close();
  });

  it("not for a person who cannot edit", async () => {
    const d = await newDash();
    await apiTurn(d.id, { outcome: "message", text: ANSWER }, "what data this source has?");
    const { page, context } = await open(`#/dashboards/${d.id}`, { role: "viewer" });
    await panel(page).getByText(ANSWER).waitFor();
    await settle(page, 800);
    expect(await ideas(page)).toEqual([]);
    await context.close();
  });

  it("not under an answer to another question", async () => {
    const d = await newDash();
    const { page, context } = await open(`#/dashboards/${d.id}`);
    say({ outcome: "message", text: "Revenue is not in this source." });
    await send(page, "show revenue by month");
    await panel(page).getByText("Revenue is not in this source.").waitFor();
    await settle(page, 800);
    expect(await ideas(page)).toEqual([]);
    await context.close();
  });

  it("not under an answer that is not a text answer, even to a question about the data (changes, clarify, propose_remove)", async () => {
    const replies: [string, Any][] = [
      ["changes", { outcome: "changes", text: "Added a count.", widgets: [KPI("cnt", "Lead count", 30)] }],
      ["clarify", { clarification: { question: "Which table do you mean?", options: ["leads", "deals"] } }],
      ["propose_remove", { outcome: "propose_remove", widgetIds: ["leads-total"], text: "That one can go." }],
    ];
    for (const [kind, reply] of replies) {
      const d = await newDash();
      await apiTurn(d.id, reply, "what data this source has?");
      const { page, context } = await open(`#/dashboards/${d.id}`);
      await panel(page).locator(".pl-msg").last().waitFor();
      await settle(page, 700);
      expect(await ideas(page), kind).toEqual([]);
      await context.close();
    }
  });

  it("nothing left (the dashboard shows every suggestion): the answer shows, no buttons, no error", async () => {
    const d = await newDash([...W, ...SUG.map((x, i) => KPI(`s${i}`, x.text, 20 + i * 2))]);
    const { page, context } = await open(`#/dashboards/${d.id}`);
    say({ outcome: "message", text: ANSWER });
    await send(page, "what data this source has?");
    await panel(page).getByText(ANSWER).waitFor();
    await settle(page, 800);
    expect(await ideas(page)).toEqual([]);
    expect(await panel(page).getByRole("alert").count()).toBe(0);
    await context.close();
  });

  it("a failed suggestions read: the answer shows, no buttons, no error and nothing else changes", async () => {
    const d = await newDash();
    const { page, context } = await open(`#/dashboards/${d.id}`, { suggestions: "fail" });
    say({ outcome: "message", text: ANSWER });
    await send(page, "what data this source has?");
    await panel(page).getByText(ANSWER).waitFor();
    await settle(page, 800);
    expect(await ideas(page)).toEqual([]);
    expect(await panel(page).getByRole("alert").count()).toBe(0);
    expect(await box(page).isEnabled()).toBe(true);
    await context.close();
  });

  it("no ideas while a turn runs: a click on one is not offered during the next request, and none comes back after it", async () => {
    const d = await newDash();
    const { page, context } = await open(`#/dashboards/${d.id}`);
    say({ outcome: "message", text: ANSWER });
    await send(page, "what data this source has?");
    await idea(page, "Total mrr").waitFor();
    say({ outcome: "message", text: "Slow answer." }, 1500);
    await send(page, "and then?");
    await settle(page, 300);
    expect(await ideas(page), "gone while the turn runs").toEqual([]);
    await panel(page).getByText("Slow answer.").waitFor();
    expect(await ideas(page)).toEqual([]);
    await context.close();
  });

  it("while the data question itself runs there are no buttons, and they appear when its answer arrives", async () => {
    const d = await newDash();
    const { page, context } = await open(`#/dashboards/${d.id}`);
    say({ outcome: "message", text: ANSWER }, 1500);
    await send(page, "what data this source has?");
    await settle(page, 400);
    expect(await ideas(page)).toEqual([]);
    await idea(page, "Total mrr").waitFor();
    await context.close();
  });

  it("every phrase of the closed list gives ideas (any case and punctuation, inside a longer sentence)", async () => {
    const phrases = ["what data", "which data", "what tables", "which tables", "what columns", "which columns", "what fields", "which fields", "what is in the source", "what's in the source", "what does the source have", "what does this source have", "what data this source has", "what can I ask", "what can I build", "what can you show"];
    for (const p of phrases) {
      const d = await newDash();
      await apiTurn(d.id, { outcome: "message", text: ANSWER }, `Hello! ${p.toUpperCase()}?? Thanks.`);
      const { page, context } = await open(`#/dashboards/${d.id}`);
      await panel(page).getByText(ANSWER).waitFor();
      await idea(page, "Total mrr").waitFor({ timeout: 6000 }).catch(() => undefined);
      expect(await ideas(page), `phrase "${p}"`).toEqual(["Total mrr", "Mrr per month", "Churned accounts by plan"]);
      await context.close();
    }
  });

  it("the list is closed: other wordings and another language get no ideas", async () => {
    const asks = ["tell me about this source", "describe my data", "what is available", "show me the schema", "які дані є в джерелі", "what data", "whatdata", "which is the data"];
    for (const q of asks.slice(0, 5)) {
      const d = await newDash();
      await apiTurn(d.id, { outcome: "message", text: ANSWER }, q);
      const { page, context } = await open(`#/dashboards/${d.id}`);
      await panel(page).getByText(ANSWER).waitFor();
      await settle(page, 500);
      expect(await ideas(page), `question "${q}"`).toEqual([]);
      await context.close();
    }
  });

  it("the real suggestions route: the buttons are the route's first three suggestions not shown on the dashboard, none sent as a request but GET", async () => {
    const real = (await s.api("GET", `/api/v1/sources/${sourceId}/suggestions`)).body.suggestions as Any[];
    expect(real.length).toBeGreaterThan(0);
    const d = await newDash();
    const shown = new Set(W.map((w) => String(w.props.title).trim().toLowerCase()));
    const want = real.map((x) => x.text as string).filter((t) => !shown.has(t.trim().toLowerCase())).slice(0, 3);
    const { page, context } = await open(`#/dashboards/${d.id}`, { suggestions: "real" });
    say({ outcome: "message", text: ANSWER });
    await send(page, "what data this source has?");
    await panel(page).getByText(ANSWER).waitFor();
    await settle(page, 1200);
    expect(await ideas(page, real.map((x) => x.text)), "the real suggestions, in order").toEqual(want);
    await context.close();
  });

  it("at 1024 px and under, where the panel is a sheet, the ideas show and a click sends them", async () => {
    const d = await newDash();
    await apiTurn(d.id, { outcome: "message", text: ANSWER }, "what data this source has?");
    const { page, context, requests } = await open(`#/dashboards/${d.id}`, { width: 800 });
    const toggle = page.getByRole("button", { name: /Ask AI/ }).first();
    if ((await panel(page).count()) === 0 || !(await panel(page).isVisible())) await toggle.click();
    await idea(page, "Total mrr").waitFor();
    say({ outcome: "message", text: "Sheet answer." });
    await idea(page, "Total mrr").click();
    // the sheet closes when a message is sent (docs/ui.md), so the answer is read from the thread
    await page.waitForFunction(() => document.body.innerText.length > 0);
    for (let i = 0; i < 40 && chatPosts(requests).length === 0; i++) await settle(page, 100);
    expect(chatPosts(requests)[0]!.body.message).toBe("Total mrr");
    for (let i = 0; i < 40; i++) {
      const th = (await s.api("GET", `/api/v1/dashboards/${d.id}/chat`)).body.messages as Any[];
      if (th.some((m) => m.text === "Sheet answer.")) break;
      await settle(page, 150);
    }
    expect(((await s.api("GET", `/api/v1/dashboards/${d.id}/chat`)).body.messages as Any[]).map((m) => m.text)).toContain("Sheet answer.");
    await context.close();
  });
});

describe("The source's name in the header's meta row", () => {
  const meta = (page: Any) => page.locator("main").getByText(/\d+ widgets?/).first();
  const link = (page: Any) => page.locator("main").getByRole("link", { name: "CRM", exact: true });

  it("reads 'CRM · N widgets · …'; 'CRM' is a link to #/sources/<id> named exactly 'CRM'", async () => {
    const d = await newDash();
    const { page, context } = await open(`#/dashboards/${d.id}`);
    const text = (((await meta(page).textContent()) ?? "").replace(/\s+/g, " ")).trim();
    expect(text).toMatch(/^CRM · 4 widgets · /);
    expect(await link(page).count()).toBe(1);
    expect(await link(page).getAttribute("href")).toBe(`#/sources/${sourceId}`);
    expect(((await link(page).textContent()) ?? "").trim()).toBe("CRM");
    expect(await page.getByRole("link", { name: /View data of/ }).count(), "the name is not 'View data of …' here").toBe(0);
    await context.close();
  });

  it("not underlined at rest, underlined on hover and on keyboard focus, in the colour of the row", async () => {
    const d = await newDash();
    const { page, context } = await open(`#/dashboards/${d.id}`);
    const l = link(page);
    const deco = () => l.evaluate((e: HTMLElement) => getComputedStyle(e).textDecorationLine);
    const color = (loc: Any) => loc.evaluate((e: HTMLElement) => getComputedStyle(e).color);
    expect(await deco(), "at rest").not.toContain("underline");
    expect(await color(l), "the colour of the row").toBe(await color(l.locator("xpath=..")));
    await l.hover();
    await settle(page, 300);
    expect(await deco(), "hover").toContain("underline");
    expect(await color(l), "colour on hover").toBe(await color(l.locator("xpath=..")));
    await page.mouse.move(700, 600);
    await settle(page, 300);
    expect(await deco(), "after the pointer leaves").not.toContain("underline");
    // keyboard focus: tab until the link has focus
    let focused = false;
    for (let i = 0; i < 25 && !focused; i++) {
      await page.keyboard.press("Tab");
      focused = await l.evaluate((e: HTMLElement) => document.activeElement === e);
    }
    expect(focused, "the link is a tab stop").toBe(true);
    expect(await deco(), "keyboard focus").toContain("underline");
    await context.close();
  });

  it("a click goes to the source's View data page", async () => {
    const d = await newDash();
    const { page, context } = await open(`#/dashboards/${d.id}`);
    await link(page).click();
    await page.waitForFunction((id: string) => location.hash === `#/sources/${id}`, sourceId);
    await context.close();
  });

  it("a person who cannot open the source (it is not in their sources) sees plain text: not a link, not a tab stop", async () => {
    const d = await newDash();
    const { page, context } = await open(`#/dashboards/${d.id}`, { role: "viewer", sources: "none" });
    const text = (((await meta(page).textContent()) ?? "").replace(/\s+/g, " ")).trim();
    expect(text).toMatch(/^(CRM|Another source) · 4 widgets · /); // a source the person cannot read is "Another source" (dashboards-toolbar)
    expect(await page.locator("main").getByRole("link", { name: /CRM|Another source/ }).count()).toBe(0);
    const hit = await meta(page).evaluate((e: HTMLElement) => [...e.querySelectorAll("a, button, [tabindex]")].length);
    expect(hit, "nothing focusable in the meta row").toBe(0);
    await context.close();
  });

  it("the start screen shows no meta row and no source link", async () => {
    const { page, context } = await open("#/dashboards/new");
    expect(await page.locator("main").getByText(/\d+ widgets?/).count()).toBe(0);
    expect(await page.locator("main").getByRole("link", { name: "CRM", exact: true }).count()).toBe(0);
    await context.close();
  });

  it("the rest of the row still has the update time and, for an editor with edit, no view-only note", async () => {
    const d = await newDash();
    const { page, context } = await open(`#/dashboards/${d.id}`);
    const txt = (((await meta(page).textContent()) ?? "").replace(/\s+/g, " ")).trim();
    expect(txt).toMatch(/Updated /);
    expect(txt).not.toContain("You can view this dashboard but not edit it");
    await context.close();
  });
});

describe("The prompts did not change", () => {
  it("packages/model, packages/evals and docs/model.md are byte-equal to main (no prompt text, id or golden file changed)", () => {
    const root = resolve(import.meta.dirname, "../../..");
    const git = (...a: string[]) => execFileSync("git", a, { cwd: root, encoding: "utf8" }).trim();
    let base: string;
    try {
      base = git("merge-base", "HEAD", "origin/main");
    } catch {
      return console.warn("tester-chat-data-ideas-ui: prompt check skipped, no origin/main");
    }
    const names = git("diff", "--name-only", base, "HEAD", "--", "packages/model", "packages/evals", "docs/model.md").split("\n").filter(Boolean);
    expect(names).toEqual([]);
  });
});
