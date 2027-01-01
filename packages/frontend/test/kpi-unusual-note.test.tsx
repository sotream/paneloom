import { render } from "@testing-library/react";
import { expect, it } from "vitest";
import { KpiCard } from "../src/canvas/widgets.js";

it("an unusual-rows note with no decision is under the change, whole, with no button", () => {
  const widget = { component: "KpiCard", layout: { h: 2 }, query: { table: "tickets", dimensions: [], measures: [{ agg: "count", as: "n" }] }, props: {} } as never;
  const result = { columns: [{ alias: "n", kind: "measure" }], rows: [{ n: 8963 }], unusual: [{ kind: "after_today", column: "created_at", count: 3, from: "2027-01-05", to: "2027-01-07" }] } as never;
  const { container } = render(<KpiCard widget={widget} result={result} />);
  expect(container.querySelector(".pl-kpi__note")?.textContent).toBe("3 tickets are dated after today");
  expect(container.querySelector("button")).toBeNull();
});
