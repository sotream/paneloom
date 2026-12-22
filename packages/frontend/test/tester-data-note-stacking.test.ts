import { describe, expect, it } from "vitest";
import { nameFromFile } from "../src/source-name.js";

/* Black-box test of openspec/changes/data-note-stacking (#1106), readable-names "Other keys keep humanField": a file name never gets the currency format. */
describe("nameFromFile keeps humanField (readable-names)", () => {
  it("sales_usd.csv is 'Sales usd'", () => {
    expect(nameFromFile("sales_usd.csv")).toBe("Sales usd");
  });
});
