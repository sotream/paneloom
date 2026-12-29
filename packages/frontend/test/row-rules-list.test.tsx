import { render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../src/api.js";
import { RowRules } from "../src/screens/row-rules-list.js";
import type { RowRuleView } from "../src/types.js";

const env = vi.hoisted(() => ({ api: {} as Record<string, unknown> }));
vi.mock("../src/env.js", () => ({ useEnv: () => ({ api: env.api, me: { role: "editor" } }) }));

const rule: RowRuleView = { id: "r1", table: "tickets", column: "created_at", test: "after_today", value: null, active: true, actor: null, createdAt: "2026-12-01T00:00:00Z", rows: 3, dashboards: 0 };
const ask = async (r: Partial<RowRuleView>) => {
  env.api["rowRules"] = () => Promise.resolve({ rules: [{ ...rule, ...r }] });
  render(<RowRules sourceId="s" csv />);
  (await screen.findByRole("button", { name: "Include again" })).click();
  return screen.findByRole("alertdialog");
};
afterEach(() => {
  env.api = {};
});

describe("Include again", () => {
  it.each([
    [{ rows: 3 }, "Include 3 tickets dated after today again?"],
    [{ rows: null }, "Include tickets dated after today again?"],
    [{ rows: 0 }, "Include tickets dated after today again?"],
    [{ test: "nines" as const, rows: 0 }, "Include these rows again?"],
  ])("titles %o", async (r, title) => {
    expect(within(await ask(r)).getByText(title)).toBeTruthy();
  });

  it("a rule already gone counts as included", async () => {
    env.api["removeRowRule"] = () => Promise.reject(new ApiError(404, "rule_not_found"));
    const dialog = await ask({});
    within(dialog).getByRole("button", { name: "Include again" }).click();
    await vi.waitFor(() => expect(screen.queryByText("Excluded rows")).toBeNull());
  });
});
