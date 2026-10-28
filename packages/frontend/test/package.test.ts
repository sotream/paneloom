import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const pkg = JSON.parse(readFileSync(resolve(import.meta.dirname, "../package.json"), "utf8")) as {
  dependencies: Record<string, string>;
  devDependencies: Record<string, string>;
};

describe("package.json", () => {
  it("has the dependencies of the spec, all exact", () => {
    expect(Object.keys(pkg.dependencies).sort()).toEqual(["@paneloom/catalog", "@paneloom/design-system", "react", "react-dom"]);
    expect(pkg.dependencies["@paneloom/catalog"]).toBe("workspace:*");
    for (const n of ["jsdom", "@testing-library/react", "@testing-library/user-event"]) expect(pkg.devDependencies[n]).toMatch(/^\d+\.\d+\.\d+$/);
    for (const v of [...Object.values(pkg.dependencies), ...Object.values(pkg.devDependencies)]) expect(v).not.toMatch(/[\^~]/);
  });
});
