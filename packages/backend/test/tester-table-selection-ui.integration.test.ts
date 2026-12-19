import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, createFixtures, json, SRC_URL, startService, TOKEN, type Service } from "./api-harness.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box browser test of chat-panel "The panel says which tables were looked at" and "Admins get a hint about views on a large source"
 * (table-selection), written by the tester from the specs only. Skips silently without A11Y_BROWSER (or a built frontend/dist).
 * Assumptions: the static token is an admin; the message box is labelled "Message to Ask AI"; the line is text in the Ask AI panel.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
let pw: Any;
let browser: Any;
let s: Service;
let ready = false;
let big: string;
let small: string;
let editorToken: string;
const HINT_START = "Tip for admins: on a database this size, create views for the main questions";

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html"))) return console.warn("tester-table-selection-ui: skipped, packages/frontend/dist is not built");
  try {
    pw = await import(pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules/playwright-core/index.mjs")).href);
    browser = await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
  } catch (e) {
    return console.warn(`tester-table-selection-ui: skipped, no browser (${String(e).split("\n")[0]})`);
  }
  await createFixtures();
  const tables = Array.from({ length: 120 }, (_, i) => `CREATE TABLE big.t_${String(i).padStart(3, "0")} (id integer PRIMARY KEY, a text, b text, c text, d text, e text, f text, g text, h text);`).join("\n");
  await admin(`CREATE SCHEMA big; ${tables} GRANT USAGE ON SCHEMA big TO pa_reader; GRANT SELECT ON ALL TABLES IN SCHEMA big TO pa_reader;`, "pa_src");
  s = await startService({ STATIC_DIR: dist });
  const empty = { version: 2, title: "New dashboard", widgets: [] };
  const bigSrc = (await s.api("POST", "/api/v1/sources", { name: "Big", key: "big", type: "postgres", url: SRC_URL, schema: "big" })).body.id;
  const smallSrc = (await s.api("POST", "/api/v1/sources", { name: "CRM", key: "crm", type: "postgres", url: SRC_URL, schema: "crm" })).body.id;
  big = (await s.api("POST", "/api/v1/dashboards", { sourceId: bigSrc, dashboard: empty })).body.id;
  small = (await s.api("POST", "/api/v1/dashboards", { sourceId: smallSrc, dashboard: empty })).body.id;
  editorToken = (await s.api("POST", "/api/v1/tokens", { name: "ed", role: "editor" })).body.token;
  ready = true;
}, 120_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
});

async function turn(id: string, token: string, message: string, replies: unknown[]) {
  s.script(replies.map((r) => json(r)));
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await signInWithToken(page, `http://127.0.0.1:${s.port}`, token);
  await page.goto(`http://127.0.0.1:${s.port}/#/dashboards/${id}`);
  // a stored dashboard with no turn shows the start screen (dashboard-start-screen): the field is named by its heading
  // (once an earlier test stored a conversation the panel box is there instead)
  const box = page.getByRole("textbox", { name: "Describe the dashboard you want" }).or(page.getByLabel("Message to Ask AI")).first();
  await box.waitFor();
  await box.fill(message);
  await box.press("Enter");
  return { page, context };
}
const panelText = (page: Any) => page.getByRole("complementary", { name: "Ask AI" }).innerText();

describe("the panel line in the browser", () => {
  it("an admin on a large source: the line, the hint, the link; both survive a reload", async () => {
    if (!ready) return;
    const { page, context } = await turn(big, TOKEN, "Tell me about t_097", [{ tables: ["t_097", "t_001"] }, { outcome: "message", text: "Nothing to change." }]);
    try {
      await page.getByText(/Looked at \d+ of 120 tables/).first().waitFor({ timeout: 15000 });
      let text = await panelText(page);
      expect(text).toMatch(/Looked at \d+ of 120 tables: t_097, t_001.*To use another table, name it in your message\./s);
      expect(text).toContain(HINT_START);
      expect(text).toContain("Large databases"); // owner decision: no link in the hint
      await page.reload();
      await page.getByText(/Looked at \d+ of 120 tables/).first().waitFor({ timeout: 15000 });
      text = await panelText(page);
      expect(text).toContain(HINT_START);
    } finally { await context.close(); }
  });
  it("an editor sees the line but no hint", async () => {
    if (!ready) return;
    const { page, context } = await turn(big, editorToken, "Tell me about t_050", [{ tables: ["t_050"] }, { outcome: "message", text: "Nothing to change here." }]);
    try {
      await page.getByText("Nothing to change here.").waitFor({ timeout: 15000 });
      const text = await panelText(page);
      expect(text).toMatch(/Looked at \d+ of 120 tables/);
      expect(text).not.toContain("Tip for admins");
    } finally { await context.close(); }
  });
  it("a small source shows no line and no hint, even to an admin", async () => {
    if (!ready) return;
    const { page, context } = await turn(small, TOKEN, "Say hello", [{ outcome: "message", text: "Hello there." }]);
    try {
      await page.getByText("Hello there.").waitFor({ timeout: 15000 });
      const text = await panelText(page);
      expect(text).not.toContain("Looked at");
      expect(text).not.toContain("Tip for admins");
    } finally { await context.close(); }
  });
});
