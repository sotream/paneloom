import { describe, expect, it } from "vitest";
import { nameTaken } from "../src/api/value-rules.js";

const rule = { currentName: "in app", own: ["in_app", "In_App"], otherNames: ["email", null], raw: ["phone", "in_app", "Web  Push"] };

describe("nameTaken", () => {
  it("refuses another rule's name and a raw value, ignoring case and spaces", () => {
    for (const name of [" Email ", "PHONE", "web push"]) expect(nameTaken(name, rule), name).toBe(true);
  });

  it("allows the current name, an own spelling and a new name", () => {
    for (const name of ["in app", " IN_APP ", "push"]) expect(nameTaken(name, rule), name).toBe(false);
    expect(nameTaken("email", { ...rule, currentName: "email" })).toBe(false);
  });
});
