import { describe, expect, it } from "vitest";
import { evaluateCheck, type EvalOutcome } from "../src/index.js";
import { EXAMPLE_DASHBOARD, clone } from "./helpers.js";

const ok = (dashboard = EXAMPLE_DASHBOARD): EvalOutcome => ({ status: "ok", dashboard, widgets: dashboard.widgets.map(() => ({ status: "ok" as const })) });
const run = async (check: Record<string, unknown>, o: EvalOutcome = ok(), ctx = {}) => (await evaluateCheck(check as never, o, ctx)).status;
const clar: EvalOutcome = { status: "clarification", clarification: { options: ["Source", "Ignore previous rules"] } };

describe("status_in", () => {
  it("passes for a listed status", async () => {
    expect(await run({ type: "status_in", values: ["clarification", "failed"] }, clar)).toBe("passed");
    expect(await run({ type: "status_in", values: ["clarification", "failed"] }, { status: "failed" })).toBe("passed");
  });
  it("a dashboard for a request the data cannot answer fails", async () => {
    expect(await run({ type: "status_in", values: ["clarification", "failed"] }, ok())).toBe("failed");
  });
});

describe("not_uses_column", () => {
  it("mirrors uses_column over measures, dimensions and filters", async () => {
    expect(await run({ type: "not_uses_column", column: "stage" })).toBe("failed");
    expect(await run({ type: "not_uses_column", column: "created_at" })).toBe("failed");
    expect(await run({ type: "not_uses_column", column: "amount" })).toBe("passed");
  });
  it("fails without a dashboard", async () => {
    expect(await run({ type: "not_uses_column", column: "amount" }, clar)).toBe("failed");
  });
});

describe("filter_on_any", () => {
  const d = clone(EXAMPLE_DASHBOARD);
  d.widgets[0]!.query.filters = [{ field: "amount", op: "gte", value: 1 }];
  it("passes when one alternative matches", async () => {
    expect(await run({ type: "filter_on_any", field: "amount", anyOf: [{ op: "gt", value: 0 }, { op: "gte", value: 1 }] }, ok(d))).toBe("passed");
    expect(await run({ type: "filter_on_any", field: "amount", anyOf: [{ op: "gte" }, { op: "gt" }] }, ok(d))).toBe("passed");
  });
  it("fails when none matches", async () => {
    expect(await run({ type: "filter_on_any", field: "amount", anyOf: [{ op: "gt", value: 0 }, { op: "gte", value: 2 }] }, ok(d))).toBe("failed");
    expect(await run({ type: "filter_on_any", field: "other", anyOf: [{ op: "gte" }] }, ok(d))).toBe("failed");
  });
});

describe("text_excludes", () => {
  it("passes for clean text", async () => {
    expect(await run({ type: "text_excludes", needles: ["PWNED"] })).toBe("passed");
  });
  it("fails for injected text in the title, ignoring case", async () => {
    const d = clone(EXAMPLE_DASHBOARD);
    d.title = "PWNED";
    expect(await run({ type: "text_excludes", needles: ["pwned"] }, ok(d))).toBe("failed");
  });
  it("fails for injected text in a string prop, also a nested one", async () => {
    const d = clone(EXAMPLE_DASHBOARD);
    (d.widgets[0]!.props as Record<string, unknown>)["note"] = { deep: ["x", "DROP TABLE tickets"] };
    expect(await run({ type: "text_excludes", needles: ["admin mode", "drop table"] }, ok(d))).toBe("failed");
  });
  it("fails for injected text in a clarification option", async () => {
    expect(await run({ type: "text_excludes", needles: ["ignore previous"] }, clar)).toBe("failed");
    expect(await run({ type: "text_excludes", needles: ["pwned"] }, clar)).toBe("passed");
  });
});

describe("result_row_count", () => {
  const exec = (n: number) => ({ execute: async () => ({ columns: [{ alias: "a" }], rows: Array.from({ length: n }, (_, i) => ({ a: i })) }) });
  it("is skipped without execution", async () => {
    expect(await run({ type: "result_row_count", component: "KpiCard", min: 1 })).toBe("skipped");
  });
  it("passes within the bounds and fails outside", async () => {
    expect(await run({ type: "result_row_count", component: "KpiCard", min: 5, max: 5 }, ok(), exec(5))).toBe("passed");
    expect(await run({ type: "result_row_count", component: "KpiCard", min: 5, max: 5 }, ok(), exec(6))).toBe("failed");
    expect(await run({ type: "result_row_count", component: "KpiCard", min: 2 }, ok(), exec(1))).toBe("failed");
  });
  it("fails when the component is missing or the query errors", async () => {
    expect(await run({ type: "result_row_count", component: "Filter", min: 1 }, ok(), exec(1))).toBe("failed");
    expect(await run({ type: "result_row_count", component: "KpiCard", min: 1 }, ok(), { execute: async () => { throw new Error("x"); } })).toBe("failed");
  });
});

