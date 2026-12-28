import { describe, expect, it } from "vitest";
import type { Widget } from "@paneloom/catalog";
import { unusualNotes } from "../src/canvas/unusual-notes.js";
import type { RunResult } from "../src/types.js";

const widget = { query: { table: "tickets" } } as Widget;
const notes = (unusual: NonNullable<RunResult["unusual"]>) => unusualNotes(widget, { unusual } as RunResult);
const future = (count: number) => ({ kind: "after_today" as const, column: "created_at", count, from: "2027-01-05", to: "2027-01-07" });
const nines = (count: number, agg: "avg" | "sum") => ({ kind: "nines" as const, column: "minutes", value: 99999, count, agg });

describe("notes for unusual rows", () => {
  it("states the fact, groups digits and reads right at 1", () => {
    expect(notes([future(3), nines(4, "avg")])).toEqual(["3 tickets are dated after today", "4 values of 99,999 raise the averages"]);
    expect(notes([future(1), nines(1, "sum")])).toEqual(["1 ticket is dated after today", "1 value of 99,999 raises the total"]);
    expect(unusualNotes(widget, {} as RunResult)).toEqual([]);
  });
});
