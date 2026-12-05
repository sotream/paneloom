import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Identifier, identifierParts, pageColumnWidths } from "../src/index.js";

describe("pageColumnWidths", () => {
  it("is 7 px a character plus 16 px of the longest value", () => {
    expect(pageColumnWidths([{ header: "Id", lines: ["abcdefghij"] }])).toEqual([86]);
  });
  it("counts the header", () => {
    expect(pageColumnWidths([{ header: "Last value", lines: ["1"] }])).toEqual([86]);
  });
  it("measures a two-line cell by the longer line", () => {
    expect(pageColumnWidths([{ header: "Destination", lines: ["Ops", "hooks.example.test"] }])).toEqual([7 * 18 + 16]);
  });
  it("is at least 72 and at most 280", () => {
    expect(pageColumnWidths([{ header: "a", lines: [] }, { header: "x", lines: ["y".repeat(80)] }])).toEqual([72, 280]);
  });
  it("gives the fill column its 120 px minimum", () => {
    const w = pageColumnWidths([{ header: "Column", lines: ["id"] }, { header: "Samples", lines: ["x".repeat(200)], fill: true }]);
    expect(w).toEqual([7 * 6 + 16 > 72 ? 7 * 6 + 16 : 72, 120]);
  });
  it("lines up tables that share their lines", () => {
    const cols = (lines: string[]) => [{ header: "Column", lines }];
    const shared = pageColumnWidths(cols(["order_id", "customer_lifetime_value_usd"]));
    expect(shared[0]).toBe(7 * 27 + 16);
    expect(pageColumnWidths(cols(["order_id"]))[0]).toBeLessThan(shared[0]!);
  });
});

describe("Identifier", () => {
  it("splits after each underscore", () => {
    expect(identifierParts("customer_lifetime_value")).toEqual(["customer_", "lifetime_", "value"]);
    expect(identifierParts("id")).toEqual(["id"]);
  });
  it("puts a wbr after each underscore and nowhere else", () => {
    const { container } = render(<span><Identifier>customer_lifetime_value</Identifier></span>);
    expect(container.querySelectorAll("wbr")).toHaveLength(2);
    expect(container.textContent).toBe("customer_lifetime_value");
    expect(render(<span><Identifier>id</Identifier></span>).container.querySelector("wbr")).toBeNull();
  });
});
