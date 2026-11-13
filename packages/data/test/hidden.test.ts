import { describe, expect, it } from "vitest";
import { isHiddenColumn } from "../src/hidden.js";

describe("isHiddenColumn", () => {
  it("a Settings entry as column, table.column or *.column", () => {
    expect(isHiddenColumn("leads", "plan", ["plan"])).toBe(true);
    expect(isHiddenColumn("leads", "plan", ["leads.plan"])).toBe(true);
    expect(isHiddenColumn("leads", "plan", ["*.plan"])).toBe(true);
    expect(isHiddenColumn("leads", "plan", ["other.plan"])).toBe(false);
    expect(isHiddenColumn("leads", "plan", [])).toBe(false);
  });
  it("the default redaction pattern", () => {
    expect(isHiddenColumn("users", "password_hash", [])).toBe(true);
    expect(isHiddenColumn("users", "api_token", [])).toBe(true);
    expect(isHiddenColumn("users", "stage", [])).toBe(false);
  });
});
