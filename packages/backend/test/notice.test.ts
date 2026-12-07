import { describe, expect, it } from "vitest";
import { buildNotice, type Notice } from "../src/notify/notice.js";
import { renderJson } from "../src/notify/render-json.js";
import { renderText } from "../src/notify/render-text.js";

const base = (): Notice => ({
  event: "alert.triggered",
  job: { id: "j1", kind: "alert", name: "Revenue drop" },
  dashboard: { id: "d1", title: "Sales" },
  items: [{ title: "Revenue", status: "ok", value: 1234.5, formatted: "$1,234.50", bucket: "2026-11-16" }],
  alert: { operator: "lt", threshold: 2000, state: "triggered", previousState: "ok" },
  test: false,
});
const at = new Date("2026-11-17T10:00:00Z");

describe("the notice", () => {
  it("renderers read named fields only: an extra field never appears", () => {
    const n = { ...base(), rows: ["CANARY-ROW"], sql: "select CANARY-HIDDEN", dashboard: { id: "d1", title: "Sales", source: "CANARY-SOURCE" } } as unknown as Notice;
    n.items = [{ ...n.items[0]!, row: "CANARY-ROW", column: "CANARY-HIDDEN" } as never];
    for (const x of [n, buildNotice(n)]) {
      const text = renderText(x, { at });
      const json = renderJson(x, { id: "x", createdAt: at });
      expect(JSON.stringify(text) + json).not.toMatch(/CANARY/);
    }
    expect(Object.keys(buildNotice(n)).sort()).toEqual(["alert", "dashboard", "event", "items", "job", "test"]);
  });

  it("the JSON body holds the documented fields and nothing else", () => {
    const body = JSON.parse(renderJson(base(), { id: "dl1", createdAt: at, publicUrl: "https://p.example.test/" }));
    expect(body).toEqual({
      id: "dl1", type: "alert.triggered", createdAt: "2026-11-17T10:00:00.000Z", test: false,
      job: { id: "j1", kind: "alert", name: "Revenue drop" },
      dashboard: { id: "d1", title: "Sales", url: "https://p.example.test/#/dashboards/d1" },
      alert: { operator: "lt", threshold: 2000, state: "triggered", previousState: "ok" },
      items: [{ title: "Revenue", status: "ok", value: 1234.5, formatted: "$1,234.50", bucket: "2026-11-16" }],
    });
    const rep = JSON.parse(renderJson({ ...base(), event: "report", alert: undefined }, { id: "dl2", createdAt: at }));
    expect(rep.alert).toBeUndefined();
    expect(rep.dashboard).toEqual({ id: "d1", title: "Sales" });
  });

  it("the text has the lines, the condition in words, UTC time, no filters, a link, a footer; no HTML", () => {
    const r = renderText(base(), { at, publicUrl: "https://p.example.test" });
    if (!r.ok) throw new Error("unsafe");
    expect(r.subject).toBe("[Paneloom] Alert triggered: Revenue drop");
    expect(r.text).toContain("Dashboard: Sales");
    expect(r.text).toContain("Revenue: $1,234.50 (16 Nov 2026)");
    expect(r.text).toContain("the value is less than 2000");
    expect(r.text).toContain("ok -> triggered");
    expect(r.text).toContain("Time: 17 Nov 2026, 10:00 UTC");
    expect(r.text).toContain("No dashboard filters applied.");
    expect(r.text).toContain("https://p.example.test/#/dashboards/d1");
    expect(r.text).not.toMatch(/<html|src=|http:\/\//);
  });

  it("the bucket after a number follows its unit; the webhook JSON stays ISO", () => {
    const line = (item: object) => {
      const r = renderText({ ...base(), items: [{ ...base().items[0]!, ...item }] }, { at });
      if (!r.ok) throw new Error("unsafe");
      return r.text.split("\r\n").find((l) => l.startsWith("Revenue:"));
    };
    expect(line({ bucket: "2026-03-01", timeBucket: "month" })).toBe("Revenue: $1,234.50 (Mar 2026)");
    expect(line({ bucket: "2026-01-01", timeBucket: "quarter" })).toBe("Revenue: $1,234.50 (Q1 2026)");
    expect(line({ bucket: "2026-01-01", timeBucket: "year" })).toBe("Revenue: $1,234.50 (2026)");
    expect(line({ bucket: "2026-03-01", timeBucket: "week" })).toBe("Revenue: $1,234.50 (1 Mar 2026)");
    expect(line({ bucket: "2026-03-01" })).toBe("Revenue: $1,234.50 (1 Mar 2026)");
    const json = JSON.parse(renderJson({ ...base(), items: [{ ...base().items[0]!, bucket: "2026-03-01", timeBucket: "month" }] }, { id: "x", createdAt: at }));
    expect(json.items[0].bucket).toBe("2026-03-01");
    expect(json.items[0].timeBucket).toBeUndefined();
  });

  it("no link without a public address; no data and unavailable lines; the test prefix", () => {
    const n: Notice = {
      ...base(), event: "report", alert: undefined, test: true,
      items: [{ title: "A", status: "no_data", value: null, formatted: "" }, { title: "B", status: "unavailable", value: null, formatted: "", class: "column_hidden" }],
    };
    const r = renderText(n, { at });
    if (!r.ok) throw new Error("unsafe");
    expect(r.subject).toBe("[Test] [Paneloom] Report: Revenue drop");
    expect(r.text).toContain("A: no data");
    expect(r.text).toContain("B: unavailable (column_hidden)");
    expect(r.text).not.toMatch(/#\/dashboards/);
    expect(r.text).toContain("Sales");
  });

  it.each([
    ["x\r\nBcc: victim@x.test"], ["a\nb"], ["a\u0000b"], ["a\u007fb"], ["a b"], ["a b"], ["a‮b"], ["a⁦b"], ["a\u0085b"], ["a\u001bb"],
  ])("a control character in a user string (%j) refuses the message", (bad) => {
    for (const n of [
      { ...base(), job: { ...base().job, name: bad } },
      { ...base(), dashboard: { id: "d1", title: bad } },
      { ...base(), items: [{ ...base().items[0]!, title: bad }] },
    ]) expect(renderText(n, { at })).toEqual({ ok: false, class: "unsafe_text" });
  });

  it("buildNotice refuses what the type forbids at run time", () => {
    const it = base().items[0]!;
    for (const bad of [{ ...it, value: NaN }, { ...it, value: Infinity }, { ...it, bucket: "2026-11-16T00:00:00Z" }, { ...it, bucket: "Berlin" }, { ...it, class: "boom" as never }]) {
      expect(() => buildNotice({ ...base(), items: [bad] })).toThrow("invalid notice");
    }
    expect(() => buildNotice({ ...base(), alert: { ...base().alert!, threshold: NaN } })).toThrow();
    expect(() => buildNotice({ ...base(), event: "x" as never })).toThrow();
  });
});
