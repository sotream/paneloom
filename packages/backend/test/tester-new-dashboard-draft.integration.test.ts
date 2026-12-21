import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createFixtures, json, SRC_URL, startService, TOKEN, type Service } from "./api-harness.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box browser tests of the drafts of new-dashboard-draft, updated to the change dashboard-start-screen (specs
 * dashboard-start-screen, app-navigation, chat-panel, source-screens, roles). The real backend serves the built app; the model
 * is the harness's scripted fake. Skipped without a build of the app or a browser. A draft shows the start screen: no Ask AI
 * panel, the field named by its heading "Describe the dashboard you want", the source trigger (button "Data source <name>")
 * inside it. On send the page switches to the panel layout (region "Ask AI", box "Message to Ask AI"). The draft title is
 * subtle text in the header, edited by the pencil "Rename dashboard" or a click on it. The send button is the button with
 * aria-disabled="true" while it cannot send, and a button named "Send" while it can.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
const sb = (p: string) => pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules", p)).href;
const UUID = "[0-9a-f-]{36}";
let pw: Any;
let browser: Any;
let s: Service | undefined;
let ready = false;
let started = false;

/** A service on a fresh database with the named sources (all on the crm fixture schema). */
async function fresh(names: string[]): Promise<Record<string, string>> {
  if (!ready) {
    if (!existsSync(resolve(dist, "index.html"))) return console.warn("tester-new-dashboard-draft: skipped, packages/frontend/dist is not built"), {};
    try {
      pw ??= await import(sb("playwright-core/index.mjs"));
      browser ??= await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
    } catch (e) {
      return console.warn(`tester-new-dashboard-draft: skipped, no browser (${String(e).split("\n")[0]})`), {};
    }
    ready = true;
  }
  if (!started) await createFixtures();
  started = true;
  await s?.stop();
  s = await startService({ STATIC_DIR: dist });
  const ids: Record<string, string> = {};
  for (const name of names) {
    const r = await s.api("POST", "/api/v1/sources", { name, key: name.toLowerCase(), type: "postgres", url: SRC_URL, schema: "crm" });
    expect(r.status).toBe(201);
    ids[name] = r.body.id;
  }
  return ids;
}
afterAll(async () => {
  await browser?.close();
  await s?.stop();
});
const svc = () => s!;

