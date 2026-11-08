import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { DASHBOARD_VERSION, dashboardSchema, widgetStates } from "../src/index.js";

const docs = resolve(import.meta.dirname, "../../../docs");

describe("widgetStates", () => {
  it("is pinned: the seven states of the shell, in that order", () => {
    expect(Object.keys(widgetStates)).toEqual(["ready", "loading", "assembling", "error", "slow", "empty", "low_confidence"]);
  });

  it("is frozen all the way down", () => {
    expect(Object.isFrozen(widgetStates)).toBe(true);
    for (const e of Object.values(widgetStates)) {
      expect(Object.isFrozen(e)).toBe(true);
      expect(Object.isFrozen(e.shellProps)).toBe(true);
    }
  });

  it("needs a title in every state and an error code only in error", () => {
    for (const [name, e] of Object.entries(widgetStates)) {
      expect(e.shellProps).toContain("title");
      expect(e.shellProps.includes("errorCode")).toBe(name === "error");
      expect(e.meaning.length).toBeGreaterThan(0);
      expect(e.meaning).not.toContain("\n");
    }
  });

  it("is not part of the dashboard description", () => {
    expect(DASHBOARD_VERSION).toBe(2);
    expect(JSON.stringify(dashboardSchema.shape)).not.toContain("loading");
    expect(dashboardSchema.safeParse({ version: 2, title: "t", widgets: [{ component: "WidgetShell" }] }).success).toBe(false);
  });

  it("is documented with the same names", () => {
    const catalog = readFileSync(resolve(docs, "catalog.md"), "utf8");
    const start = catalog.indexOf("## Widget states");
    expect(start).toBeGreaterThan(-1);
    const rest = catalog.slice(start + 3);
    const section = rest.slice(0, rest.includes("\n## ") ? rest.indexOf("\n## ") : undefined);
    const named = [...section.matchAll(/^\| `(\w+)` \|/gm)].map((m) => m[1]);
    expect(named).toEqual(Object.keys(widgetStates));
    expect(readFileSync(resolve(docs, "spec.md"), "utf8")).toContain("docs/catalog.md#widget-states");
  });
});
