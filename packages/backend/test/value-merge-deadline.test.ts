import { describe, expect, it, vi } from "vitest";

// a cold variants scan that outlasts the deadline: the turn gets no finding and no error
const started = vi.hoisted(() => vi.fn());
vi.mock("../src/api/access.js", async (orig) => ({ ...(await orig<typeof import("../src/api/access.js")>()), introspectWithVariants: () => { started(); return new Promise(() => undefined); } }));
vi.mock("../src/api/store.js", async (orig) => ({ ...(await orig<typeof import("../src/api/store.js")>()), getSettings: async () => ({ redactColumns: [] }) }));
const { findingAfterTurn } = await import("../src/api/findings.js");

describe("findingAfterTurn deadline", () => {
  it("answers undefined once the deadline passes", async () => {
    const pool = { query: async () => ({ rows: [{ redact_columns: [] }] }) };
    const doc = { version: 2, title: "t", widgets: [{ id: "w", component: "BarChart", props: {}, query: { source: "s", table: "orders", measures: [{ agg: "count", alias: "n" }], dimensions: [{ field: "city", alias: "city" }], filters: [], orderBy: [], limit: 5 }, layout: { col: 0, row: 0, w: 6, h: 3 }, confidence: 1 }] };
    const t = Date.now();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- minimal fakes
    const r = await findingAfterTurn({ pool } as any, { id: "d" }, doc as any, { id: "s" } as any, 50);
    expect(started).toHaveBeenCalled();
    expect(r).toBeUndefined();
    expect(Date.now() - t).toBeLessThan(1000);
  });
});
