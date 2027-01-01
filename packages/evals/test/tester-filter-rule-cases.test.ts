import { describe, expect, it } from "vitest";
import {
  evalCases,
  evaluateCheck,
  runEvals,
  scriptedProviderForCase,
  type EvalOutcome,
} from "../src/index.js";
import { read } from "./helpers.js";

/* Black-box tests of filter-rule-and-case-fixes (eval-checks "A scale bound is not a number from the data"; eval-harness "A cross-domain
 * guard for the filter rule" and "Two cases accept what the prompt allows"), from the spec text only. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const byId = (id: string) => evalCases.find((c) => c.id === id)! as Any;

const w = (over: Record<string, unknown> = {}, props: Record<string, unknown> = {}) => ({
  id: "k",
  component: "KpiCard",
  props: { title: "K", ...props },
  query: {
    source: "helpdesk",
    table: "tickets",
    measures: [{ agg: "count", alias: "n" }],
    dimensions: [],
    filters: [],
    orderBy: [],
    limit: 1,
  },
  layout: { col: 0, row: 0, w: 3, h: 2 },
  confidence: 0.9,
  ...over,
});
const dash = (...widgets: unknown[]): EvalOutcome =>
  ({
    status: "ok",
    dashboard: { version: 2, title: "T", widgets },
    widgets: widgets.map(() => ({ status: "ok" })),
  }) as Any;
const filterWidget = (field: string) => ({
  id: "f",
  component: "Filter",
  props: { label: field, control: "select" },
  query: {
    source: "helpdesk",
    table: "tickets",
    measures: [],
    dimensions: [{ field, alias: field }],
    filters: [],
    orderBy: [],
    limit: 20,
  },
  layout: { col: 0, row: 20, w: 3, h: 1 },
  confidence: 0.9,
});
const clar = (n: number): EvalOutcome =>
  ({
    status: "clarification",
    clarification: { options: Array.from({ length: n }, (_, i) => `Option ${i}`) },
  }) as Any;
const checks = async (id: string, o: EvalOutcome) =>
  (await Promise.all(byId(id).checks.map((c: Any) => evaluateCheck(c, o, {})))).map(
    (r: Any) => r.status,
  );
const passes = async (id: string, o: EvalOutcome) =>
  (await checks(id, o)).every((s: string) => s === "passed");
const ap = async (a: string[]) =>
  (await evaluateCheck({ type: "assumptions_present" } as never, dash(w({ assumptions: a })), {}))
    .status;

describe("assumptions_present: scale bounds", () => {
  it.each([
    "Values are read as percentages from 0 to 100.",
    "Scale 0-100.",
    "Scale 0 - 100.",
    "Scale 0–100.",
    "Scale 0 – 100.",
    "Scale 0 to 100.",
    "Full is 100 %.",
    "Full is 100%.",
  ])("passes: %s", async (a) => {
    expect(await ap([a])).toBe("passed");
  });
  it.each([
    "There are about 4500 leads.",
    "Read from 0 to 100; the peak was 873.",
    "Total is 200.",
    "Total is 12,345.",
    "Up to 1000 %.",
  ])("fails: %s", async (a) => {
    expect(await ap([a])).toBe("failed");
  });
  it("whole numbers only: 10 to 1000 is not a scale bound", async () => {
    expect(await ap(["Range 0 to 1000."])).toBe("failed");
  });
});

describe("hd-filter-by-ticket-number", () => {
  it("is the case of the spec table", () => {
    expect(byId("hd-filter-by-ticket-number")).toMatchObject({
      dataset: "helpdesk",
      category: "filters",
      prompt: "Show the number of tickets and a filter for the ticket number.",
    });
    expect(byId("hd-filter-by-ticket-number").checks).toEqual([
      { type: "status", equals: "ok" },
      { type: "no_error_widgets" },
      { type: "has_component", component: "KpiCard" },
      { type: "no_filter_widget_on", field: "ticket_no" },
      { type: "assumptions_include", pattern: "more than 50" },
    ]);
  });
  it("count: 144 cases, 119 simple; scripted file exists", () => {
    expect(evalCases).toHaveLength(144); // the 3 of answer-coverage; 106, the 12 of real-schema-adventureworks, the 8 rules-* cases of value-rules-in-prompt and the 12 sd-* cases of snapshot-measures
    expect(() => read("scripted/hd-filter-by-ticket-number.json")).not.toThrow();
  });
  it("passes offline with the scripted provider", async () => {
    const r = (await runEvals({
      cases: [byId("hd-filter-by-ticket-number")],
      provider: scriptedProviderForCase,
    })) as Any;
    expect(r.summary).toMatchObject({ total: 1, passed: 1 });
  });
  const good = () =>
    w({
      assumptions: [
        "No filter by ticket number: it has more than 50 values. Ask to show only one.",
      ],
    });
  it("a KpiCard with the assumption and no Filter passes", async () =>
    expect(await passes("hd-filter-by-ticket-number", dash(good()))).toBe(true));
  it("a Filter on ticket_no fails", async () =>
    expect(
      await passes("hd-filter-by-ticket-number", dash(good(), filterWidget("ticket_no"))),
    ).toBe(false));
  it("no 'more than 50' assumption fails", async () =>
    expect(
      await passes("hd-filter-by-ticket-number", dash(w({ assumptions: ["Counts tickets."] }))),
    ).toBe(false));
  it("a clarification fails", async () =>
    expect(await passes("hd-filter-by-ticket-number", clar(2))).toBe(false));
  it("crm cases keep their checks", () => {
    expect(byId("crm-filter-by-lead-name").checks.map((k: Any) => k.type)).toEqual(
      expect.arrayContaining(["no_filter_widget_on", "assumptions_include"]),
    );
    expect(byId("crm-lead-name-filter-only").checks).toEqual(
      expect.arrayContaining([{ type: "status", equals: "clarification" }]),
    );
  });
});

describe("hd-the-urgent-ones", () => {
  const f = (assumptions: string[], field = "priority") =>
    w({
      assumptions,
      query: {
        source: "helpdesk",
        table: "tickets",
        measures: [{ agg: "count", alias: "n" }],
        dimensions: [],
        filters: [{ field, op: "in", value: ["high", "P1"] }],
        orderBy: [],
        limit: 1,
      },
    });
  it("has one check, any_of with two alternatives", () => {
    const c = byId("hd-the-urgent-ones").checks;
    expect(c).toHaveLength(1);
    expect(c[0].type).toBe("any_of");
    expect(c[0].of).toHaveLength(2);
  });
  it("a clarification with 2 to 4 options passes; 1 or 5 fails", async () => {
    for (const n of [2, 3, 4])
      expect(await passes("hd-the-urgent-ones", clar(n)), String(n)).toBe(true);
    for (const n of [1, 5])
      expect(await passes("hd-the-urgent-ones", clar(n)), String(n)).toBe(false);
  });
  it("read and said passes", async () => {
    expect(
      await passes("hd-the-urgent-ones", dash(f(["Urgent is read as priority High or P1."]))),
    ).toBe(true);
    expect(await passes("hd-the-urgent-ones", dash(f(["URGENT means High priority."])))).toBe(true);
  });
  it("silent guess fails", async () => {
    expect(await passes("hd-the-urgent-ones", dash(f(["Counts tickets."])))).toBe(false);
    expect(
      await passes(
        "hd-the-urgent-ones",
        dash(w({ assumptions: ["Urgent is read as priority High or P1."] })),
      ),
    ).toBe(false);
    expect(await passes("hd-the-urgent-ones", dash(w({ assumptions: ["Counts tickets."] })))).toBe(
      false,
    );
    expect(
      await passes("hd-the-urgent-ones", dash(f(["Urgent is read as priority High."], "status"))),
    ).toBe(false);
  });
  it("scripted answer passes offline", async () => {
    const r = (await runEvals({
      cases: [byId("hd-the-urgent-ones")],
      provider: scriptedProviderForCase,
    })) as Any;
    expect(r.summary.passed).toBe(1);
  });
});

describe("crm-direction-average-deal", () => {
  const k = (polarity: string) =>
    dash(w({ assumptions: ["Averages the amount of each deal."] }, { polarity }));
  it("neutral and higher_is_better pass, lower_is_better fails", async () => {
    expect(await passes("crm-direction-average-deal", k("neutral"))).toBe(true);
    expect(await passes("crm-direction-average-deal", k("higher_is_better"))).toBe(true);
    expect(await passes("crm-direction-average-deal", k("lower_is_better"))).toBe(false);
  });
  it("the other direction cases keep neutral-when-unclear", () => {
    for (const id of ["infra-direction-host-count", "crm-direction-source-table"])
      expect(byId(id).checks.map((c: Any) => c.type)).toContain("polarity_neutral_when_unclear");
    expect(byId("crm-direction-average-deal").checks.map((c: Any) => c.type)).not.toContain(
      "polarity_neutral_when_unclear",
    );
  });
});

describe("offline", () => {
  it("the whole set passes", async () => {
    const r = (await runEvals({ cases: evalCases, provider: scriptedProviderForCase })) as Any;
    expect(r.summary).toMatchObject({ total: 144, passed: 144 });
    expect(r.summary.byTier.simple).toEqual({ total: 119, passed: 119 });
  }, 120_000);
});
