import { describe, expect, it } from "vitest";
import { isRemovalRequest } from "../src/api/chat.js";

describe("isRemovalRequest", () => {
  it.each(["Delete", "remove it", "Hide this widget please", "remove MRR by country", "Please get rid of the selected widget.", "drop"])("%s", (m) => {
    expect(isRemovalRequest(m, "MRR by country")).toBe(true);
  });
  it.each(["remove the legend", "hide the zero rows", "add a table", "delete and add", "remove remove", "", "Elimina esto"])("%s", (m) => {
    expect(isRemovalRequest(m, "MRR by country")).toBe(false);
  });
});
