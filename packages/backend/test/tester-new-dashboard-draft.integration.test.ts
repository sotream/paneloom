import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createFixtures, json, SRC_URL, startService, TOKEN, type Service } from "./api-harness.js";

/*
 * Black-box browser tests of the change new-dashboard-draft (task group 3.1), written by the tester from its specs only
 * (app-navigation, chat-panel, source-screens) and the roles spec. The real backend serves the built app; the model is
 * the harness's scripted fake. Skipped without a build of the app or a browser. Exact copy left to #523 (the empty-state
 * note, the no-source tooltip, the picker/chip look) is not asserted. The picker is located as a combobox in the panel
 * (a native select or an ARIA combobox); options as option/menuitem/radio. The send button is the panel button that has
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
  await page.addInitScript((t: string) => sessionStorage.setItem("paneloom.token", t), TOKEN);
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
  await page.goto(`http://127.0.0.1:${svc().port}/${hash}`);
  await page.getByRole("navigation").first().waitFor();
  await page.waitForTimeout(800);
  page.setDefaultTimeout(8000);
  return { page, context, requests };
}
const panel = (page: Any) => page.getByRole("complementary", { name: "Ask AI" });
const box = (page: Any) => page.getByRole("textbox", { name: "Message to Ask AI" });
const titleField = (page: Any) => page.getByPlaceholder("Untitled dashboard");
const picker = (page: Any) => panel(page).getByRole("combobox").first();
const stores = (reqs: Req[]) => reqs.filter((r) => r.method === "POST" && /\/api\/v1\/dashboards$/.test(r.url));
const puts = (reqs: Req[]) => reqs.filter((r) => r.method === "PUT");
const chatPosts = (reqs: Req[]) => reqs.filter((r) => r.method === "POST" && r.url.endsWith("/chat"));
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
  await panel(page).waitFor();
  await settle(page);
};
const sendBtn = (page: Any) => panel(page).getByRole("button", { name: /^Send/ });
const disabledSend = (page: Any) => panel(page).locator('button[aria-disabled="true"]');
const boxDisabled = (page: Any) => box(page).evaluate((el: HTMLTextAreaElement) => el.disabled || el.readOnly || el.getAttribute("aria-disabled") === "true");

/** The name shown as chosen in the picker; "" when none is chosen. */
const chosen = (page: Any): Promise<string> =>
  picker(page).evaluate((el: HTMLElement) => (el instanceof HTMLSelectElement ? (el.value ? (el.selectedOptions[0]?.text ?? "") : "") : (el.textContent ?? "")).trim());
const OPT = (page: Any, name?: string) => {
  const by = (role: string) => (name ? page.getByRole(role, { name, exact: true }) : page.getByRole(role));
  return by("option").or(by("menuitem")).or(by("radio"));
};
async function pickerOptions(page: Any): Promise<string[]> {
  const el = picker(page);
  if (await el.evaluate((e: HTMLElement) => e instanceof HTMLSelectElement)) return el.evaluate((e: HTMLSelectElement) => [...e.options].filter((o) => o.value).map((o) => o.text.trim()));
  await el.click();
  const o = OPT(page);
  await o.first().waitFor();
  const names = (await o.allTextContents()).map((t: string) => t.trim());
  await page.keyboard.press("Escape");
  return names;
}
async function choose(page: Any, name: string) {
  const el = picker(page);
  if (await el.evaluate((e: HTMLElement) => e instanceof HTMLSelectElement)) await el.selectOption({ label: name });
  else {
    await el.click();
    await OPT(page, name).first().click();
  }
  await settle(page, 300);
}
const storageDump = (page: Any) => page.evaluate(() => JSON.stringify({ l: { ...localStorage }, s: { ...sessionStorage }, u: location.href }));
const historyLen = (page: Any): Promise<number> => page.evaluate(() => history.length);

