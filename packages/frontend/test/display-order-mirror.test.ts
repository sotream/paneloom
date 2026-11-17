import { describe, expect, it } from "vitest";
import { foldOther } from "@paneloom/design-system";
import { displayOrder } from "@paneloom/catalog/display-order";

// the export orders a bar chart with `displayOrder`; the screen with `foldOther`: the same cases, the same order
describe("the bar chart's order on the screen and in the export", () => {
  it("largest first, ties in the query's order, a value that is not a number last", () => {
    const items = [{ c: "a", n: 1 }, { c: "b", n: Number.NaN }, { c: "c", n: 9 }, { c: "d", n: 9 }, { c: "e", n: 4 }];
    const screen = foldOther(items.map((i) => ({ category: i.c, value: i.n })), { top: 20, summable: false }).map((r) => r.category);
    const columns = [{ alias: "c", kind: "dimension" as const, type: "text" }, { alias: "n", kind: "measure" as const, type: "number" }];
    const file = displayOrder({ component: "BarChart", props: {}, query: { measures: [{ alias: "n" }], orderBy: [] } }, columns, items.map((i) => ({ c: i.c, n: i.n }))).map((r) => r.c);
    expect(file).toEqual(screen);
    expect(file).toEqual(["c", "d", "e", "a", "b"]);
  });
});
