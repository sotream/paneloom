import { describe, expect, it } from "vitest";
import { displayOrder } from "../src/index.js";

const columns = [
  { alias: "stage", kind: "dimension" as const, type: "text" },
  { alias: "n", kind: "measure" as const, type: "number" },
];
const query = (orderBy: { by: string; dir: "asc" | "desc" }[]) => ({ measures: [{ alias: "n" }], orderBy });
const rows = [{ stage: "lost", n: 5 }, { stage: "qualified", n: 9 }, { stage: "won", n: 9 }, { stage: "new", n: 2 }];
const stages = (r: { stage: string }[]) => r.map((x) => x.stage);

describe("displayOrder", () => {
  it("a bar chart is largest first by default, ties keep the query's order", () => {
    expect(stages(displayOrder({ component: "BarChart", props: {}, query: query([]) }, columns, rows))).toEqual(["qualified", "won", "lost", "new"]);
  });
  it("a natural-order bar chart follows the category in the direction of its orderBy", () => {
    const w = { component: "BarChart", props: { categoryOrder: "natural" }, query: query([{ by: "stage", dir: "desc" }]) };
    expect(stages(displayOrder(w, columns, rows))).toEqual(["won", "qualified", "new", "lost"]);
  });
  it("a natural-order chart ordered by its measure keeps the order of the rows", () => {
    const w = { component: "BarChart", props: { categoryOrder: "natural" }, query: query([{ by: "n", dir: "asc" }]) };
    expect(stages(displayOrder(w, columns, rows))).toEqual(stages(rows));
  });
  it("any other widget keeps the query's order", () => {
    expect(stages(displayOrder({ component: "DataTable", props: {}, query: query([{ by: "n", dir: "asc" }]) }, columns, rows))).toEqual(stages(rows));
  });
});
