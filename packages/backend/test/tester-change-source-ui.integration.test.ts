import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createFixtures, json, SRC_URL, startService, TOKEN, type Service } from "./api-harness.js";
import { withClient } from "./helpers.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box browser tests of openspec/changes/change-source-in-chat (#930): chat-panel "A source change in the chat" and
 * dashboard-start-screen "The source trigger in the field", written by the tester from the delta specs only. The real backend serves
 * the built app; the model is the harness's scripted fake (no billed call). Skipped without a build or a browser (A11Y_BROWSER).
 * chat-waiting-and-page-polish (#1271): the "Source: <name>" text is gone, the button stands alone. Located by the button "Change source" in the region "Ask AI", the message box
 * "Message to Ask AI", the start screen's field "Describe the dashboard you want" with its trigger "Data source <name>", the
 * cards in the group "Ideas", the source rows `[role=option][title]`.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
const sb = (p: string) => pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules", p)).href;
const CSV = { "content-type": "text/csv" };
let pw: Any;
let browser: Any;
let s: Service | undefined;
let ready = false;
let started = false;
const ids: Record<string, string> = {};
const svc = () => s!;

async function launch(): Promise<boolean> {
  if (ready) return true;
  if (!existsSync(resolve(dist, "index.html"))) return console.warn("tester-change-source-ui: skipped, packages/frontend/dist is not built"), false;
  try {
    pw ??= await import(sb("playwright-core/index.mjs"));
    browser ??= await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
  } catch (e) {
    return console.warn(`tester-change-source-ui: skipped, no browser (${String(e).split("\n")[0]})`), false;
  }
  return (ready = true);
}
/** A service on a fresh database. `many`: Finance (restricted), CRM (postgres), Orders (csv), Shop (csv, added last: the draft's default). Else only Shop. */
async function fresh(many: boolean): Promise<boolean> {
  if (!(await launch())) return false;
  if (!started) await createFixtures();
  started = true;
  await s?.stop();
  s = await startService({ STATIC_DIR: dist });
  const csv = async (name: string, body: string) => {
    const r = await svc().api("POST", `/api/v1/sources/csv?name=${encodeURIComponent(name)}`, undefined, { raw: body, headers: CSV });
    expect(r.status, JSON.stringify(r.body).slice(0, 200)).toBe(201);
    ids[name] = r.body.id;
    await new Promise((ok) => setTimeout(ok, 30));
  };
  if (many) {
    const f = await svc().api("POST", "/api/v1/sources/csv?name=Finance", undefined, { raw: "ledger,balance\nx,1\ny,2\n", headers: CSV });
    ids.Finance = f.body.id;
    await withClient((c) => c.query("UPDATE sources SET access = 'restricted' WHERE id = $1", [ids.Finance]));
    const r = await svc().api("POST", "/api/v1/sources", { name: "CRM", key: "crm", type: "postgres", url: SRC_URL, schema: "crm" });
    expect(r.status).toBe(201);
    ids.CRM = r.body.id;
    await new Promise((ok) => setTimeout(ok, 30));
    await csv("Orders", "status,quantity\nopen,1\nclosed,2\nopen,3\n");
  }
  await csv("Shop", "region,revenue\nnorth,10\nsouth,20\neast,30\n");
  return true;
}
afterAll(async () => {
  await browser?.close();
  await s?.stop();
});

async function open(hash: string, opts: { role?: string; width?: number; height?: number; before?: (page: Any) => Promise<void> } = {}) {
  const context = await browser.newContext({ viewport: { width: opts.width ?? 1440, height: opts.height ?? 900 }, reducedMotion: "reduce" });
  const page = await context.newPage();
  await signInWithToken(page, `http://127.0.0.1:${svc().port}`, TOKEN);
  if (opts.role)
    await page.route("**/api/v1/session", async (route: Any) => {
      const res = await route.fetch();
      const body = await res.json();
      body.actor = { ...body.actor, role: opts.role };
      await route.fulfill({ response: res, json: body });
    });
  await opts.before?.(page);
  const requests: { method: string; url: string; body: Any }[] = [];
  page.on("request", (r: Any) => {
    if (r.url().includes("/api/v1/") && r.method() !== "GET")
      requests.push({ method: r.method(), url: r.url(), body: (() => { try { return JSON.parse(r.postData() ?? "null"); } catch { return r.postData(); } })() });
  });
  await page.goto(`http://127.0.0.1:${svc().port}/${hash}`);
  await page.locator("main, h1").first().waitFor();
  await page.waitForTimeout(900);
  page.setDefaultTimeout(8000);
  return { page, context, requests };
}
const panel = (page: Any) => page.getByRole("complementary", { name: "Ask AI" });
const box = (page: Any) => page.getByRole("textbox", { name: "Message to Ask AI" });
const field = (page: Any) => page.getByRole("textbox", { name: "Describe the dashboard you want" });
const trigger = (page: Any) => page.getByRole("button", { name: /^Data source/ });
const changeBtn = (page: Any) => panel(page).getByRole("button", { name: "Change source", exact: true });
/** chat-waiting-and-page-polish "Change source stands alone": there is no "Source: <name>" text in the chat. */
const noSourceText = async (page: Any) => expect(await panel(page).getByText(/Source:/).count()).toBe(0);
/** The meta line under the title names the source. */
const metaName = (page: Any, name: string) => page.locator("main").getByText(new RegExp(`^${name} · `)).first().waitFor();
const ideas = (page: Any) => page.getByRole("group", { name: "Ideas" });
const search = (page: Any) => page.getByRole("combobox", { name: "Search sources" });
const row = (page: Any, name: string) => page.locator(`[role=option][title="${name}"]`);
const settle = (page: Any, ms = 500) => page.waitForTimeout(ms);
const focused = (loc: Any) => loc.evaluate((e: Element) => e === document.activeElement);
const ptext = async (page: Any) => ((await panel(page).innerText()) ?? "").replace(/\s+/g, " ");
const sourcePosts = (r: { method: string; url: string; body?: Any }[]) => r.filter((x) => x.method === "POST" && x.url.endsWith("/source"));
const chatPosts = (r: { method: string; url: string }[]) => r.filter((x) => x.method === "POST" && x.url.endsWith("/chat"));
const suggestions = async (id: string): Promise<string[]> => ((await svc().api("GET", `/api/v1/sources/${id}/suggestions`)).body.suggestions as Any[]).map((x) => x.text);
const text = (t: string) => json({ outcome: "message", text: t });
const ask = (qn: string, options: string[] = ["region", "revenue"]) => json({ clarification: { question: qn, options } });
const later = (x: unknown, ms: number) => ({ content: JSON.stringify(x), delayMs: ms });
const KPI = (id: string) => ({
  id, component: "KpiCard", props: { title: "Rows" }, confidence: 0.9, layout: { col: 0, row: 0, w: 3, h: 2 },
  query: { source: "shop", table: "data", measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [], orderBy: [], limit: 1 },
});
let n = 0;
/** A stored dashboard with no widget and a conversation: each turn is [request, scripted reply]. */
async function seed(sourceId: string, turns: [string, Any][], title = `cs ui ${++n}`) {
  const r = await svc().api("POST", "/api/v1/dashboards", { sourceId, dashboard: { version: 2, title, widgets: [] } });
  expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(201);
  svc().script(turns.map(([, reply]) => reply as Any));
  for (const [req] of turns) {
    const c = await svc().api("POST", `/api/v1/dashboards/${r.body.id}/chat`, { message: req, baseVersion: r.body.version });
    expect(c.body.status, JSON.stringify(c.body).slice(0, 300)).toBe("ok");
  }
  return { id: r.body.id as string, title, version: r.body.version as number };
}
const versionsOf = async (id: string) => {
  const b = (await svc().api("GET", `/api/v1/dashboards/${id}/versions`)).body;
  return ((b.versions ?? b) as Any[]).length;
};
/** Opens "Change source" and chooses the row. */
async function choose(page: Any, name: string) {
  await changeBtn(page).click();
  await search(page).waitFor();
  await row(page, name).click();
}
/** The idea cards show these texts (they load after the page, so polled). */
const expectIdeas = (page: Any, want: string[]) =>
  expect.poll(() => ideas(page).getByRole("button").allInnerTexts().then((x: string[]) => x.map((t) => t.trim())), { timeout: 8000 }).toEqual(want);
/** Types into the start field without sending, then picks a card by its text. */
const card = (page: Any, t: string) => ideas(page).getByRole("button", { name: t, exact: true });

describe("the start screen: the field rule", () => {
  beforeEach(async (ctx) => {
    if (!(await fresh(true))) ctx.skip();
  });

  it("an unedited idea is cleared when the source changes: the field is empty, nothing is sent, the cards are those of the new source, focus is on the trigger", async () => {
    const shop = await suggestions(ids.Shop!);
    const orders = await suggestions(ids.Orders!);
    expect(shop.length).toBeGreaterThan(0);
    const { page, context, requests } = await open("#/dashboards/new");
    expect((await trigger(page).innerText()).trim()).toBe("Shop");
    await card(page, shop[0]!).click();
    expect(await field(page).inputValue()).toBe(shop[0]);
    await trigger(page).click();
    await search(page).waitFor();
    await row(page, "Orders").click();
    await settle(page);
    expect(await field(page).inputValue()).toBe("");
    expect((await trigger(page).innerText()).trim()).toBe("Orders");
    expect(await ideas(page).getByRole("button").allInnerTexts().then((x: string[]) => x.map((t) => t.trim()))).toEqual(orders);
    expect(await focused(trigger(page))).toBe(true);
    expect(requests.filter((r) => r.method !== "GET")).toEqual([]);
    await context.close();
  });

  it("typed text stays; an edited idea stays; an idea typed back by hand stays; the same source changes nothing", async () => {
    const shop = await suggestions(ids.Shop!);
    const { page, context, requests } = await open("#/dashboards/new");
    const pick = async (name: string) => {
      await trigger(page).click();
      await search(page).waitFor();
      await row(page, name).click();
      await settle(page, 300);
    };
    // typed text
    await field(page).fill("Revenue per month");
    await pick("Orders");
    expect(await field(page)!.inputValue()).toBe("Revenue per month");
    // an edited idea
    await pick("Shop");
    await card(page, shop[0]!).click();
    await page.waitForTimeout(500);
    await field(page).press("End");
    await page.keyboard.type(" by region");
    await pick("Orders");
    expect(await field(page).inputValue()).toBe(`${shop[0]} by region`);
    // an idea typed back by hand, character for character
    await pick("Shop");
    await field(page).fill("");
    await card(page, shop[0]!).click();
    await field(page).fill("");
    await page.keyboard.type(shop[0]!);
    expect(await field(page).inputValue()).toBe(shop[0]);
    await pick("Orders");
    expect(await field(page).inputValue(), "the person has edited it").toBe(shop[0]);
    // the same source
    await pick("Shop");
    await field(page).fill("");
    await card(page, shop[0]!).click();
    await pick("Shop");
    expect(await field(page).inputValue()).toBe(shop[0]);
    expect(requests.filter((r) => r.method !== "GET")).toEqual([]);
    await context.close();
  });
});

describe("the line and the button", () => {
  beforeEach(async (ctx) => {
    if (!(await fresh(true))) ctx.skip();
  });

  it("under a question: after its options, only a ghost s button 'Change source' with a chevron, its text on the answer's axis, no source name; Tab goes from the options to the button and on to the box", async () => {
    const d = await seed(ids.Shop!, [["Sales by region", ask("Which column do you mean?")]]);
    const { page, context } = await open(`#/dashboards/${d.id}`);
    const answer = panel(page).getByText("Which column do you mean?");
    await answer.waitFor();
    await changeBtn(page).waitFor();
    await noSourceText(page);
    expect((await changeBtn(page).innerText()).trim()).toBe("Change source");
    expect(await changeBtn(page).locator("svg").count(), "a chevron").toBe(1);
    const opt = panel(page).getByRole("button", { name: "revenue", exact: true });
    const textLeft = (l: Any) =>
      l.evaluate((e: Element) => {
        const walker = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
        for (let t = walker.nextNode(); t; t = walker.nextNode()) {
          if (!t.textContent?.trim()) continue;
          const r = document.createRange();
          r.selectNodeContents(t);
          return r.getClientRects()[0]!.left;
        }
        return -1;
      });
    const [oy, by, chev] = await Promise.all([opt.boundingBox(), changeBtn(page).boundingBox(), changeBtn(page).locator("svg").boundingBox()]);
    expect(by!.y, "under the options").toBeGreaterThan(oy!.y + oy!.height - 1);
    expect(by!.height, "size s").toBeCloseTo(28, 0);
    const ax = await textLeft(answer);
    expect(Math.abs((await textLeft(changeBtn(page))) - ax), "the text is on the answer's axis").toBeLessThanOrEqual(1);
    expect(Math.abs(ax - by!.x - 8), "the button starts 8 px left of the answer").toBeLessThanOrEqual(1);
    expect(chev!.x, "the chevron is at the right of the text").toBeGreaterThan(await textLeft(changeBtn(page)));
    expect(chev!.x + chev!.width / 2).toBeGreaterThan(by!.x + by!.width / 2);
    expect(await changeBtn(page).evaluate((e: Element) => getComputedStyle(e).backgroundColor), "ghost").toBe("rgba(0, 0, 0, 0)");
    // keyboard: the last option, then the button, then the message box
    await opt.focus();
    await page.keyboard.press("Tab");
    expect(await focused(changeBtn(page))).toBe(true);
    await page.keyboard.press("Tab");
    let reached = false;
    await changeBtn(page).focus();
    for (let i = 0; i < 3 && !reached; i++) {
      await page.keyboard.press("Tab");
      reached = await focused(box(page));
    }
    expect(reached, "the message box follows the button").toBe(true);
    // Enter opens the menu, and after a choice focus is in the box
    await changeBtn(page).focus();
    await page.keyboard.press("Enter");
    await search(page).waitFor();
    await page.keyboard.press("Escape");
    await changeBtn(page).focus();
    await page.keyboard.press("Space");
    await search(page).waitFor();
    await row(page, "CRM").click();
    await settle(page);
    expect(await focused(box(page))).toBe(true);
    await context.close();
  });

  it("under a plain text with no options", async () => {
    const d = await seed(ids.Shop!, [["Revenue by region", text("There is no such data in this source.")]]);
    const { page, context } = await open(`#/dashboards/${d.id}`);
    await panel(page).getByText("There is no such data in this source.").waitFor();
    await noSourceText(page);
    expect(await changeBtn(page).count()).toBe(1);
    await context.close();
  });

  it("the menu is the picker of the start screen: rows with meta, the current source checked, the admin actions under a divider", async () => {
    const d = await seed(ids.Shop!, [["Revenue by region", text("No such data.")]]);
    const { page, context } = await open(`#/dashboards/${d.id}`);
    await changeBtn(page).click();
    await search(page).waitFor();
    const names = await page.locator("[role=option][title]").evaluateAll((els: HTMLElement[]) => els.map((e) => e.getAttribute("title")));
    expect(names).toEqual(expect.arrayContaining(["CRM", "Orders", "Shop"]));
    expect(await row(page, "Shop").getAttribute("aria-selected")).toBe("true");
    expect(await page.getByRole("option", { name: "Upload CSV…" }).count()).toBe(1);
    expect(await page.getByRole("option", { name: "Connect database…" }).count()).toBe(1);
    await context.close();
  });

  it("not shown: the latest answer has changes (the dashboard has a widget), the dashboard had a widget (emptied again), a turn running, a failed turn", async () => {
    // has a widget
    const w = await seed(ids.Shop!, [["Count the rows", json({ outcome: "changes", text: "Added a count.", widgets: [KPI("rows")] })]]);
    let o = await open(`#/dashboards/${w.id}`);
    await o.page.getByText("Added a count.").waitFor();
    expect(await changeBtn(o.page).count()).toBe(0);
    await o.context.close();
    // emptied again, with its conversation: locked
    const cur = (await svc().api("GET", `/api/v1/dashboards/${w.id}`)).body;
    await svc().api("PUT", `/api/v1/dashboards/${w.id}`, { baseVersion: cur.version, dashboard: { version: 2, title: w.title, widgets: [] } });
    svc().script([text("Nothing to add.")]);
    await svc().api("POST", `/api/v1/dashboards/${w.id}/chat`, { message: "What now?", baseVersion: cur.version + 1 });
    o = await open(`#/dashboards/${w.id}`);
    await o.page.getByText("Nothing to add.").waitFor();
    expect(await changeBtn(o.page).count()).toBe(0);
    await o.context.close();
    // a turn runs: gone while it runs, back when the answer settles
    const d = await seed(ids.Shop!, [["Revenue by region", text("No such data.")]]);
    o = await open(`#/dashboards/${d.id}`);
    await changeBtn(o.page).waitFor();
    svc().script([later({ outcome: "message", text: "Second answer." }, 2500)]);
    await box(o.page).fill("Another request");
    await box(o.page).press("Enter");
    await o.page.getByText("Working on your request").waitFor();
    expect(await changeBtn(o.page).count()).toBe(0);
    await o.page.getByText("Second answer.").waitFor({ timeout: 10_000 });
    await changeBtn(o.page).waitFor();
    await metaName(o.page, "Shop");
    await noSourceText(o.page);
    await o.context.close();
    // a failed turn
    const f = await seed(ids.Shop!, [["Revenue by region", text("No such data.")]]);
    o = await open(`#/dashboards/${f.id}`, { before: (p: Any) => p.route("**/api/v1/dashboards/*/chat", (r: Any) => (r.request().method() === "POST" ? r.abort("connectionreset") : r.continue())) });
    await changeBtn(o.page).waitFor();
    await box(o.page).fill("This one fails");
    await box(o.page).press("Enter");
    await settle(o.page, 1500);
    expect(await changeBtn(o.page).count()).toBe(0);
    await o.context.close();
  });

  it("not shown for a person who cannot send messages (a viewer)", async () => {
    const d = await seed(ids.Shop!, [["Revenue by region", text("No such data.")]]);
    const { page, context } = await open(`#/dashboards/${d.id}`, { role: "viewer" });
    await panel(page).getByText("No such data.").waitFor();
    expect(await changeBtn(page).count()).toBe(0);
    await context.close();
  });
});

describe("one source only", () => {
  beforeEach(async (ctx) => {
    if (!(await fresh(false))) ctx.skip();
  });

  it("an admin sees the line and the button; the menu holds the current source with the check and, under a divider, the two actions", async () => {
    const d = await seed(ids.Shop!, [["Revenue by region", text("No such data.")]]);
    const { page, context } = await open(`#/dashboards/${d.id}`);
    await changeBtn(page).waitFor();
    await changeBtn(page).click();
    await search(page).waitFor();
    expect(await page.locator("[role=option][title]").evaluateAll((els: HTMLElement[]) => els.map((e) => e.getAttribute("title")))).toEqual(["Shop"]);
    expect(await row(page, "Shop").getAttribute("aria-selected")).toBe("true");
    expect(await page.getByRole("option", { name: "Upload CSV…" }).count()).toBe(1);
    expect(await page.getByRole("option", { name: "Connect database…" }).count()).toBe(1);
    await context.close();
  });

  it("an editor who is not an admin sees neither the line nor the button", async () => {
    const d = await seed(ids.Shop!, [["Revenue by region", text("No such data.")]]);
    const { page, context } = await open(`#/dashboards/${d.id}`, { role: "editor" });
    await panel(page).getByText("No such data.").waitFor();
    await settle(page);
    expect(await changeBtn(page).count()).toBe(0);
    await context.close();
  });
});

describe("choosing another source in the chat", () => {
  beforeEach(async (ctx) => {
    if (!(await fresh(true))) ctx.skip();
  });

  it("stays in the chat: one POST /source with the version and the source, no chat POST, options gone, text and messages stay, the meta line follows, the canvas still waits, no source name in the chat, the request is in the focused box with the caret at its end, no version, no toast; a reload shows the new source and an empty box", async () => {
    const d = await seed(ids.Shop!, [["Revenue by region", ask("Which column do you mean?")]]);
    const { page, context, requests } = await open(`#/dashboards/${d.id}`);
    await changeBtn(page).waitFor();
    expect(await box(page).inputValue()).toBe("");
    await panel(page).getByRole("button", { name: "revenue", exact: true }).waitFor();
    await choose(page, "CRM");
    await metaName(page, "CRM");
    expect(sourcePosts(requests)).toHaveLength(1);
    expect(sourcePosts(requests)[0]!.body).toEqual({ baseVersion: d.version, sourceId: ids.CRM });
    expect(chatPosts(requests)).toHaveLength(0);
    expect(requests.filter((r) => r.method === "PUT")).toHaveLength(0);
    expect(await panel(page).getByRole("button", { name: "revenue", exact: true }).count(), "options of the old source are gone").toBe(0);
    expect(await panel(page).getByRole("button", { name: "region", exact: true }).count()).toBe(0);
    const pt = await ptext(page);
    expect(pt).toContain("Which column do you mean?");
    expect(pt).toContain("Revenue by region");
    expect(pt).not.toMatch(/Source changed|changed the source/i);
    await metaName(page, "CRM");
    await noSourceText(page);
    expect(((await page.locator("main").innerText()) ?? "").replace(/\s+/g, " ")).toContain("CRM");
    // after a question the canvas does not change: the waiting line, no idea cards
    await page.locator("main").getByText("Answer in Ask AI, and your first widget will appear here.", { exact: true }).waitFor();
    expect(await ideas(page).count(), "no idea cards").toBe(0);
    expect(await box(page).inputValue()).toBe("Revenue by region");
    expect(await focused(box(page))).toBe(true);
    expect(await box(page).evaluate((e: HTMLTextAreaElement) => [e.selectionStart, e.selectionEnd])).toEqual(["Revenue by region".length, "Revenue by region".length]);
    expect(await versionsOf(d.id), "no version").toBe(1);
    expect(await page.locator("[role=status], [role=alert]").filter({ hasText: /source/i }).count(), "no toast").toBe(0);
    expect((await svc().api("GET", `/api/v1/dashboards/${d.id}`)).body.sourceId).toBe(ids.CRM);
    // reload: the same messages, no mark, the new source, the box empty
    await page.reload();
    await page.getByText("Which column do you mean?").waitFor();
    await changeBtn(page).waitFor();
    await metaName(page, "CRM");
    await noSourceText(page);
    expect(await box(page).inputValue()).toBe("");
    const t = await ptext(page);
    expect(t).toContain("Revenue by region");
    expect(t).not.toMatch(/Source changed/i);
    // the button is still offered (a source can change again before any widget)
    expect(await changeBtn(page).count()).toBe(1);
    await context.close();
  });

  it("the field already has text: it stays and the earlier request is not put back", async () => {
    const d = await seed(ids.Shop!, [["Revenue by region", text("No such data.")]]);
    const { page, context, requests } = await open(`#/dashboards/${d.id}`);
    await changeBtn(page).waitFor();
    await box(page).fill("Orders by status");
    await choose(page, "Orders");
    await metaName(page, "Orders");
    await expectIdeas(page, await suggestions(ids.Orders!)); // after a text answer the canvas ideas follow the new source
    expect(await box(page).inputValue()).toBe("Orders by status");
    expect(chatPosts(requests)).toHaveLength(0);
    await context.close();
  });

  it("a request sent from an option button: the box stays empty and nothing is sent", async () => {
    const d = await seed(ids.Shop!, [["Revenue by region", ask("Which column do you mean?")]]);
    const { page, context, requests } = await open(`#/dashboards/${d.id}`);
    svc().script([text("There is no such column.")]);
    await panel(page).getByRole("button", { name: "revenue", exact: true }).click();
    await panel(page).getByText("There is no such column.").waitFor();
    await changeBtn(page).waitFor();
    await choose(page, "CRM");
    await metaName(page, "CRM");
    expect(await box(page).inputValue()).toBe("");
    expect(chatPosts(requests)).toHaveLength(1);
    await context.close();
  });

  it("a request sent from an idea card with no change: the box stays empty, the options go, nothing more is sent", async () => {
    const shop = await suggestions(ids.Shop!);
    const { page, context, requests } = await open("#/dashboards/new");
    svc().script([ask("Which one?", ["a-opt", "b-opt"])]);
    await card(page, shop[0]!).click();
    await field(page).press("Enter");
    await panel(page).getByText("Which one?").waitFor();
    await changeBtn(page).waitFor();
    await choose(page, "CRM");
    await metaName(page, "CRM");
    expect(await box(page).inputValue()).toBe("");
    expect(await panel(page).getByRole("button", { name: "a-opt", exact: true }).count()).toBe(0);
    expect(chatPosts(requests)).toHaveLength(1);
    await context.close();
  });

  it("an idea that the person edited before sending counts as typed: it returns to the box", async () => {
    const shop = await suggestions(ids.Shop!);
    const { page, context } = await open("#/dashboards/new");
    svc().script([text("No such data.")]);
    await card(page, shop[0]!).click();
    await page.waitForTimeout(500); // the caret is set to the end shortly after the click: typing at once can land in the middle (reported)
    await field(page).press("End");
    await page.keyboard.type(" by quarter");
    await field(page).press("Enter");
    await panel(page).getByText("No such data.").waitFor();
    await changeBtn(page).waitFor();
    await choose(page, "Orders");
    await metaName(page, "Orders");
    expect(await box(page).inputValue()).toBe(`${shop[0]} by quarter`);
    await context.close();
  });

  it("the source change can be repeated: the line follows each choice and the chat keeps growing", async () => {
    const d = await seed(ids.Shop!, [["Revenue by region", text("No such data.")]]);
    const { page, context, requests } = await open(`#/dashboards/${d.id}`);
    await changeBtn(page).waitFor();
    await choose(page, "CRM");
    await metaName(page, "CRM");
    await choose(page, "Orders");
    await metaName(page, "Orders");
    expect(sourcePosts(requests)).toHaveLength(2);
    expect(await box(page).inputValue(), "the box already has text the second time").toBe("Revenue by region");
    expect(await versionsOf(d.id)).toBe(1);
    await context.close();
  });

  it("the call changes nothing on the page until it answers, and the button is disabled while it runs", async () => {
    const d = await seed(ids.Shop!, [["Revenue by region", ask("Which column do you mean?")]]);
    let release: () => void = () => undefined;
    const gate = new Promise<void>((ok) => (release = ok));
    const { page, context } = await open(`#/dashboards/${d.id}`, {
      before: (p: Any) => p.route("**/api/v1/dashboards/*/source", async (r: Any) => { await gate; await r.continue(); }),
    });
    await changeBtn(page).waitFor();
    const before = await ptext(page);
    await choose(page, "CRM");
    await settle(page, 600);
    expect(await changeBtn(page).isDisabled(), "disabled while it runs").toBe(true);
    expect(await ptext(page), "nothing changed yet").toBe(before);
    expect(await box(page).inputValue()).toBe("");
    release();
    await metaName(page, "CRM");
    expect(await changeBtn(page).isDisabled()).toBe(false);
    await context.close();
  });

  it("the server refuses with 409 source_locked: the old source and the options stay and the error is shown in the panel", async () => {
    const d = await seed(ids.Shop!, [["Revenue by region", ask("Which column do you mean?")]]);
    const { page, context } = await open(`#/dashboards/${d.id}`, {
      before: (p: Any) => p.route("**/api/v1/dashboards/*/source", (r: Any) => r.fulfill({ status: 409, contentType: "application/json", body: JSON.stringify({ error: "source_locked" }) })),
    });
    await changeBtn(page).waitFor();
    await choose(page, "CRM");
    await panel(page).getByText("This dashboard has had a widget, so its source can no longer change.").waitFor();
    await metaName(page, "Shop");
    await noSourceText(page);
    expect(await panel(page).getByRole("button", { name: "revenue", exact: true }).count()).toBe(1);
    expect(await box(page).inputValue()).toBe("");
    await context.close();
  });

  it("choosing the current source again changes nothing", async () => {
    const d = await seed(ids.Shop!, [["Revenue by region", ask("Which column do you mean?")]]);
    const { page, context } = await open(`#/dashboards/${d.id}`);
    await changeBtn(page).waitFor();
    await choose(page, "Shop");
    await settle(page);
    await metaName(page, "Shop");
    await noSourceText(page);
    expect(await panel(page).getByRole("button", { name: "revenue", exact: true }).count()).toBe(1);
    expect(await box(page).inputValue()).toBe("");
    await context.close();
  });

  it("no flash and no jump: the panel stays mounted, the start screen never shows, the earlier messages and the canvas keep their place, and the state is written once", async () => {
    const d = await seed(ids.Shop!, [["Revenue by region", ask("Which column do you mean?")]]);
    const { page, context } = await open(`#/dashboards/${d.id}`);
    await changeBtn(page).waitFor();
    const firstMsg = panel(page).getByText("Revenue by region").first();
    const answer = panel(page).getByText("Which column do you mean?");
    const gap0 = (await answer.boundingBox())!.y - (await firstMsg.boundingBox())!.y;
    const mainBox0 = (await page.locator("main").boundingBox())!;
    const handle = await panel(page).elementHandle();
    await page.evaluate((el: HTMLElement) => {
      const w = window as Any;
      w.__seen = { start: false, panelGone: false, empty: 0 };
      const tick = () => {
        if (document.body.innerText.includes("Describe the dashboard you want")) w.__seen.start = true;
        if (!el.isConnected) w.__seen.panelGone = true;
        else if (w.__armed && !/Change source/.test(el.innerText) && /Revenue by region/.test(el.innerText)) w.__seen.empty++;
        w.__raf = requestAnimationFrame(tick);
      };
      w.__raf = requestAnimationFrame(tick);
    }, handle);
    await page.evaluate(() => ((window as Any).__armed = true));
    await choose(page, "CRM");
    await metaName(page, "CRM");
    await settle(page, 700);
    const seen = await page.evaluate(() => (window as Any).__seen);
    expect(seen.start, "the start screen never flashes").toBe(false);
    expect(seen.panelGone, "the panel is never removed").toBe(false);
    expect(await handle!.evaluate((e: Element) => e.isConnected), "the same panel element").toBe(true);
    expect(seen.empty, "the line is never missing between the old and the new one").toBe(0);
    // the options go, so the conversation (bottom-anchored) may sit lower as a whole; the messages keep their distance from each other
    const gap1 = (await answer.boundingBox())!.y - (await firstMsg.boundingBox())!.y;
    expect(Math.abs(gap1 - gap0), "the earlier messages do not move against each other").toBeLessThanOrEqual(1);
    const mainBox1 = (await page.locator("main").boundingBox())!;
    expect(Math.abs(mainBox1.x - mainBox0.x) + Math.abs(mainBox1.width - mainBox0.width), "the page frame does not move").toBeLessThanOrEqual(1);
    await context.close();
  });
});

describe("a restricted old source", () => {
  beforeEach(async (ctx) => {
    if (!(await fresh(true))) ctx.skip();
  });

  it("the chat is cleared and the start screen opens with the new source in the trigger and the request in the focused field", async () => {
    const d = await seed(ids.Finance!, [["Revenue by region", text("No such data.")]]);
    const { page, context, requests } = await open(`#/dashboards/${d.id}`);
    await changeBtn(page).waitFor();
    await choose(page, "CRM");
    await field(page).waitFor();
    expect(await panel(page).count(), "no panel on the start screen").toBe(0);
    expect((await trigger(page).innerText()).trim()).toBe("CRM");
    expect(await field(page).inputValue()).toBe("Revenue by region");
    expect(await focused(field(page))).toBe(true);
    expect(sourcePosts(requests)).toHaveLength(1);
    expect(chatPosts(requests)).toHaveLength(0);
    expect((await svc().api("GET", `/api/v1/dashboards/${d.id}/chat`)).body.messages).toEqual([]);
    expect(await versionsOf(d.id)).toBe(1);
    await expectIdeas(page, await suggestions(ids.CRM!));
    await context.close();
  });

  it("a request sent from an option button leaves the field empty", async () => {
    const d = await seed(ids.Finance!, [["Revenue by region", ask("Which column do you mean?", ["ledger", "balance"])]]);
    const { page, context } = await open(`#/dashboards/${d.id}`);
    svc().script([text("Not here.")]);
    await panel(page).getByRole("button", { name: "ledger", exact: true }).click();
    await panel(page).getByText("Not here.").waitFor();
    await changeBtn(page).waitFor();
    await choose(page, "CRM");
    await field(page).waitFor();
    expect(await field(page).inputValue()).toBe("");
    expect((await trigger(page).innerText()).trim()).toBe("CRM");
    await context.close();
  });
});

