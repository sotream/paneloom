import { describe, expect, it } from "vitest";
import { validateDashboard, validateWidget, type ValidationIssue } from "../src/index.js";
import { EXAMPLE, SCHEMA, clone, mutate } from "./helpers.js";

const withA = (a: unknown) => mutate(["/widgets/0/assumptions", a]);
const paths = (doc: unknown): string[] => {
  const r = validateDashboard(doc, { schema: SCHEMA });
  return r.ok ? [] : r.errors.map((e: ValidationIssue) => e.path);
};

describe("assumptions", () => {
  it("a valid list", () => {
    expect(validateDashboard(withA(["Latest month is Nov 2026", "Higher is better"]), { schema: SCHEMA }).ok).toBe(true);
    const w = clone(EXAMPLE.widgets[0]!) as unknown as Record<string, unknown>;
    w["assumptions"] = ["Higher is better"];
    expect(validateWidget(w, { schema: SCHEMA }).ok).toBe(true);
  });
  it("six sentences and 160 characters are the limit", () => {
    expect(paths(withA(Array.from({ length: 6 }, () => "x".repeat(160))))).toEqual([]);
    expect(paths(withA(Array.from({ length: 7 }, () => "x")))).toEqual(["/widgets/0/assumptions"]);
    expect(paths(withA(["ok", "x".repeat(161)]))).toEqual(["/widgets/0/assumptions/1"]);
    expect(paths(withA([""]))).toEqual(["/widgets/0/assumptions/0"]);
  });
  it("the safe-text rule", () => {
    expect(paths(withA(["fine", "bad\u0007text"]))).toEqual(["/widgets/0/assumptions/1"]);
    expect(paths(withA(["bad‮text"]))).toEqual(["/widgets/0/assumptions/0"]);
  });
  it("only strings in an array", () => {
    expect(paths(withA("one"))).toEqual(["/widgets/0/assumptions"]);
    expect(paths(withA([3]))).toEqual(["/widgets/0/assumptions/0"]);
  });
  it("an empty list is valid; a dashboard without them stays valid at version 2", () => {
    expect(validateDashboard(withA([]), { schema: SCHEMA }).ok).toBe(true);
    const r = validateDashboard(EXAMPLE, { schema: SCHEMA });
    expect(r.ok && r.value.version).toBe(2);
    expect(r.ok && "assumptions" in r.value.widgets[0]!).toBe(false);
  });
  it("is not pinnable", () => {
    expect(paths(mutate(["/widgets/0/pinned", ["/assumptions"]])).length).toBeGreaterThan(0);
  });
});
