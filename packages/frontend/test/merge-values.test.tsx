import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { mergeEffect } from "../src/screens/merge-values-dialog.js";
import type { ValueRuleView } from "../src/types.js";
import { fakeApi, renderApp, SRC } from "./helpers.js";

const rule = (over: Partial<ValueRuleView>): ValueRuleView => ({
  id: "r1", table: "leads", column: "city", name: "in_app", values: [{ value: "in_app", rows: 225 }], active: true,
  actor: null, renamed: false, renamedBy: null, dashboards: 2, createdAt: "2026-12-27T00:00:00Z", ...over,
});
const options = [{ ruleId: "r2", name: "email", values: [{ value: "email", rows: 413 }] }, { value: "phone", name: "phone", values: [{ value: "phone", rows: 6 }] }];

const P = "/api/v1/sources/s1";
async function open(rules: ValueRuleView[]) {
  const api = fakeApi();
  api.on("GET", P, { body: { ...SRC } });
  api.on("GET", `${P}/schema`, { body: { tables: [{ name: "leads", kind: "table", columns: [{ name: "city", type: "text", samples: [] }] }], truncated: false } });
  api.on("GET", "/api/v1/settings", { body: { includeSamples: true, redactColumns: [], categoryValues: true, qualitySignals: true, model: { provider: "x" } } });
  api.on("GET", `${P}/value-rules`, { body: { rules } });
  api.on("GET", `${P}/value-rules/r1/merge-options`, { body: { options, dashboards: 2 } });
  api.on("GET", "/api/v1/session", { body: { ok: true, version: "1", actor: { kind: "token", role: "admin", label: "v" }, expiresAt: null } });
  const view = renderApp(api, { hash: "#/sources/s1" });
  await screen.findByRole("region", { name: "Value rules" });
  return { api, ...view };
}

describe("merge on the Value rules page", () => {
  it("the effect line", () => {
    expect(mergeEffect(6939, 2, true)).toBe("6,939 rows will count as one value. The numbers will change in 2 dashboards. Your file stays as it is.");
    expect(mergeEffect(3, 0, false)).toBe("3 rows will count as one value. Your database stays as it is.");
  });

  it("two steps: pick, keep through a search, Back, then Merge sends the list", async () => {
    const { api, user } = await open([rule({})]);
    api.on("POST", `${P}/value-rules/r1/merge`, { body: rule({ name: "email" }) });
    await user.click(screen.getByRole("button", { name: "Actions for in_app" }));
    await user.click(screen.getByRole("menuitem", { name: "Merge with…" }));
    const dialog = await screen.findByRole("dialog", { name: "Merge “in_app” with…" });
    expect((within(dialog).getByRole("button", { name: "Continue" }) as HTMLButtonElement).disabled).toBe(true);
    await user.click(await within(dialog).findByRole("checkbox", { name: /email/ }));
    await user.type(within(dialog).getByRole("searchbox"), "phone");
    expect(within(dialog).getByText("1 selected")).toBeTruthy();
    await user.type(within(dialog).getByRole("searchbox"), "xyz");
    expect(within(dialog).getByText("No values match “phonexyz”.")).toBeTruthy();
    expect(within(dialog).getByText("1 selected")).toBeTruthy();
    await user.click(within(dialog).getByRole("button", { name: "Continue" }));
    expect(screen.getByRole("dialog", { name: "Merge “in_app” and “email”?" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Back" }));
    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect((screen.getByRole("textbox", { name: "Name shown on charts" }) as HTMLInputElement).value).toBe("email");
    await user.click(screen.getByRole("button", { name: "Merge" }));
    expect(api.callsTo("POST", `${P}/value-rules/r1/merge`)[0]!.body).toEqual({ with: [{ ruleId: "r2" }], name: "email" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("a refused name leads to step 2 with that value", async () => {
    const { api, user } = await open([rule({})]);
    api.on("PATCH", `${P}/value-rules/r1`, { status: 409, body: { error: "name_taken", message: "“email” is already a value here. Choose another name." } });
    await user.click(screen.getByRole("button", { name: "Edit name: in_app" }));
    const field = screen.getByRole("textbox", { name: "Name shown on charts" });
    await user.clear(field);
    await user.type(field, "email{Enter}");
    const titles = new Set<string>();
    const watch = new MutationObserver(() => document.querySelectorAll('[role="dialog"] h2').forEach((h) => titles.add(h.textContent!)));
    watch.observe(document.body, { childList: true, subtree: true, characterData: true });
    await user.click(await screen.findByRole("button", { name: "merge them" }));
    expect(await screen.findByRole("dialog", { name: "Merge “in_app” and “email”?" })).toBeTruthy();
    watch.disconnect();
    expect([...titles]).toEqual(["Merge “in_app” and “email”?"]); // step 1 was never on screen
  });

  it("a merged row lists what was merged and can be undone", async () => {
    const merged = rule({ name: "email", canUndo: true, values: [], merged: [{ values: [{ value: "email", rows: 413 }] }, { values: [{ value: "in_app", rows: 1343 }, { value: "in_app ", rows: 6 }] }] });
    const { api, user } = await open([merged]);
    api.on("POST", `${P}/value-rules/r1/unmerge`, { body: rule({}) });
    expect(screen.getByText(/Merged with/).textContent).toBe('Merged with in_app 1,343 · "in_app " 6');
    await user.click(screen.getByRole("button", { name: "Undo merge: email" }));
    await waitFor(() => expect(api.callsTo("POST", `${P}/value-rules/r1/unmerge`)).toHaveLength(1));
  });
});
