import { render } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { MiddleText, pageColumnWidths } from "../src/index.js";

const css = (f: string) => readFileSync(resolve(import.meta.dirname, "../src", f), "utf8");

describe("chat-waiting-and-page-polish", () => {
  it("a two-line label keeps each space-free word together", () => {
    const { container } = render(<MiddleText text="Importer sales net 27-12-2026" />);
    expect([...container.querySelectorAll(".pl-cut__word")].map((w) => w.textContent)).toEqual(["Importer", "sales", "net", "27-12-2026"]);
    expect(container.textContent).toBe("Importer sales net 27-12-2026");
    expect(container.querySelectorAll("wbr")).toHaveLength(2);
    expect(css("styles/combobox.css")).toMatch(/\.pl-cut__word \{ display: inline-block; max-width: 100%/);
  });

  it("color-scheme follows the theme and every scrollbar is thin", () => {
    expect(css("styles.css")).toContain("./styles/native.css");
    const native = css("styles/native.css");
    expect(native).toContain(':root[data-theme="dark"] { color-scheme: dark; }');
    expect(native).toContain(':root[data-theme="light"] { color-scheme: light; }');
    expect(native).toContain("* { scrollbar-width: thin; scrollbar-color: var(--color-border-strong) transparent; }");
  });

  it("a column with cap false has no 280 px cap", () => {
    expect(pageColumnWidths([{ header: "S", lines: ["x".repeat(100)], cap: false }])).toEqual([716]);
  });
});
