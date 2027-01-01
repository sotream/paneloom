import { describe, expect, it } from "vitest";
import type { Widget } from "@paneloom/catalog";
import { markUnasked, typedMessages, unaskedFilters } from "../src/api/asked-filters.js";

type F = { field: string; op: string; value?: unknown; table?: string };
const widget = (filters: F[], more: object = {}) => ({ id: "w", component: "KpiCard", props: {}, query: { source: "s", table: "sales", measures: [], dimensions: [], filters, orderBy: [], limit: 1 }, ...more }) as unknown as Widget;
const vat = { field: "vat_included", op: "eq", value: false };
const eq = (field: string, value: unknown) => ({ field, op: "eq", value });
const asked = (text: string, f: F) => unaskedFilters(widget([f]), undefined, [text]).length === 0;

describe("when a filter is asked for", () => {
  it.each<[string, F, boolean]>([
    ["Total sales", vat, false],
    ["refunds by month", eq("type", "refund"), true],
    ["Refund, by month", eq("type", "Refunds"), true],
    ["deals we closed", eq("stage", "won"), false],
    ["a wonderful chart", eq("stage", "won"), false],
    ["sales in North America", eq("region", "north-america"), true],
    ["America, then the north", eq("region", "North America"), false],
    ["email and ads", { field: "channel", op: "in", value: ["email", "ads"] }, true],
    ["email only", { field: "channel", op: "in", value: ["email", "ads"] }, false],
    ["orders above 10,000", { field: "amount", op: "gt", value: 10000 }, true],
    ["orders above 10k", { field: "amount", op: "gt", value: 10000 }, false],
    ["orders above 0.5", { field: "amount", op: "gt", value: 0.5 }, true],
    ["sales with VAT included", vat, true],
    ["sales without VAT", vat, false],
    ["active users", eq("is_active", true), true],
    ["active users", eq("isActive", true), true],
    ["all of them", eq("is_id", true), false],
    ["leads with no owner", { field: "owner_id", op: "is_null" }, true],
    ["leads", { field: "owner_id", op: "is_null" }, false],
    ["open a chart of tickets", eq("status", "open"), true],
    ["продажі закритих угод", eq("stage", "won"), false],
    ["anything", eq("stage", "—"), false],
  ])("%s: %j is %s", (text, f, want) => {
    expect(asked(text, f)).toBe(want);
  });

  it("a date: only words that name a time", () => {
    const period = { field: "issued_on", op: "between", value: ["2026-10-01", "2026-12-31"] };
    for (const t of ["sales last month", "sales in 2026", "sales in May", "sales in MAY", "sales since March", "sales in Sep", "90 days of sales", "sales, today", "ytd sales", "sales before the move"]) expect(asked(t, period), t).toBe(true);
    for (const t of ["sales by month", "sales per day", "you may show sales", "1500 rows of sales", "market share", "week by week"]) expect(asked(t, period), t).toBe(false);
    expect(asked("sales last month", { field: "issued_on", op: "gte", value: "2026-12-01" })).toBe(true);
  });
});

describe("the state of a filter the widget already had", () => {
  it("is kept, unless the words now ask for it; an unknown state is not marked", () => {
    const email = eq("channel", "email");
    const before = widget([vat, email], { unasked: [0] });
    // the order changed and the table is written out
    const after = widget([{ ...email, table: "sales" }, vat]);
    expect(unaskedFilters(after, before, ["make it a bar chart"])).toEqual([1]);
    expect(unaskedFilters(after, before, ["with vat included"])).toEqual([]);
    expect(unaskedFilters(after, widget([vat, email]), ["make it a bar chart"])).toEqual([]);
    expect(unaskedFilters(widget([eq("channel", "ads")]), before, ["make it a bar chart"])).toEqual([0]);
  });
  it("the key is set, or absent when nothing is marked; a Filter widget has none", () => {
    expect(markUnasked(widget([vat]), undefined, ["Total"]).unasked).toEqual([0]);
    expect(markUnasked(widget([vat], { unasked: [0] }), undefined, ["VAT included"])).not.toHaveProperty("unasked");
    expect(markUnasked(widget([vat], { component: "Filter" }), undefined, ["Total"])).not.toHaveProperty("unasked");
  });
});

describe("the person's own words", () => {
  const user = (text: string) => ({ role: "user", text, outcome: null, detail: null });
  const ask = (...options: string[]) => ({ role: "assistant", text: "Which?", outcome: "clarify", detail: { options } });
  const done = { role: "assistant", text: "Done.", outcome: "changes", detail: {} };
  it("go back to the last turn that did not end in a question, without the picks", () => {
    expect(typedMessages([], "Total")).toEqual(["Total"]);
    expect(typedMessages([user("old"), done], "Total")).toEqual(["Total"]);
    expect(typedMessages([user("old"), done, user("won deals by person"), ask("Owner", "Creator")], "Owner")).toEqual(["won deals by person"]);
    expect(typedMessages([user("won deals by person"), ask("Owner", "Creator")], "the owner, please")).toEqual(["won deals by person", "the owner, please"]);
    expect(typedMessages([user("sales"), ask("Net", "Gross"), user("Net"), ask("By day", "By week")], "both")).toEqual(["sales", "both"]);
    expect(typedMessages([user("sales"), { ...ask(), detail: null }], "Net")).toEqual(["sales", "Net"]);
  });
});
