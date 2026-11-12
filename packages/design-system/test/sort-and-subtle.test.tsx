import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BarChart, BarRow, DataTable, SortAscIcon, SortDescIcon, TableCell, type TableColumn } from "../src/index.js";
import { readStyle } from "./helpers.js";

describe("the sort icons", () => {
  it("are decorative 16 px svgs and differ in shape", () => {
    const { container } = render(
      <>
        <SortDescIcon />
        <SortAscIcon size={20} />
      </>,
    );
    const [desc, asc] = [...container.querySelectorAll("svg")] as SVGElement[];
    for (const s of [desc!, asc!]) expect(s.getAttribute("aria-hidden")).toBe("true");
    expect(desc!.getAttribute("width")).toBe("16");
    expect(asc!.getAttribute("width")).toBe("20");
    expect(desc!.innerHTML).not.toBe(asc!.innerHTML);
    expect(desc!.getAttribute("class")).toContain("lucide-arrow-down-wide-narrow");
    expect(asc!.getAttribute("class")).toContain("lucide-arrow-up-narrow-wide");
  });
});

describe("a bar of an empty category", () => {
  it("BarRow with empty has the class, and its accessible name is the text and the value", () => {
    render(<ul><BarRow category="(No owner)" value="11" ratio={0.5} empty /></ul>);
    const row = screen.getByLabelText("(No owner), 11");
    expect(row.className).toContain("pl-bar-row--empty");
  });
  it("a row without empty has no such class; BarChart passes the flag through", () => {
    const { container } = render(<BarChart rows={[{ category: "won", value: "3", amount: 3 }, { category: "(No owner)", value: "2", amount: 2, empty: true }]} />);
    const rows = [...container.querySelectorAll("li")];
    expect(rows.map((r) => r.className.includes("pl-bar-row--empty"))).toEqual([false, true]);
  });
  it("the stylesheet colours only the label with text-subtle, and the bar keeps series-1", () => {
    const css = readStyle("bar-chart.css");
    expect(css).toMatch(/\.pl-bar-row--empty \.pl-bar-row__label \{[^}]*color: var\(--color-text-subtle\)/);
    expect(css).not.toMatch(/\.pl-bar-row--empty[^{]*\.pl-bar-row__bar/);
    expect(css).toMatch(/\.pl-bar-row__bar \{[^}]*var\(--data-series-1\)/);
  });
});

describe("a muted table cell", () => {
  it("TableCell muted adds the class, and DataTable passes it from { text, muted }", () => {
    const columns: TableColumn[] = [{ field: "owner", label: "Owner", type: "text", priority: 1 }];
    const { container } = render(<DataTable columns={columns} rows={[{ owner: { text: "(No owner)", muted: true } }, { owner: "Ann" }]} summary="2 of 2 rows" width={600} />);
    const cells = [...container.querySelectorAll("td")];
    expect(cells.map((c) => c.className.includes("pl-td--subtle"))).toEqual([true, false]);
    expect(cells[0]!.textContent).toBe("(No owner)");
  });
  it("a plain TableCell is not muted, and the stylesheet uses text-subtle", () => {
    const { container } = render(<table><tbody><tr><TableCell type="text" muted>(No value)</TableCell><TableCell type="text">x</TableCell></tr></tbody></table>);
    expect([...container.querySelectorAll("td")].map((c) => c.className.includes("pl-td--subtle"))).toEqual([true, false]);
    expect(readStyle("data-table.css")).toMatch(/\.pl-td--subtle \.pl-td__text \{[^}]*color: var\(--color-text-subtle\)/);
  });
});

describe("the ring after programmatic focus", () => {
  const ring = "box-shadow: var(--pl-ring)";
  it("buttons, icon buttons and segments show the ring on an element with data-focus-ring", () => {
    expect(readStyle("controls.css")).toMatch(/\.pl-button\[data-focus-ring\]:focus, \.pl-icon-button\[data-focus-ring\]:focus \{[^}]*box-shadow: var\(--pl-ring\)/);
    expect(readStyle("segmented.css")).toMatch(new RegExp(`\\.pl-segmented__option\\[data-focus-ring\\]:focus \\{[^}]*${ring.replace(/[()]/g, "\\$&")}`));
  });
});