type Req = { method: string; url: string; body: Any };
async function open(hash: string, opts: { role?: string } = {}) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
  const page = await context.newPage();
  await signInWithToken(page, `http://127.0.0.1:${svc().port}`, TOKEN);
  if (opts.role)
    await page.route("**/api/v1/session", async (route: Any) => {
      const res = await route.fetch();
      const body = await res.json();
      body.actor = { ...body.actor, role: opts.role };
      await route.fulfill({ response: res, json: body });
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
  const dashCalls: string[] = [];
  page.on("response", (r: Any) => {
    if (r.url().includes("/api/v1/dashboards")) dashCalls.push(`${r.request().method()} ${r.url()} ${r.status()}`);
  });
  page.__dashCalls = dashCalls;
  await page.goto(`http://127.0.0.1:${svc().port}/${hash}`);
  await page.getByRole("navigation").first().waitFor();
  await page.waitForTimeout(800);
  page.setDefaultTimeout(8000);
  return { page, context, requests };
}
const panel = (page: Any) => page.getByRole("complementary", { name: "Ask AI" });
/** The message box of the panel layout (after the first send). */
const pbox = (page: Any) => page.getByRole("textbox", { name: "Message to Ask AI" });
/** The field of the start screen, named by its heading. */
const box = (page: Any) => page.getByRole("textbox", { name: "Describe the dashboard you want" });
const titleField = (page: Any) => page.getByPlaceholder("Untitled dashboard");
const titleHeading = (page: Any) => page.getByRole("heading", { level: 1 });
const titleText = async (page: Any): Promise<string> => (((await titleHeading(page).innerText()) ?? "").trim());
/** Edit the header title: the pencil, type, Enter (on a draft nothing is stored). */
async function setTitle(page: Any, text: string) {
  await page.getByRole("button", { name: "Rename dashboard" }).click();
  await titleField(page).fill(text);
  await titleField(page).press("Enter");
}
const ideas = (page: Any) => page.getByRole("group", { name: "Ideas" });
const picker = (page: Any) => page.getByRole("button", { name: /^Data source/ });
const stores = (reqs: Req[]) => reqs.filter((r) => r.method === "POST" && /\/api\/v1\/dashboards$/.test(r.url));
const puts = (reqs: Req[]) => reqs.filter((r) => r.method === "PUT");
const chatPosts = (reqs: Req[]) => reqs.filter((r) => r.method === "POST" && r.url.endsWith("/chat"));
/** Waits for the stored dashboard's URL; on a timeout logs what the page and the API showed (a CI-only timeout seen once), then rethrows. */
async function toStored(page: Any) {
  try {
    await page.waitForURL(new RegExp(`#/dashboards/${UUID}$`));
  } catch (e) {
    const text = async (loc: Any) => loc.innerText({ timeout: 1000 }).catch(() => "(none)");
    const active = await page
      .evaluate(() => {
        const a = document.activeElement as HTMLElement | null;
        return a ? `${a.tagName.toLowerCase()} role=${a.getAttribute("role")} aria-label=${a.getAttribute("aria-label")} text=${(a.textContent ?? "").slice(0, 60)}` : "(none)";
      })
      .catch(() => "(unavailable)");
    const shot = resolve(tmpdir(), `new-dashboard-draft-${Date.now()}.png`);
    await page.screenshot({ path: shot }).catch(() => undefined);
    console.error(
      [
        `waitForURL timed out: url=${page.url()}`,
        `dashboards calls: ${JSON.stringify(page.__dashCalls ?? [])}`,
        `panel: ${await text(panel(page))}`,
        `start screen: ${await text(page.getByRole("heading", { name: /^(Describe the dashboard you want|Start with your data)$/ }))}`,
        `activeElement: ${active}`,
        `screenshot: ${shot}`,
      ].join("\n"),
    );
    throw e;
  }
}
const settle = (page: Any, ms = 500) => page.waitForTimeout(ms);
const topNew = (page: Any) => page.getByRole("button", { name: "New dashboard" }).or(page.getByRole("link", { name: "New dashboard" })).first();
const navLink = (page: Any, name: string) => page.getByRole("navigation").first().getByRole("link", { name, exact: true });
const dashboards = async (): Promise<Any[]> => {
  const b = (await svc().api("GET", "/api/v1/dashboards")).body;
  return b.dashboards ?? b;
};
const sources = async (): Promise<Any[]> => {
  const b = (await svc().api("GET", "/api/v1/sources")).body;
  return b.sources ?? b;
};
const say = (text: string) => json({ outcome: "message", text });
const goNew = async (page: Any) => {
  await topNew(page).click();
  await page.waitForURL(/#\/dashboards\/new$/);
  await page.getByRole("heading", { name: /^(Describe the dashboard you want|Start with your data)$/ }).waitFor();
  await settle(page);
};
const sendBtn = (page: Any) => page.getByRole("button", { name: /^Send/ });
const disabledSend = (page: Any) => page.locator('button[aria-disabled="true"]');
const boxDisabled = (page: Any) => box(page).evaluate((el: HTMLTextAreaElement) => el.disabled || el.readOnly || el.getAttribute("aria-disabled") === "true");
const focused = (loc: Any): Promise<boolean> => loc.evaluate((e: HTMLElement) => e === document.activeElement);
/** A POST /dashboards held until released, so the instant switch can be observed before any answer. */
async function holdStore(page: Any) {
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  await page.route(new RegExp("/api/v1/dashboards$"), async (route: Any) => {
    if (route.request().method() === "POST") await gate;
    await route.continue();
  });
  return release;
}

/** The name shown as chosen in the source trigger of the start screen (its text); never "Choose a source". */
const chosen = async (page: Any): Promise<string> => (((await picker(page).textContent()) ?? "").trim());
/** The source rows of the open menu (not the actions): the row's title is the whole name. */
const rows = (page: Any) => page.getByRole("listbox").locator("[role=option][title]");
async function pickerOptions(page: Any): Promise<string[]> {
  await picker(page).click();
  await rows(page).first().waitFor();
  const names = await rows(page).evaluateAll((els: HTMLElement[]) => els.map((e) => e.getAttribute("title") ?? ""));
  await page.keyboard.press("Escape");
  return names;
}
async function choose(page: Any, name: string) {
  await picker(page).click();
  await page.getByRole("listbox").locator(`[role=option][title="${name}"]`).click();
  await settle(page, 300);
}
const storageDump = (page: Any) => page.evaluate(() => JSON.stringify({ l: { ...localStorage }, s: { ...sessionStorage }, u: location.href }));
const historyLen = (page: Any): Promise<number> => page.evaluate(() => history.length);

const PANEL_STEP = "Working on your request";

describe("a new dashboard is a draft (one source)", () => {
  let shop = "";
  beforeEach(async (ctx) => {
    shop = (await fresh(["Shop"])).Shop ?? "";
    if (!ready) ctx.skip();
  });

  it("a new dashboard shows the start screen: no Ask AI panel or button, no meta row, heading, line, field, source trigger, ideas, no old copy", async () => {
    const { page, context, requests } = await open("#/dashboards/new");
    expect(await panel(page).count()).toBe(0);
    expect(await page.getByRole("region", { name: "Ask AI" }).count()).toBe(0);
    expect(await page.getByRole("button", { name: "Open Ask AI" }).count()).toBe(0);
    expect(await page.getByRole("heading", { level: 2, name: "Describe the dashboard you want" }).count()).toBe(1);
    await page.getByText("Paneloom picks the widgets and shows the query behind every number.").waitFor();
    expect(await box(page).getAttribute("placeholder")).toMatch(/^(e\.g\. revenue by month and the latest orders|Describe the dashboard you want, or type \/ for ideas)$/); // ask-ai-ideas-menu replaces the placeholder: either text passes here; the new one is pinned in tester-ask-ai-ideas-menu-ui
    expect(await focused(box(page))).toBe(true);
    expect(await chosen(page)).toBe("Shop");
    expect(await picker(page).getAttribute("title")).toBe("Shop");
    await ideas(page).getByRole("button").first().waitFor({ timeout: 10_000 });
    expect(await ideas(page).getByRole("button").count()).toBeLessThanOrEqual(4);
    const text = (await page.locator("body").innerText()) ?? "";
    for (const gone of ["Choose a source", "Visible to everyone with access to this dashboard.", "This dashboard is saved with your first request.", "Start with\n", "Connect Postgres"]) expect(text, gone).not.toContain(gone);
    expect(text).not.toMatch(/building the first widgets|\bwidgets? · /);
    expect(await page.locator("#ask-ai-source").count()).toBe(0);
    expect(requests).toEqual([]);
    await context.close();
  });

  it("an idea card puts its text into the field, caret at the end, focus in the field, and sends nothing", async () => {
    const { page, context, requests } = await open("#/dashboards/new");
    const card = ideas(page).getByRole("button").first();
    await card.waitFor({ timeout: 10_000 });
    const text = ((await card.getAttribute("title")) ?? (await card.innerText())).trim();
    await box(page).fill("something else");
    await card.click();
    expect(await box(page).inputValue()).toBe(text);
    expect(await focused(box(page))).toBe(true);
    expect(await box(page).evaluate((e: HTMLTextAreaElement) => e.selectionStart === e.value.length && e.selectionEnd === e.value.length)).toBe(true);
    await settle(page, 600);
    expect(requests).toEqual([]);
    await context.close();
  });

  it("a stored dashboard that never had a turn shows the start screen with the stored header and no Ask AI panel", async () => {
    const r = await svc().api("POST", "/api/v1/dashboards", { sourceId: shop, dashboard: { version: 2, title: "Never asked", widgets: [] } });
    expect(r.status).toBe(201);
    const { page, context } = await open(`#/dashboards/${r.body.id}`);
    await page.getByRole("heading", { name: "Describe the dashboard you want" }).waitFor();
    expect(await panel(page).count()).toBe(0);
    expect(await page.getByRole("button", { name: "Open Ask AI" }).count()).toBe(0);
    expect(await titleText(page)).toBe("Never asked");
    expect(await page.getByRole("button", { name: "Dashboard actions" }).count()).toBe(1);
    await context.close();
  });

  it("opening New dashboard sends no POST or PUT and lists nothing new; repeated presses keep one draft", async () => {
    const before = (await dashboards()).length;
    const { page, context, requests } = await open("#/dashboards");
    await topNew(page).click();
    await page.waitForURL(/#\/dashboards\/new$/);
    await settle(page);
    await topNew(page).click();
    await topNew(page).click();
    await settle(page, 800);
    expect(page.url()).toMatch(/#\/dashboards\/new$/);
    expect(requests.filter((r) => r.url.includes("/dashboards") && r.method !== "GET")).toEqual([]);
    expect(await page.getByRole("button", { name: "Rename dashboard" }).count()).toBe(1);
    expect(await box(page).count()).toBe(1);
    expect(await panel(page).count()).toBe(0);
    expect((await dashboards()).length).toBe(before);
    await context.close();
  });

  it("New dashboard on a draft keeps its title and message and sends nothing", async () => {
    const { page, context, requests } = await open("#/dashboards/new");
    await setTitle(page, "Sales");
    await box(page).fill("Deals by stage");
    await topNew(page).click();
    await settle(page);
    expect(await titleText(page)).toBe("Sales");
    expect(await box(page).inputValue()).toBe("Deals by stage");
    expect(requests).toEqual([]);
    await context.close();
  });

  it("a draft header: title 'Untitled dashboard' as text, pencil after it, no Dashboard actions button, no back link, no meta row, no Draft/Unsaved mark", async () => {
    const { page, context } = await open("#/dashboards/new");
    expect(await page.getByRole("button", { name: "Dashboard actions" }).count()).toBe(0);
    expect(await titleText(page)).toBe("Untitled dashboard");
    expect(await titleField(page).count()).toBe(0);
    expect(await page.getByRole("button", { name: "Rename dashboard" }).count()).toBe(1);
    expect(await page.getByRole("link", { name: /^Dashboards$/ }).filter({ hasNot: page.locator("nav") }).count()).toBeLessThanOrEqual(1);
    expect(((await page.locator("body").innerText()) ?? "")).not.toMatch(/\bdraft\b|\bunsaved\b/i);
    await context.close();
  });

  it("a click on the draft title, like the pencil, opens the title field (empty, placeholder), nothing is sent", async () => {
    const { page, context, requests } = await open("#/dashboards/new");
    await titleHeading(page).click();
    await titleField(page).waitFor();
    expect(await titleField(page).inputValue()).toBe("");
    expect(await focused(titleField(page))).toBe(true);
    await titleField(page).fill("Typed");
    await titleField(page).press("Enter");
    expect(await titleText(page)).toBe("Typed");
    await page.getByRole("button", { name: "Rename dashboard" }).click();
    await titleField(page).waitFor();
    expect(await titleField(page).inputValue()).toBe("Typed");
    expect(requests).toEqual([]);
    await context.close();
  });

  it("the first request switches at once to the panel layout (before any answer): region Ask AI with the message and 'Working on your request', start screen gone, meta line, focus in the empty panel box", async () => {
    svc().script([say("Here you go.")]);
    const { page, context } = await open("#/dashboards/new");
    const release = await holdStore(page);
    await box(page).fill("Revenue per month");
    await box(page).press("Enter");
    await panel(page).waitFor();
    expect(page.url()).toMatch(/#\/dashboards\/new$/); // nothing answered yet
    await panel(page).getByText("Revenue per month").waitFor();
    await panel(page).getByText(PANEL_STEP).waitFor();
    expect(await page.getByRole("heading", { name: "Describe the dashboard you want" }).count()).toBe(0);
    expect(await page.getByText("Reading your request").count()).toBe(0);
    await page.getByText("Shop · building the first widgets").waitFor();
    expect(await pbox(page).inputValue()).toBe("");
    expect(await focused(pbox(page))).toBe(true);
    // the canvas stays empty: no illustration, no skeleton, no widget, no start-screen cards
    expect(await ideas(page).count()).toBe(0);
    expect(await page.locator("main img, main svg[role=img]").count()).toBe(0);
    expect(await panel(page).getByRole("button", { name: /^Data source/ }).count()).toBe(0);
    release();
    await toStored(page);
    await panel(page).getByText("Here you go.").waitFor();
    await context.close();
  });

  it("the first request: one POST /dashboards on the source with the typed title, then the chat POST, the address replaced, ⋯ appears, the source is remembered", async () => {
    svc().script([say("Here you go.")]);
    const { page, context, requests } = await open("#/dashboards");
    await goNew(page);
    const h0 = await historyLen(page);
    await setTitle(page, "  Pipeline  ");
    await box(page).fill("Deals by stage");
    await box(page).press("Enter");
    await toStored(page);
    await panel(page).getByText("Here you go.").waitFor();
    const st = stores(requests);
    expect(st).toHaveLength(1);
    expect(st[0]!.body).toMatchObject({ sourceId: shop, dashboard: { title: "Pipeline", widgets: [] } });
    const id = page.url().split("/").pop()!;
    const cp = chatPosts(requests);
    expect(cp).toHaveLength(1);
    expect(cp[0]!.url).toContain(`/dashboards/${id}/chat`);
    expect(cp[0]!.body).toMatchObject({ message: "Deals by stage" });
    expect(requests.indexOf(st[0]!)).toBeLessThan(requests.indexOf(cp[0]!));
    expect(puts(requests)).toEqual([]);
    expect(await page.evaluate(() => localStorage.getItem("paneloom.newDashboard.source"))).toBe(shop);
    // the history entry was replaced, not added: Back leaves the app's draft/dashboard pair for Dashboards
    expect(await historyLen(page)).toBe(h0);
    await page.goBack();
    await settle(page);
    expect(page.url()).toMatch(/#\/dashboards$/);
    expect(await dashboards()).toHaveLength(1);
    await context.close();
  });

  it("Enter twice, or two presses of the send button, store exactly one dashboard", async () => {
    svc().script([say("ok")]);
    const a = await open("#/dashboards/new");
    await box(a.page).fill("first");
    await box(a.page).press("Enter");
    await a.page.keyboard.press("Enter"); // focus is now in the cleared panel box
    await toStored(a.page);
    await settle(a.page, 800);
    expect(stores(a.requests)).toHaveLength(1);
    await a.context.close();
    const b = await open("#/dashboards/new");
    await box(b.page).fill("second");
    await sendBtn(b.page).click();
    await disabledSend(b.page).click({ force: true, noWaitAfter: true }).catch(() => undefined);
    await toStored(b.page);
    await settle(b.page, 800);
    expect(stores(b.requests)).toHaveLength(1);
    expect(await dashboards()).toHaveLength(2);
    await b.context.close();
  });

  it("an empty or whitespace-only title is stored as Untitled dashboard", async () => {
    for (const typed of ["", "    "]) {
      svc().script([say("ok")]);
      const { page, context, requests } = await open("#/dashboards/new");
      if (typed) await setTitle(page, typed);
      await box(page).fill("anything");
      await box(page).press("Enter");
      await toStored(page);
      expect(stores(requests)[0]!.body.dashboard.title).toBe("Untitled dashboard");
      const got = await svc().api("GET", `/api/v1/dashboards/${page.url().split("/").pop()}`);
      expect(got.body.title ?? got.body.dashboard?.title).toBe("Untitled dashboard");
      await context.close();
    }
  });

  it("a title field accepts no more than the dashboard's title limit", async () => {
    const { page, context } = await open("#/dashboards/new");
    await page.getByRole("button", { name: "Rename dashboard" }).click();
    await titleField(page).fill("x".repeat(500));
    const len = (await titleField(page).inputValue()).length;
    expect(len).toBeGreaterThan(0);
    expect(len).toBeLessThan(500);
    await context.close();
  });

  it("leaving a draft stores nothing and adds nothing to the list", async () => {
    const before = (await dashboards()).length;
    const { page, context, requests } = await open("#/dashboards/new");
    await setTitle(page, "Never stored");
    await box(page).fill("typed, not sent");
    await navLink(page, "Dashboards").click();
    await page.waitForURL(/#\/dashboards$/);
    await settle(page, 800);
    expect(requests).toEqual([]);
    expect((await dashboards()).length).toBe(before);
    expect(await page.getByText("Never stored").count()).toBe(0);
    await context.close();
  });

  it("the store is refused: the panel stays with the error and Retry, the text returns to the panel box, title stays, address still new; sending again works", async () => {
    svc().script([say("fine")]);
    const { page, context, requests } = await open("#/dashboards/new");
    let refuse = true;
    await page.route(new RegExp("/api/v1/dashboards$"), async (route: Any) => {
      if (refuse && route.request().method() === "POST") await route.fulfill({ status: 500, json: { error: "boom" } });
      else await route.continue();
    });
    await setTitle(page, "Keep me");
    await box(page).fill("Keep this message");
    await box(page).press("Enter");
    await panel(page).waitFor();
    await panel(page).getByRole("button", { name: /^Retry/ }).waitFor();
    expect(page.url()).toMatch(/#\/dashboards\/new$/);
    expect(await pbox(page).inputValue()).toBe("Keep this message");
    expect(await titleText(page)).toBe("Keep me");
    expect(await page.getByRole("button", { name: "Dashboard actions" }).count()).toBe(0);
    expect(chatPosts(requests)).toHaveLength(0);
    expect(await dashboards()).toHaveLength(0);
    refuse = false;
    await pbox(page).press("Enter");
    await toStored(page);
    expect((await dashboards())[0].title).toBe("Keep me");
    await context.close();
  });

  it("the store is refused after the person typed in the panel box: what was typed stays, the request text does not overwrite it", async () => {
    const { page, context } = await open("#/dashboards/new");
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    await page.route(new RegExp("/api/v1/dashboards$"), async (route: Any) => {
      if (route.request().method() === "POST") {
        await gate;
        await route.fulfill({ status: 500, json: { error: "boom" } });
      } else await route.continue();
    });
    await box(page).fill("Revenue per month");
    await box(page).press("Enter");
    await pbox(page).waitFor();
    await pbox(page).fill("Orders by status");
    release();
    await panel(page).getByRole("button", { name: /^Retry/ }).waitFor();
    expect(await pbox(page).inputValue()).toBe("Orders by status");
    expect(page.url()).toMatch(/#\/dashboards\/new$/);
    await context.close();
  });

  it("the store succeeds and the chat answer fails: the dashboard stays stored and listed, the address is its id, the error shows", async () => {
    const { page, context } = await open("#/dashboards/new");
    await page.route("**/chat", (route: Any) => route.fulfill({ status: 500, json: { error: "boom" } }));
    await box(page).fill("will fail");
    await box(page).press("Enter");
    await toStored(page);
    await panel(page).getByRole("button", { name: /^Retry/ }).waitFor();
    expect(await dashboards()).toHaveLength(1);
    expect(await page.getByRole("button", { name: "Dashboard actions" }).count()).toBe(1);
    await context.close();
  });

  it("after the store the header shows the ⋯ button with the editor's menu", async () => {
    svc().script([say("ok")]);
    const { page, context } = await open("#/dashboards/new");
    await box(page).fill("go");
    await box(page).press("Enter");
    await toStored(page);
    await page.getByRole("button", { name: "Dashboard actions" }).waitFor();
    await page.getByRole("button", { name: "Dashboard actions" }).click();
    for (const item of ["Copy link", "Rename", "Duplicate", "Delete dashboard"]) expect(await page.getByRole("menuitem", { name: item }).count(), item).toBe(1);
    await context.close();
  });

  it("a stored empty dashboard from before this change stays listed", async () => {
    const r = await svc().api("POST", "/api/v1/dashboards", { sourceId: shop, dashboard: { version: 2, title: "Old empty", widgets: [] } });
    expect(r.status).toBe(201);
    const { page, context } = await open("#/dashboards");
    await page.getByText("Old empty").first().waitFor();
    await context.close();
  });
});

describe("the tab's memory of the draft", () => {
  beforeEach(async (ctx) => {
    await fresh(["Shop"]);
    if (!ready) ctx.skip();
  });

  it("an unsent message and title go into the next draft; nothing is written to storage or the URL", async () => {
    const { page, context, requests } = await open("#/dashboards/new");
    await setTitle(page, "Churn");
    await box(page).fill("Churn per month");
    await navLink(page, "Sources").click();
    await page.waitForURL(/#\/sources$/);
    const dump = await storageDump(page);
    expect(dump).not.toContain("Churn");
    await goNew(page);
    expect(await titleText(page)).toBe("Churn");
    expect(await box(page).inputValue()).toBe("Churn per month");
    const dump2 = await storageDump(page);
    expect(dump2).not.toContain("Churn");
    expect(requests).toEqual([]);
    await context.close();
  });

  it("cleared after the first send: the next draft is empty", async () => {
    svc().script([say("ok")]);
    const { page, context } = await open("#/dashboards/new");
    await setTitle(page, "Sent title");
    await box(page).fill("Sent message");
    await box(page).press("Enter");
    await toStored(page);
    await settle(page);
    await navLink(page, "Dashboards").click();
    await page.waitForURL(/#\/dashboards$/);
    await goNew(page);
    expect(await titleText(page)).toBe("Untitled dashboard");
    expect(await box(page).inputValue()).toBe("");
    await context.close();
  });

  it("cleared on reload, and storage holds neither text", async () => {
    const { page, context } = await open("#/dashboards/new");
    await setTitle(page, "Reload title");
    await box(page).fill("Reload message");
    expect(await storageDump(page)).not.toMatch(/Reload (title|message)/);
    await page.reload();
    await box(page).waitFor();
    await settle(page);
    expect(await titleText(page)).toBe("Untitled dashboard");
    expect(await box(page).inputValue()).toBe("");
    expect(await storageDump(page)).not.toMatch(/Reload (title|message)/);
    await context.close();
  });
});

describe("the source of a draft (several sources)", () => {
  let ids: Record<string, string> = {};
  beforeEach(async (ctx) => {
    ids = await fresh(["CRM", "Shop", "ERP"]); // added in this order: ERP is the most recently added
    if (!ready) ctx.skip();
  });
  const fromCard = async (page: Any, name: string) => {
    await page.getByRole("button", { name: `Create dashboard on ${name}` }).or(page.getByRole("link", { name: `Create dashboard on ${name}` })).first().click();
    await page.waitForURL(/#\/dashboards\/new$/);
    await box(page).waitFor();
    await settle(page);
  };

  it("opened from a source card, that source is chosen whatever is remembered, the trigger names it, nothing is sent", async () => {
    const { page, context, requests } = await open("#/sources");
    await page.evaluate((id: string) => localStorage.setItem("paneloom.newDashboard.source", id), ids.Shop!);
    await fromCard(page, "CRM");
    expect(await chosen(page)).toBe("CRM");
    expect(await boxDisabled(page)).toBe(false);
    expect(await panel(page).count()).toBe(0);
    expect(stores(requests)).toEqual([]);
    await context.close();
  });

  it("from the top bar with nothing remembered the most recently added source is chosen (not the first by name); no 'Choose a source'; the picker lists by name", async () => {
    const { page, context, requests } = await open("#/dashboards");
    await goNew(page);
    expect(await chosen(page)).toBe("ERP");
    expect(await boxDisabled(page)).toBe(false);
    expect(await page.getByText("Choose a source").count()).toBe(0);
    expect(await pickerOptions(page)).toEqual(["CRM", "ERP", "Shop"]);
    expect(requests).toEqual([]);
    await context.close();
  });

  it("choosing a source with the trigger keeps the text in the field, sends and stores nothing, writes nothing to storage; the draft is then sendable on it", async () => {
    svc().script([say("ok")]);
    const { page, context, requests } = await open("#/dashboards/new");
    await box(page).fill("Revenue per month");
    await choose(page, "Shop");
    expect(await chosen(page)).toBe("Shop");
    expect(await box(page).inputValue()).toBe("Revenue per month");
    expect(await focused(picker(page))).toBe(true);
    await ideas(page).getByRole("button").first().waitFor({ timeout: 10_000 });
    expect(requests).toEqual([]);
    expect(await page.evaluate(() => localStorage.getItem("paneloom.newDashboard.source"))).toBeNull();
    await box(page).press("Enter");
    await toStored(page);
    expect(stores(requests)[0]!.body.sourceId).toBe(ids.Shop);
    await context.close();
  });

  it("the most recently used source (written when a first request stores a dashboard) is the default; opening a draft or a card does not move it; the picker stays in name order", async () => {
    svc().script([say("ok")]);
    const { page, context } = await open("#/sources");
    await fromCard(page, "Shop");
    expect(await page.evaluate(() => localStorage.getItem("paneloom.newDashboard.source"))).toBeNull();
    await box(page).fill("make Shop");
    await box(page).press("Enter");
    await toStored(page);
    await settle(page, 800);
    expect(await page.evaluate(() => localStorage.getItem("paneloom.newDashboard.source"))).toBe(ids.Shop);
    // a draft from another card, and a changed source in a draft that is not sent, do not move the memory
    await navLink(page, "Sources").click();
    await fromCard(page, "ERP");
    await choose(page, "CRM");
    expect(await page.evaluate(() => localStorage.getItem("paneloom.newDashboard.source"))).toBe(ids.Shop);
    await navLink(page, "Dashboards").click();
    await page.waitForURL(/#\/dashboards$/);
    await goNew(page);
    expect(await chosen(page)).toBe("Shop");
    expect(await pickerOptions(page)).toEqual(["CRM", "ERP", "Shop"]);
    expect(await page.evaluate(() => localStorage.getItem("paneloom.chat.source"))).toBeNull();
    await context.close();
  });

  it("a remembered id that is gone is ignored (the most recently added is chosen); paneloom.chat.source is neither read nor written", async () => {
    const { page, context } = await open("#/dashboards");
    await page.evaluate(([a, b]: string[]) => (localStorage.setItem("paneloom.newDashboard.source", a!), localStorage.setItem("paneloom.chat.source", b!)), ["00000000-0000-4000-8000-000000000000", ids.CRM!]);
    await page.reload();
    await settle(page);
    await goNew(page);
    expect(await chosen(page)).toBe("ERP");
    expect(await pickerOptions(page)).toEqual(["CRM", "ERP", "Shop"]);
    expect(await page.evaluate(() => localStorage.getItem("paneloom.chat.source"))).toBe(ids.CRM);
    // a source deleted after being remembered
    await page.evaluate((id: string) => localStorage.setItem("paneloom.newDashboard.source", id), ids.Shop!);
    expect((await svc().api("DELETE", `/api/v1/sources/${ids.Shop}`)).status).toBe(204);
    await page.reload();
    await box(page).waitFor();
    await settle(page);
    expect(await chosen(page)).toBe("ERP");
    expect(await pickerOptions(page)).toEqual(["CRM", "ERP"]);
    await context.close();
  });

  it("blocked storage counts as nothing remembered: the most recently added source is chosen", async () => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
    const page = await context.newPage();
    await signInWithToken(page, `http://127.0.0.1:${svc().port}`, TOKEN);
    await page.addInitScript(() => {
      const boom = () => {
        throw new Error("blocked");
      };
      Object.defineProperty(window, "localStorage", { get: boom });
    });
    await page.goto(`http://127.0.0.1:${svc().port}/#/dashboards/new`);
    await box(page).waitFor();
    await settle(page);
    expect(await chosen(page)).toBe("ERP");
    await context.close();
  });

  it("leaving a draft after choosing a source stores nothing and the list is the same", async () => {
    const before = (await dashboards()).length;
    const { page, context, requests } = await open("#/dashboards/new");
    await choose(page, "CRM");
    await navLink(page, "Dashboards").click();
    await page.waitForURL(/#\/dashboards$/);
    await settle(page, 800);
    expect(requests).toEqual([]);
    expect((await dashboards()).length).toBe(before);
    await context.close();
  });

  it("the source is named by the trigger on the draft, then by the meta line and the chat's 'Source: <name>' line (change-source-in-chat, replaces #523): no start-screen picker, no chip", async () => {
    svc().script([say("ok")]);
    const { page, context } = await open("#/dashboards/new");
    await choose(page, "Shop");
    expect(await chosen(page)).toBe("Shop");
    await box(page).fill("go");
    await box(page).press("Enter");
    await toStored(page);
    await panel(page).getByText("ok").waitFor();
    expect(await picker(page).count()).toBe(0);
    expect(await page.locator("#ask-ai-source").count()).toBe(0);
    expect(await panel(page).getByText(/^Source: Shop$/).count()).toBe(1);
    await page.getByText(/^Shop · /).first().waitFor();
    await context.close();
  });
});

describe("a draft with exactly one source", () => {
  beforeEach(async (ctx) => {
    await fresh(["Shop"]);
    if (!ready) ctx.skip();
  });
  it("the only source is chosen, the trigger names it, the field is enabled and focused and no request is sent", async () => {
    const { page, context, requests } = await open("#/dashboards/new");
    expect(await chosen(page)).toBe("Shop");
    expect(await boxDisabled(page)).toBe(false);
    expect(await focused(box(page))).toBe(true);
    expect(requests).toEqual([]);
    await context.close();
  });
});

describe("a draft with no source", () => {
  beforeEach(async (ctx) => {
    await fresh([]);
    if (!ready) ctx.skip();
  });
  const card = (page: Any, name: string) => page.getByRole("button", { name: new RegExp(`^${name}`) });

  it("an editor: the data step, the Ask an admin line, no card, no field, nothing can be sent", async () => {
    const { page, context, requests } = await open("#/dashboards/new", { role: "editor" });
    await page.getByRole("heading", { level: 2, name: "Start with your data" }).waitFor();
    await page.getByText("A dashboard is built on one source. Ask an admin to connect a database or upload a CSV file.").waitFor();
    expect(await card(page, "Upload a CSV file").count()).toBe(0);
    expect(await card(page, "Connect a database").count()).toBe(0);
    expect(await page.getByRole("button", { name: "Add source" }).count()).toBe(0);
    expect(await box(page).count()).toBe(0);
    expect(await panel(page).count()).toBe(0);
    await page.keyboard.press("Enter");
    expect(requests).toEqual([]);
    await context.close();
  });

  it("an admin: the data step with the two cards, their lines, no field and no panel", async () => {
    const { page, context } = await open("#/dashboards/new");
    await page.getByRole("heading", { level: 2, name: "Start with your data" }).waitFor();
    await page.getByText("A dashboard is built on one source. Add one, then describe what you want to see.").waitFor();
    expect(await card(page, "Upload a CSV file").getAttribute("type")).toBe("button");
    expect(await page.getByRole("button", { name: "Upload a CSV file Comma, semicolon or tab separated, up to 50 MB." }).count()).toBe(1);
    expect(await page.getByRole("button", { name: "Connect a database PostgreSQL or MySQL, read-only. Paneloom never writes to it." }).count()).toBe(1);
    expect(await box(page).count()).toBe(0);
    expect(await panel(page).count()).toBe(0);
    await context.close();
  });

  it("an admin uploads a CSV from the card: the dialog Upload CSV over the page, the address unchanged, the source stored, the describe step with it chosen and the field focused; it outlives the draft", async () => {
    const { page, context, requests } = await open("#/dashboards/new");
    await card(page, "Upload a CSV file").click();
    const dlg = page.getByRole("dialog", { name: "Upload CSV" });
    await dlg.waitFor();
    expect(page.url()).toMatch(/#\/dashboards\/new$/);
    await dlg.locator("input[type=file]").setInputFiles({ name: "orders.csv", mimeType: "text/csv", buffer: Buffer.from("id,amount,city\n1,2,a\n2,3,b\n") });
    await dlg.getByRole("button", { name: "Upload", exact: true }).click();
    await page.waitForFunction(() => !document.querySelector("[role=dialog]"));
    await page.getByRole("heading", { name: "Describe the dashboard you want" }).waitFor();
    await settle(page, 800);
    expect((await sources()).map((x: Any) => String(x.name).toLowerCase())).toContain("orders");
    expect(page.url()).toMatch(/#\/dashboards\/new$/);
    expect((await chosen(page)).toLowerCase()).toBe("orders");
    expect(await boxDisabled(page)).toBe(false);
    expect(await focused(box(page))).toBe(true);
    expect(stores(requests)).toEqual([]);
    await navLink(page, "Dashboards").click();
    await page.waitForURL(/#\/dashboards$/);
    await settle(page, 600);
    expect(await dashboards()).toHaveLength(0);
    expect((await sources()).map((x: Any) => String(x.name).toLowerCase())).toContain("orders");
    await context.close();
  });

  it("an admin's Connect a database: the dialog Connect PostgreSQL with PostgreSQL in Type, MySQL or MariaDB one choice away; Cancel stores nothing and returns focus to the card", async () => {
    const { page, context } = await open("#/dashboards/new");
    await card(page, "Connect a database").click();
    const dlg = page.getByRole("dialog", { name: "Connect PostgreSQL" });
    await dlg.waitFor();
    expect(page.url()).toMatch(/#\/dashboards\/new$/);
    expect(await dlg.getByRole("radio", { name: "PostgreSQL" }).getAttribute("aria-checked")).toBe("true");
    await dlg.getByRole("radio", { name: "MySQL or MariaDB" }).click();
    await page.getByRole("dialog", { name: "Connect MySQL or MariaDB" }).waitFor();
    await page.getByRole("dialog").getByRole("button", { name: "Cancel", exact: true }).click();
    await page.waitForFunction(() => !document.querySelector("[role=dialog]"));
    expect((await sources()).length).toBe(0);
    await page.getByRole("heading", { name: "Start with your data" }).waitFor();
    expect(await focused(card(page, "Connect a database"))).toBe(true);
    await context.close();
  });
});