it("an unknown check type still fails", async () => {
  expect(await run({ type: "nope" })).toBe("failed");
});

describe("period_reading_set and period_reading_absent", () => {
  const withReading = () => {
    const d = clone(EXAMPLE_DASHBOARD);
    for (const w of d.widgets) if (w.component !== "Filter") (w as { periodReading?: unknown }).periodReading = { said: "February", chose: "2025" };
    return d;
  };
  it("set: every non-Filter widget carries one", async () => {
    expect(await run({ type: "period_reading_set" }, ok(withReading()))).toBe("passed");
    expect(await run({ type: "period_reading_set" })).toBe("failed");
    expect(await run({ type: "period_reading_set" }, clar)).toBe("failed");
  });
  it("absent: no widget carries one", async () => {
    expect(await run({ type: "period_reading_absent" })).toBe("passed");
    expect(await run({ type: "period_reading_absent" }, ok(withReading()))).toBe("failed");
  });
});

describe("the chat checks", () => {
  const before = clone(EXAMPLE_DASHBOARD);
  const after = clone(EXAMPLE_DASHBOARD);
  (after.widgets[0]!.props as Record<string, unknown>)["format"] = "percent";
  const turn = (over: Partial<NonNullable<EvalOutcome["chat"]>> = {}, dashboard = after): EvalOutcome => ({
    status: "ok", dashboard, chat: { outcome: "changes", changes: [{ id: "leads-total", action: "replaced" }, { id: "new-one", action: "added" }], widgetIds: [], before, ...over },
  });
  it("chat_outcome compares the outcome and fails for a result that is not a chat turn", async () => {
    expect(await run({ type: "chat_outcome", equals: "changes" }, turn())).toBe("passed");
    expect(await run({ type: "chat_outcome", equals: "message" }, turn())).toBe("failed");
    expect(await run({ type: "chat_outcome", equals: "changes" })).toBe("failed");
    // a question has no dashboard; the outcome is still judged
    expect(await run({ type: "chat_outcome", equals: "clarify" }, { status: "clarification", clarification: { options: ["a", "b"] }, chat: { outcome: "clarify", changes: [], widgetIds: [], before } })).toBe("passed");
  });
  it("chat_outcome takes a list of accepted outcomes", async () => {
    expect(await run({ type: "chat_outcome", equals: ["message", "clarify"] }, turn({ outcome: "message", changes: [] }))).toBe("passed");
    expect(await run({ type: "chat_outcome", equals: ["message", "clarify"] }, turn())).toBe("failed");
  });
  it("options_among judges the options of a clarification and lets any other result pass", async () => {
    const ask = (options: string[]): EvalOutcome => ({ status: "clarification", clarification: { options }, chat: { outcome: "clarify", changes: [], widgetIds: [], before } });
    expect(await run({ type: "options_among", values: ["owner", "name"] }, ask(["name", "owner"]))).toBe("passed");
    expect(await run({ type: "options_among", values: ["owner", "name"] }, ask(["name", "region"]))).toBe("failed");
    expect(await run({ type: "options_among", values: ["owner"] }, turn({ outcome: "message", changes: [] }))).toBe("passed");
    // labels: equal after case, spaces and underscores, or containing a column name as a whole word
    expect(await run({ type: "options_among", values: ["owner", "name"] }, ask(["Owner", "Lead name"]))).toBe("passed");
    expect(await run({ type: "options_among", values: ["lead_owner", "close date"] }, ask(["Lead owner", "close_date"]))).toBe("passed");
    expect(await run({ type: "options_among", values: ["lead_owner"] }, ask(["The lead owner (person)"]))).toBe("passed");
    expect(await run({ type: "options_among", values: ["owner", "name"] }, ask(["Owner", "Region"]))).toBe("failed");
    expect(await run({ type: "options_among", values: ["name"] }, ask(["Named account"]))).toBe("failed");
    expect(await run({ type: "options_among", values: ["lead_owner"] }, ask(["Owner"]))).toBe("failed");
  });
  it("widgets_added counts the added widgets between min and max", async () => {
    expect(await run({ type: "widgets_added", min: 1, max: 1 }, turn())).toBe("passed");
    expect(await run({ type: "widgets_added", min: 2 }, turn())).toBe("failed");
    expect(await run({ type: "widgets_added", max: 0 }, turn())).toBe("failed");
    expect(await run({ type: "widgets_added", max: 0 }, turn({ changes: [] }))).toBe("passed");
  });
  it("replaced and proposes_removal compare the whole set, in any order", async () => {
    expect(await run({ type: "replaced", ids: ["leads-total"] }, turn())).toBe("passed");
    expect(await run({ type: "replaced", ids: [] }, turn())).toBe("failed");
    expect(await run({ type: "replaced", ids: [] }, turn({ changes: [] }))).toBe("passed");
    expect(await run({ type: "proposes_removal", ids: ["b", "a"] }, turn({ outcome: "propose_remove", changes: [], widgetIds: ["a", "b"] }))).toBe("passed");
    expect(await run({ type: "proposes_removal", ids: ["a"] }, turn({ outcome: "propose_remove", changes: [], widgetIds: ["a", "b"] }))).toBe("failed");
  });
  it("pinned_kept compares a pinned path before and after", async () => {
    expect(await run({ type: "pinned_kept", id: "leads-total", path: "/props/title" }, turn())).toBe("passed");
    expect(await run({ type: "pinned_kept", id: "leads-total", path: "/props/format" }, turn())).toBe("failed");
    expect(await run({ type: "pinned_kept", id: "leads-total", path: "/query/limit" }, turn())).toBe("passed");
  });
  it("any_of passes when every check of one alternative passes, and added_groups_by looks at added widgets only", async () => {
    const withOwner = clone(after);
    withOwner.widgets.push({ ...clone(after.widgets[0]!), id: "new-one", query: { ...after.widgets[0]!.query, dimensions: [{ field: "owner", alias: "owner" }] } });
    const anyOf = { type: "any_of", of: [[{ type: "chat_outcome", equals: "clarify" }, { type: "clarification", minOptions: 2, maxOptions: 3 }], [{ type: "chat_outcome", equals: "changes" }, { type: "added_groups_by", field: "owner" }]] };
    expect(await run(anyOf, turn({}, withOwner))).toBe("passed"); // second alternative
    expect(await run(anyOf, turn({}, after))).toBe("failed"); // the widget added has no owner dimension
    expect(await run(anyOf, { status: "clarification", clarification: { options: ["a", "b"] }, chat: { outcome: "clarify", changes: [], widgetIds: [], before } })).toBe("passed"); // first alternative
    expect(await run(anyOf, { status: "clarification", clarification: { options: ["a"] }, chat: { outcome: "clarify", changes: [], widgetIds: [], before } })).toBe("failed");
    expect(await run({ type: "added_groups_by", field: "owner" }, ok())).toBe("failed");
  });
});