describe("a new dashboard is a draft (one source)", () => {
  let shop = "";
  beforeEach(async (ctx) => {
    shop = (await fresh(["Shop"])).Shop ?? "";
    if (!ready) ctx.skip();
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
    expect(await titleField(page).count()).toBe(1);
    expect(await panel(page).count()).toBe(1);
    expect((await dashboards()).length).toBe(before);
    await context.close();
  });

  it("New dashboard on a draft keeps its title and message and sends nothing", async () => {
    const { page, context, requests } = await open("#/dashboards/new");
    await titleField(page).fill("Sales");
    await box(page).fill("Deals by stage");
    await topNew(page).click();
    await settle(page);
    expect(await titleField(page).inputValue()).toBe("Sales");
    expect(await box(page).inputValue()).toBe("Deals by stage");
    expect(requests).toEqual([]);
    await context.close();
  });

  it("a draft header: no Dashboard actions button, an empty title field with the placeholder, no Draft/Unsaved mark", async () => {
    const { page, context } = await open("#/dashboards/new");
    expect(await page.getByRole("button", { name: "Dashboard actions" }).count()).toBe(0);
    expect(await titleField(page).count()).toBe(1);
    expect(await titleField(page).inputValue()).toBe("");
    expect(((await page.locator("body").innerText()) ?? "")).not.toMatch(/\bdraft\b|\bunsaved\b/i);
    await context.close();
  });

  it("the first request: one POST /dashboards on the source with the typed title, then the chat POST, the address replaced, ⋯ appears", async () => {
    svc().script([say("Here you go.")]);
    const { page, context, requests } = await open("#/dashboards");
    await goNew(page);
    const h0 = await historyLen(page);
    await titleField(page).fill("  Pipeline  ");
    await box(page).fill("Deals by stage");
    await box(page).press("Enter");
    await page.waitForURL(new RegExp(`#/dashboards/${UUID}$`));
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
    await box(a.page).press("Enter");
    await a.page.waitForURL(new RegExp(`#/dashboards/${UUID}$`));
    await settle(a.page, 800);
    expect(stores(a.requests)).toHaveLength(1);
    await a.context.close();
    const b = await open("#/dashboards/new");
    await box(b.page).fill("second");
    await sendBtn(b.page).click();
    await disabledSend(b.page).click({ force: true, noWaitAfter: true }).catch(() => undefined);
    await b.page.waitForURL(new RegExp(`#/dashboards/${UUID}$`));
    await settle(b.page, 800);
    expect(stores(b.requests)).toHaveLength(1);
    expect(await dashboards()).toHaveLength(2);
    await b.context.close();
  });

  it("an empty or whitespace-only title is stored as Untitled dashboard", async () => {
    for (const typed of ["", "    "]) {
      svc().script([say("ok")]);
      const { page, context, requests } = await open("#/dashboards/new");
      if (typed) await titleField(page).fill(typed);
      await box(page).fill("anything");
      await box(page).press("Enter");
      await page.waitForURL(new RegExp(`#/dashboards/${UUID}$`));
      expect(stores(requests)[0]!.body.dashboard.title).toBe("Untitled dashboard");
      const got = await svc().api("GET", `/api/v1/dashboards/${page.url().split("/").pop()}`);
      expect(got.body.title ?? got.body.dashboard?.title).toBe("Untitled dashboard");
      await context.close();
    }
  });

  it("a title field accepts no more than the dashboard's title limit", async () => {
    const { page, context } = await open("#/dashboards/new");
    await titleField(page).fill("x".repeat(500));
    const len = (await titleField(page).inputValue()).length;
    expect(len).toBeGreaterThan(0);
    expect(len).toBeLessThan(500);
    await context.close();
  });

  it("leaving a draft stores nothing and adds nothing to the list", async () => {
    const before = (await dashboards()).length;
    const { page, context, requests } = await open("#/dashboards/new");
    await titleField(page).fill("Never stored");
    await box(page).fill("typed, not sent");
    await navLink(page, "Dashboards").click();
    await page.waitForURL(/#\/dashboards$/);
    await settle(page, 800);
    expect(requests).toEqual([]);
    expect((await dashboards()).length).toBe(before);
    expect(await page.getByText("Never stored").count()).toBe(0);
    await context.close();
  });

  it("the store is refused: still the draft, the message and title stay, the error shows in the chat; sending again works", async () => {
    svc().script([say("fine")]);
    const { page, context, requests } = await open("#/dashboards/new");
    let refuse = true;
    await page.route(new RegExp("/api/v1/dashboards$"), async (route: Any) => {
      if (refuse && route.request().method() === "POST") await route.fulfill({ status: 500, json: { error: "boom" } });
      else await route.continue();
    });
    await titleField(page).fill("Keep me");
    await box(page).fill("Keep this message");
    const before = (await panel(page).innerText()) ?? "";
    await box(page).press("Enter");
    await settle(page, 1200);
    expect(page.url()).toMatch(/#\/dashboards\/new$/);
    expect(await box(page).inputValue()).toBe("Keep this message");
    expect(await titleField(page).inputValue()).toBe("Keep me");
    expect(await page.getByRole("button", { name: "Dashboard actions" }).count()).toBe(0);
    expect((await panel(page).innerText()) ?? "").not.toBe(before);
    expect(chatPosts(requests)).toHaveLength(0);
    expect(await dashboards()).toHaveLength(0);
    refuse = false;
    await box(page).press("Enter");
    await page.waitForURL(new RegExp(`#/dashboards/${UUID}$`));
    expect((await dashboards())[0].title).toBe("Keep me");
    await context.close();
  });

  it("the store succeeds and the chat answer fails: the dashboard stays stored and listed, the address is its id", async () => {
    const { page, context } = await open("#/dashboards/new");
    await page.route("**/chat", (route: Any) => route.fulfill({ status: 500, json: { error: "boom" } }));
    await box(page).fill("will fail");
    await box(page).press("Enter");
    await page.waitForURL(new RegExp(`#/dashboards/${UUID}$`));
    await settle(page, 1000);
    expect(await dashboards()).toHaveLength(1);
    expect(await page.getByRole("button", { name: "Dashboard actions" }).count()).toBe(1);
    await context.close();
  });

  it("after the store the header shows the ⋯ button with the editor's menu", async () => {
    svc().script([say("ok")]);
    const { page, context } = await open("#/dashboards/new");
    await box(page).fill("go");
    await box(page).press("Enter");
    await page.waitForURL(new RegExp(`#/dashboards/${UUID}$`));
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
    await titleField(page).fill("Churn");
    await box(page).fill("Churn per month");
    await navLink(page, "Sources").click();
    await page.waitForURL(/#\/sources$/);
    const dump = await storageDump(page);
    expect(dump).not.toContain("Churn");
    await goNew(page);
    expect(await titleField(page).inputValue()).toBe("Churn");
    expect(await box(page).inputValue()).toBe("Churn per month");
    const dump2 = await storageDump(page);
    expect(dump2).not.toContain("Churn");
    expect(requests).toEqual([]);
    await context.close();
  });

  it("cleared after the first send: the next draft is empty", async () => {
    svc().script([say("ok")]);
    const { page, context } = await open("#/dashboards/new");
    await titleField(page).fill("Sent title");
    await box(page).fill("Sent message");
    await box(page).press("Enter");
    await page.waitForURL(new RegExp(`#/dashboards/${UUID}$`));
    await settle(page);
    await navLink(page, "Dashboards").click();
    await page.waitForURL(/#\/dashboards$/);
    await goNew(page);
    expect(await titleField(page).inputValue()).toBe("");
    expect(await box(page).inputValue()).toBe("");
    await context.close();
  });

  it("cleared on reload, and storage holds neither text", async () => {
    const { page, context } = await open("#/dashboards/new");
    await titleField(page).fill("Reload title");
    await box(page).fill("Reload message");
    expect(await storageDump(page)).not.toMatch(/Reload (title|message)/);
    await page.reload();
    await panel(page).waitFor();
    await settle(page);
    expect(await titleField(page).inputValue()).toBe("");
    expect(await box(page).inputValue()).toBe("");
    expect(await storageDump(page)).not.toMatch(/Reload (title|message)/);
    await context.close();
  });
});

describe("the source of a draft (several sources)", () => {
  let ids: Record<string, string> = {};
  beforeEach(async (ctx) => {
    ids = await fresh(["CRM", "Shop", "ERP"]);
    if (!ready) ctx.skip();
  });

  it("opened from a source card, that source is chosen, its chip shows, nothing is sent", async () => {
    const { page, context, requests } = await open("#/sources");
    await page.getByRole("button", { name: "Create dashboard on CRM" }).or(page.getByRole("link", { name: "Create dashboard on CRM" })).first().click();
    await page.waitForURL(/#\/dashboards\/new$/);
    await panel(page).waitFor();
    await settle(page);
    expect(await chosen(page)).toBe("CRM");
    expect(((await panel(page).innerText()) ?? "")).toContain("CRM");
    expect(await boxDisabled(page)).toBe(false);
    expect(stores(requests)).toEqual([]);
    await context.close();
  });

  it("from the top bar none is chosen: box disabled, picker lists the sources, nothing sent, no suggestions", async () => {
    const { page, context, requests } = await open("#/dashboards");
    await goNew(page);
    expect(await chosen(page)).toBe("");
    expect(await boxDisabled(page)).toBe(true);
    expect((await pickerOptions(page)).sort()).toEqual(["CRM", "ERP", "Shop"]);
    expect(await panel(page).getByRole("group", { name: "Suggestions" }).count()).toBe(0);
    expect(requests).toEqual([]);
    await context.close();
  });

  it("choosing a source enables the box, shows suggestions and sends nothing; the draft is then sendable", async () => {
    svc().script([say("ok")]);
    const { page, context, requests } = await open("#/dashboards/new");
    await choose(page, "ERP");
    expect(await chosen(page)).toBe("ERP");
    expect(await boxDisabled(page)).toBe(false);
    await panel(page).getByRole("group", { name: "Suggestions" }).getByRole("button").first().waitFor({ timeout: 10_000 });
    expect(requests).toEqual([]);
    await box(page).fill("hello");
    await box(page).press("Enter");
    await page.waitForURL(new RegExp(`#/dashboards/${UUID}$`));
    expect(stores(requests)[0]!.body.sourceId).toBe(ids.ERP);
    await context.close();
  });

  it("no source chosen: typing, clicking send and Enter send nothing; a carried message stays shown; send is aria-disabled", async () => {
    const { page, context, requests } = await open("#/dashboards/new");
    await choose(page, "CRM");
    await box(page).fill("carried message");
    await navLink(page, "Sources").click();
    await page.waitForURL(/#\/sources$/);
    await goNew(page);
    expect(await chosen(page)).toBe("");
    expect(await box(page).inputValue()).toBe("carried message");
    expect(await boxDisabled(page)).toBe(true);
    await box(page).click({ force: true }).catch(() => undefined);
    await page.keyboard.type("more text");
    await page.keyboard.press("Enter");
    expect(await box(page).inputValue()).toBe("carried message");
    expect(await disabledSend(page).count()).toBe(1);
    await disabledSend(page).focus();
    const tooltip = page.getByRole("tooltip").first();
    await tooltip.waitFor();
    const tip = ((await tooltip.textContent()) ?? "").trim();
    expect(tip).not.toBe("");
    expect(tip).not.toMatch(/^(Send|Type a request)$/);
    await disabledSend(page).click({ force: true }).catch(() => undefined);
    await settle(page, 800);
    expect(requests).toEqual([]);
    expect(page.url()).toMatch(/#\/dashboards\/new$/);
    await context.close();
  });

  it("the last used source is listed first, not chosen; a source opened from a card does not change it", async () => {
    svc().script([say("ok")]);
    const { page, context } = await open("#/sources");
    await page.getByRole("button", { name: "Create dashboard on Shop" }).or(page.getByRole("link", { name: "Create dashboard on Shop" })).first().click();
    await page.waitForURL(/#\/dashboards\/new$/);
    await panel(page).waitFor();
    await box(page).fill("make Shop");
    await box(page).press("Enter");
    await page.waitForURL(new RegExp(`#/dashboards/${UUID}$`));
    await settle(page, 800);
    // a draft from another card does not move the memory
    await navLink(page, "Sources").click();
    await page.getByRole("button", { name: "Create dashboard on ERP" }).or(page.getByRole("link", { name: "Create dashboard on ERP" })).first().click();
    await page.waitForURL(/#\/dashboards\/new$/);
    await settle(page);
    await navLink(page, "Dashboards").click();
    await page.waitForURL(/#\/dashboards$/);
    await goNew(page);
    expect(await chosen(page)).toBe("");
    expect(await boxDisabled(page)).toBe(true);
    expect((await pickerOptions(page))[0]).toBe("Shop");
    await context.close();
  });

  it("a remembered id in localStorage is not a default; one that no longer exists is not offered", async () => {
    const { page, context } = await open("#/dashboards");
    await page.evaluate((id: string) => localStorage.setItem("paneloom.chat.source", id), ids.CRM!);
    await page.reload();
    await panel(page).waitFor().catch(() => undefined);
    await goNew(page);
    expect(await chosen(page)).toBe("");
    await page.evaluate(() => localStorage.setItem("paneloom.chat.source", "00000000-0000-4000-8000-000000000000"));
    await page.reload();
    await panel(page).waitFor();
    await settle(page);
    expect(await chosen(page)).toBe("");
    expect((await pickerOptions(page)).sort()).toEqual(["CRM", "ERP", "Shop"]);
    // a source deleted after being remembered
    await page.evaluate((id: string) => localStorage.setItem("paneloom.chat.source", id), ids.Shop!);
    expect((await svc().api("DELETE", `/api/v1/sources/${ids.Shop}`)).status).toBe(204);
    await page.reload();
    await panel(page).waitFor();
    await settle(page);
    expect(await chosen(page)).toBe("");
    expect((await pickerOptions(page)).sort()).toEqual(["CRM", "ERP"]);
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

  it("the source chip is shown on the draft and on the stored dashboard", async () => {
    svc().script([say("ok")]);
    const { page, context } = await open("#/dashboards/new");
    await choose(page, "Shop");
    expect(((await panel(page).innerText()) ?? "")).toContain("Shop");
    await box(page).fill("go");
    await box(page).press("Enter");
    await page.waitForURL(new RegExp(`#/dashboards/${UUID}$`));
    await panel(page).getByText("ok").waitFor();
    expect(((await panel(page).innerText()) ?? "")).toContain("Shop");
    await context.close();
  });
});

describe("a draft with exactly one source", () => {
  beforeEach(async (ctx) => {
    await fresh(["Shop"]);
    if (!ready) ctx.skip();
  });
  it("the only source is chosen, its chip shows, the box is enabled and no request is sent", async () => {
    const { page, context, requests } = await open("#/dashboards/new");
    expect(await chosen(page)).toBe("Shop");
    expect(((await panel(page).innerText()) ?? "")).toContain("Shop");
    expect(await boxDisabled(page)).toBe(false);
    expect(requests).toEqual([]);
    await context.close();
  });
});

describe("a draft with no source", () => {
  beforeEach(async (ctx) => {
    await fresh([]);
    if (!ready) ctx.skip();
  });

  it("an editor: no Add source, the Ask an admin line, the box disabled, nothing can be sent", async () => {
    const { page, context, requests } = await open("#/dashboards/new", { role: "editor" });
    expect(await panel(page).getByRole("button", { name: "Add source" }).or(panel(page).getByRole("menuitem", { name: "Add source" })).count()).toBe(0);
    expect(((await panel(page).innerText()) ?? "")).toContain("Ask an admin to connect a database or upload a CSV file.");
    expect(await boxDisabled(page)).toBe(true);
    await page.keyboard.press("Enter");
    expect(requests).toEqual([]);
    await context.close();
  });

  it("an admin adds a CSV from the picker: stored in Sources, chosen with its chip, box enabled; it outlives the draft", async () => {
    const { page, context, requests } = await open("#/dashboards/new");
    expect(await boxDisabled(page)).toBe(true);
    await picker(page).click().catch(() => undefined);
    const add = page.getByRole("button", { name: "Add source", exact: true }).or(page.getByRole("menuitem", { name: "Add source", exact: true })).or(page.getByRole("option", { name: "Add source", exact: true })).first();
    await add.click();
    const csvItem = page.getByRole("menuitem", { name: /csv/i }).or(page.getByRole("button", { name: /^(upload )?csv( file)?$/i })).first();
    if (await csvItem.isVisible().catch(() => false)) await csvItem.click();
    const dlg = page.getByRole("dialog").first();
    await dlg.waitFor();
    await dlg.locator("input[type=file]").setInputFiles({ name: "orders.csv", mimeType: "text/csv", buffer: Buffer.from("id,amount,city\n1,2,a\n2,3,b\n") });
    await dlg.getByRole("button", { name: "Upload", exact: true }).click();
    await page.waitForFunction(() => !document.querySelector("[role=dialog]"));
    await settle(page, 800);
    expect((await sources()).map((x: Any) => String(x.name).toLowerCase())).toContain("orders");
    expect(page.url()).toMatch(/#\/dashboards\/new$/);
    expect((await chosen(page)).toLowerCase()).toBe("orders");
    expect(((await panel(page).innerText()) ?? "").toLowerCase()).toContain("orders");
    expect(await boxDisabled(page)).toBe(false);
    expect(stores(requests)).toEqual([]);
    await navLink(page, "Dashboards").click();
    await page.waitForURL(/#\/dashboards$/);
    await settle(page, 600);
    expect(await dashboards()).toHaveLength(0);
    expect((await sources()).map((x: Any) => String(x.name).toLowerCase())).toContain("orders");
    await context.close();
  });
});
