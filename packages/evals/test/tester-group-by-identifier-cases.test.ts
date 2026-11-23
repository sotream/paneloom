// Black-box tests of group-by-identifier, eval-harness "Cases accept the id beside the name": the case files hold the id reading (no database).
import { describe, expect, it } from "vitest";
import { alternativesOf, byId, CASES, hasIdDimension, resultValues, scriptedOf, sqlOf, wrongOf } from "./tester-group-by-identifier-shared.js";

describe.each(CASES)("$id", ({ id, idField }) => {
  const rv = resultValues(byId(id).checks);
  it("keeps its existing reading and adds a wider one with anyColumnOrder", () => {
    const widths = [...new Set(rv.flatMap((r) => (r.values as unknown[][]).map((row) => row.length)))].sort();
    expect(widths.length, "two widths: the name reading and the id reading").toBeGreaterThanOrEqual(2);
    const wide = rv.filter((r) => (r.values as unknown[][]).every((row) => row.length > widths[0]!));
    expect(wide.length).toBeGreaterThanOrEqual(1);
    for (const r of wide) expect(r.anyColumnOrder, JSON.stringify(r).slice(0, 80)).toBe(true);
  });
  it("puts the readings in an any_of, the existing one first", () => {
    const checks = JSON.stringify(byId(id).checks);
    expect(checks).toContain('"type":"any_of"');
    const anyOfs: any[][] = []; // eslint-disable-line @typescript-eslint/no-explicit-any
    const walk = (n: unknown): void => {
      if (Array.isArray(n)) n.forEach(walk);
      else if (n && typeof n === "object") { if ((n as { type?: string }).type === "any_of") anyOfs.push((n as { of: never[][] }).of); Object.values(n).forEach(walk); }
    };
    walk(byId(id).checks);
    expect(anyOfs.length).toBeGreaterThanOrEqual(1);
    for (const of of anyOfs) {
      const first = resultValues(of[0]);
      if (first.length === 0) continue; // an any_of that is not about the result
      const w = (r: { values: unknown[][] }) => Math.min(...r.values.map((x) => x.length));
      const widest = Math.max(...of.flatMap((alt) => resultValues(alt).map((r) => w(r as never))));
      expect(w(first[0] as never), "the first alternative is the existing, narrower reading").toBeLessThanOrEqual(widest);
      expect(first[0]!.anyColumnOrder).not.toBe(true);
    }
  });
  it("has a hand-written SQL file that reads the id column", () => {
    expect(sqlOf(id).toLowerCase()).toContain(idField);
  });
  it("has a known answer grouped by the id in a DataTable", () => {
    const alts = alternativesOf(id);
    expect(alts.filter((a) => hasIdDimension(a.responses, idField)).length).toBeGreaterThanOrEqual(1);
  });
  it("leaves the scripted answer unchanged: it does not group by the id", () => {
    expect(hasIdDimension(scriptedOf(id), idField)).toBe(false);
  });
});

describe("the empty group", () => {
  it("shop-headcount-per-manager has [null, null, 1] and the readings without it", () => {
    const rows = resultValues(byId("shop-headcount-per-manager").checks).map((r) => r.values as unknown[][]);
    expect(rows.some((v) => v.some((r) => r.length === 3 && r[0] === null && r[1] === null && r[2] === 1))).toBe(true);
    expect(rows.some((v) => v.length > 0 && v.every((r) => r.length === 3 && r[0] !== null))).toBe(true);
    expect(rows.some((v) => v.some((r) => r.length === 2 && r[0] === null && r[1] === 1))).toBe(true);
  });
});

describe("a ranking with the id", () => {
  it("aw-top-vendors-by-spend has a wrong answer with the id of another vendor", () => {
    const w = wrongOf("aw-top-vendors-by-spend");
    expect(w.some((x) => x.responses[x.responses.length - 1]!.includes('"alias":"id"'))).toBe(true);
  });
});