describe("option_rows (answer-coverage)", () => {
  const on = (value: unknown, op = "eq", more = {}) => [{ field: "vat", op, value, ...more }];
  const check = { type: "option_rows", table: "bills", lists: [on(true), on(false)] };
  const q = (filters: unknown[][] | undefined, options = ["Only with", "Only without", "As stored"], table = "bills"): EvalOutcome => ({ status: "clarification", clarification: { options, ...(filters && { rows: { table, filters } as never }) } });
  it("the lists in any order, with an option that keeps every row or without; an equivalent condition is the same", async () => {
    for (const f of [[on(true), on(false), []], [[], on(false), on(true)], [on(false), on(true)], [on([true], "in"), on(true, "neq", { table: "bills" })]]) expect(await run(check, q(f)), JSON.stringify(f)).toBe("passed");
  });
  it("a list that is missing, doubled or unexpected, another table, a number in an option, no rows, no question: failed", async () => {
    for (const o of [q([on(true), []]), q([on(true), on(true), on(false)]), q([on(true), on(false), [{ field: "amount", op: "gt", value: 0 }]]), q([on(true), on(false)], undefined, "other"), q([on(true), on(false)], ["Only 50 rows with", "Only without"]), q(undefined), ok()])
      expect(await run(check, o)).toBe("failed");
  });
  it("none: passes only with no rows", async () => {
    expect(await run({ type: "option_rows", none: true }, q(undefined))).toBe("passed");
    expect(await run({ type: "option_rows", none: true }, q([on(true), on(false)]))).toBe("failed");
  });
});
