import { describe, expect, it } from "vitest";
import { rowCardText } from "../src/chat/row-finding.js";
import { unusualNotes } from "../src/canvas/unusual-notes.js";

const d = { codeMade: true as const, table: "tickets", column: "minutes", test: "nines" as const, value: 99999, count: 4, total: 100, agg: "avg" as const, others: 2 };

describe("leave out rows: the words", () => {
  it("the card says what changes, one row reads it", () => {
    expect(rowCardText(d, true)).toBe("They raise the averages. Excluding them changes the numbers in this dashboard and 2 others. The rows stay in your file, so you can include them again.");
    expect(rowCardText({ ...d, test: "after_today", count: 1, others: 0 }, false)).toBe("Excluding it changes the numbers in this dashboard. The row stays in your database, so you can include it again.");
  });
  it("a widget says what was excluded", () => {
    const widget = { query: { table: "tickets" } } as never;
    const result = { unusual: [{ kind: "after_today", column: "at", count: 1, from: "2027-01-05", to: "2027-01-05", leftOut: true }, { kind: "nines", column: "minutes", value: 99999, count: 4, agg: "avg", leftOut: true }] } as never;
    expect(unusualNotes(widget, result)).toEqual(["1 ticket dated after today excluded", "4 values of 99,999 excluded"]);
  });
});
