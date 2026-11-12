import { describe, expect, it } from "vitest";
import { actorOf, publicLabel } from "../src/api/util.js";

describe("the label of an actor on a version", () => {
  it("is cut before an @, so an email never reaches the dashboard's readers", () => {
    expect(publicLabel("ann@example.com")).toBe("ann");
    expect(publicLabel("ann.lee@corp.example.com")).toBe("ann.lee");
    expect(publicLabel("a@b@c")).toBe("a");
  });
  it("leaves a name, a token name and the static token alone", () => {
    for (const l of ["Ada Lovelace", "nightly", "static token", "user"]) expect(publicLabel(l)).toBe(l);
  });
  it("has a fallback when nothing is left before the @", () => {
    expect(publicLabel("@example.com")).toBe("user");
  });
  it("actorOf applies it and keeps the id and kind", () => {
    expect(actorOf({ actor: { id: "u_1", kind: "user", label: "ann@example.com" } })).toEqual({ id: "u_1", kind: "user", label: "ann" });
    expect(actorOf({ actor: null })).toBeUndefined();
  });
});
