import { describe, expect, it } from "vitest";
import { validateWidget } from "@paneloom/catalog";
import { nullsOut } from "../src/nulls.js";

/** A widget whose only join is `join`; the rest of it is invalid on purpose, so only the join's errors are checked. */
const widget = (join: unknown) => ({ id: "w1", component: "BarChart", query: { table: "orders", joins: [join] } });
const joinErrors = (w: unknown) => {
  const r = validateWidget(w);
  return r.ok ? [] : r.errors.filter((e) => e.path.startsWith("/query/joins/0"));
};

describe("a join without via", () => {
  it("reads as via null: no error on the join and the same widget as an explicit null", () => {
    const missing = nullsOut(widget({ table: "customers" }));
    expect(joinErrors(missing)).toEqual([]);
    expect(nullsOut(widget({ table: "customers", via: null }))).toEqual(missing);
    expect(joinErrors(nullsOut(widget({ table: "customers", via: null })))).toEqual([]);
  });

  it("an explicit null is dropped to the same shape, and a named via is kept", () => {
    const named = { table: "addresses", as: "billing", via: "orders_billing_fk" };
    expect(nullsOut(widget(named))).toEqual(widget(named));
    expect(nullsOut(widget({ table: "customers", via: null })).query.joins).toEqual([{ table: "customers" }]);
  });

  it("a via of the wrong type is still an error", () => {
    expect(joinErrors(nullsOut(widget({ table: "customers", via: 5 })))).toContainEqual(expect.objectContaining({ code: "invalid_type", path: "/query/joins/0/via" }));
    expect(joinErrors(nullsOut(widget({ table: "customers", via: ["orders_billing_fk"] })))).toContainEqual(expect.objectContaining({ path: "/query/joins/0/via" }));
  });
});
