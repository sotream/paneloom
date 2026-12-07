import { describe, expect, it } from "vitest";
import { renderJson } from "../src/notify/render-json.js";
import { renderText } from "../src/notify/render-text.js";

/* one-date-format, "The bucket in an email" and "A date with a time": the email text, UTC; the webhook JSON stays ISO. Written from the spec only. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const notice = (item: Any, o: Any = {}): Any => ({
  event: "report",
  job: { id: "11111111-1111-4111-8111-111111111111", kind: "report", name: "Weekly" },
  dashboard: { id: "22222222-2222-4222-8222-222222222222", title: "Sales" },
  items: [{ title: "Revenue", status: "ok", value: 12400, formatted: "$12,400", ...item }],
  test: false,
  ...o,
});
const text = (item: Any, at = new Date("2026-12-04T14:30:05Z")): string => (renderText(notice(item), { at }) as Any).text;

describe("the email text", () => {
  it("'Time: 4 Dec 2026, 14:30 UTC', not ISO, seconds dropped, whatever today is", () => {
    const t = text({ bucket: "2026-03-01", timeBucket: "day" });
    expect(t).toContain("Time: 4 Dec 2026, 14:30 UTC");
    expect(t).not.toMatch(/Time: 2026-12-04/);
    expect(text({}, new Date("2025-01-09T03:07:59Z"))).toContain("Time: 9 Jan 2025, 03:07 UTC");
  });
  it("the bucket after a number: day and week '(1 Mar 2026)', month '(Mar 2026)', quarter '(Q1 2026)', year '(2026)'", () => {
    expect(text({ bucket: "2026-03-01", timeBucket: "day" })).toContain("Revenue: $12,400 (1 Mar 2026)");
    expect(text({ bucket: "2026-03-02", timeBucket: "week" })).toContain("Revenue: $12,400 (2 Mar 2026)");
    expect(text({ bucket: "2026-03-01", timeBucket: "month" })).toContain("Revenue: $12,400 (Mar 2026)");
    expect(text({ bucket: "2026-01-01", timeBucket: "quarter" })).toContain("Revenue: $12,400 (Q1 2026)");
    expect(text({ bucket: "2026-01-01", timeBucket: "year" })).toContain("Revenue: $12,400 (2026)");
  });
  it("with no known bucket it is a day, never ISO; no bucket at all adds no parentheses", () => {
    const t = text({ bucket: "2026-03-01" });
    expect(t).toContain("(1 Mar 2026)");
    expect(t).not.toContain("2026-03-01");
    expect(text({})).not.toMatch(/Revenue: \$12,400 \(/);
  });
  it("a date of last year keeps its year", () => {
    expect(text({ bucket: "2025-12-01", timeBucket: "month" })).toContain("(Dec 2025)");
    expect(text({ bucket: "2025-03-01", timeBucket: "day" }, new Date("2026-01-02T00:00:00Z"))).toContain("(1 Mar 2025)");
  });
});

describe("the webhook JSON stays ISO", () => {
  it("the bucket is the stored ISO text", () => {
    const j = renderJson(notice({ bucket: "2026-03-01", timeBucket: "month" }), { id: "d-1", createdAt: new Date("2026-12-04T14:30:05Z"), publicUrl: "https://paneloom.example.test" });
    expect(j).toContain("2026-03-01");
    expect(j).toContain("2026-12-04T14:30:05");
    expect(j).not.toMatch(/Mar 2026|1 Mar|4 Dec|UTC/);
  });
});
