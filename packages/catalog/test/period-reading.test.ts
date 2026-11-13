import { describe, expect, it } from "vitest";
import { validateDashboard } from "../src/index.js";
import { STAGE_FILTER, clone, mutate, withWidgets } from "./helpers.js";

const issues = (doc: unknown) => {
  const r = validateDashboard(doc);
  return r.ok ? [] : r.errors;
};

describe("periodReading", () => {
  it("is optional: absent changes nothing, a reading of words is valid", () => {
    expect(issues(mutate())).toEqual([]);
    expect(issues(mutate(["/widgets/0/periodReading", { said: "February", chose: "2025" }]))).toEqual([]);
  });
  it("each part is 1 to 40 characters of safe text, and nothing else is accepted", () => {
    expect(issues(mutate(["/widgets/0/periodReading", { said: "x".repeat(41), chose: "2025" }])).map((e) => e.path)).toEqual(["/widgets/0/periodReading/said"]);
    expect(issues(mutate(["/widgets/0/periodReading", { said: "", chose: "2025" }])).map((e) => e.path)).toEqual(["/widgets/0/periodReading/said"]);
    expect(issues(mutate(["/widgets/0/periodReading", { said: "Feb", chose: "2025", extra: 1 }])).length).toBeGreaterThan(0);
  });
  it("a Filter has no period to read", () => {
    const f = { ...clone(STAGE_FILTER), periodReading: { said: "February", chose: "2025" } };
    expect(issues(withWidgets(f)).map((e) => [e.code, e.path])).toContainEqual(["invalid_value", expect.stringMatching(/\/periodReading$/)]);
  });
});
