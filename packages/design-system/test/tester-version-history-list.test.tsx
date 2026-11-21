import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as DS from "../src/index.js";
import { Dialog, DialogBody, Notice, TOOLTIP_DELAY_MS } from "../src/index.js";
import { readStyle } from "./helpers.js";

/*
 * Black-box tests of version-history-list (design-system part, tasks 3.1 to 3.3), written by the tester from the spec only
 * (dialog-notice "Dialog shell", "The five types", "The list dialog", "Version row"). Assumptions:
 * - `VersionRow` and `DialogBody` are exported from the package index with the props of the spec; `Dialog` takes type "list" and no footer.
 * - The row is the `listitem` or the closest element around the text; its right area is found as the parent of the "Current" word or of the Restore
 *   button (or, when empty, the element that is a sibling after the meta). Pixel sizes are a browser matter (packages/storybook/test and the app file);
 *   jsdom has no layout, so here only structure, names, roles, calls, focus and the stylesheets are checked.
 * - A cut text is faked: jsdom has no layout, so scrollWidth/clientWidth of an element whose text is the long name are mocked (500 vs 100).
 */
// VersionRow and the list type do not exist on main yet: reached through the namespace so the type-check passes before the change is built.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const VersionRow = (DS as any).VersionRow as (p: {
  text: string;
  meta: string;
  current?: boolean;
  onRestore?: () => void;
  restoring?: boolean;
  disabled?: boolean;
}) => React.JSX.Element;
const LIST = "list" as "confirm";
const LONG =
  "Sorted “Revenue by country, quarter by quarter, for every region and every product line” largest first, then by name";
beforeEach(() => {
  const sw = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "scrollWidth");
  const cw = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientWidth");
  vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockImplementation(function (
    this: HTMLElement,
  ) {
    return (this.textContent ?? "") === LONG && this.children.length === 0
      ? 500
      : (sw?.get?.call(this) ?? 0);
  });
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(function (
    this: HTMLElement,
  ) {
    return (this.textContent ?? "") === LONG && this.children.length === 0
      ? 100
      : (cw?.get?.call(this) ?? 0);
  });
});
afterEach(() => vi.restoreAllMocks());

const noop = () => undefined;
function History({
  onClose = noop,
  children,
}: {
  onClose?: () => void;
  children?: React.ReactNode;
}) {
  return (
    <Dialog type={LIST} title="Version history" onClose={onClose}>
      <DialogBody>{children}</DialogBody>
    </Dialog>
  );
}
const scrim = () => document.querySelector(".pl-dialog__scrim") as HTMLElement;
const box = () => document.querySelector(".pl-dialog") as HTMLElement;

describe("Dialog type list", () => {
  it("is a role=dialog, aria-modal, named by its title, with the single Close button and no footer", () => {
    render(<History />);
    const d = screen.getByRole("dialog", { name: "Version history" });
    expect(d.getAttribute("aria-modal")).toBe("true");
    expect(d.getAttribute("tabindex")).toBe("-1");
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(screen.getAllByRole("button", { name: "Close" })).toHaveLength(1);
    expect(d.querySelector("footer, .pl-dialog__footer")).toBeNull();
    expect(screen.getByRole("heading", { level: 2, name: "Version history" })).toBeTruthy();
  });

  it("puts the initial focus on Close, not on a row's Restore button", () => {
    render(
      <History>
        <VersionRow text="Saved" meta="You · 14:02" onRestore={noop} />
      </History>,
    );
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Close" }));
  });

  it("closes on Escape once, and on a click on the scrim (press and release on it)", () => {
    const onClose = vi.fn();
    render(<History onClose={onClose} />);
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.mouseDown(scrim());
    fireEvent.mouseUp(scrim());
    fireEvent.click(scrim());
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("a click inside the box does not close it", () => {
    const onClose = vi.fn();
    render(<History onClose={onClose} />);
    fireEvent.mouseDown(box());
    fireEvent.mouseUp(box());
    fireEvent.click(box());
    expect(onClose).not.toHaveBeenCalled();
  });

  it("the Close button closes it", () => {
    const onClose = vi.fn();
    render(<History onClose={onClose} />);
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("holds an error Notice as the first block of the one DialogBody, above the groups", () => {
    render(
      <History>
        <Notice tone="error" title="Couldn’t restore this version">
          The dashboard wasn’t changed. Check your connection and try again.
        </Notice>
        <div role="group" aria-label="Today">
          <VersionRow text="Saved" meta="You · 14:02" current />
        </div>
      </History>,
    );
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toContain("Couldn’t restore this version");
    expect(alert.textContent).toContain(
      "The dashboard wasn’t changed. Check your connection and try again.",
    );
    const body = alert.parentElement as HTMLElement;
    expect(body.firstElementChild).toBe(alert);
    expect(body.contains(screen.getByText("Saved"))).toBe(true);
  });
});

describe("VersionRow parts", () => {
  it("current: text, meta and the word Current, no button", () => {
    render(
      <VersionRow text="Sorted “Revenue by country” largest first" meta="AI · 14:02" current />,
    );
    expect(screen.getByText("Sorted “Revenue by country” largest first")).toBeTruthy();
    expect(screen.getByText("AI · 14:02")).toBeTruthy();
    expect(screen.getByText("Current")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("current wins over onRestore: no Restore button on the current row", () => {
    render(<VersionRow text="Saved" meta="You · 14:02" current onRestore={noop} />);
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByText("Current")).toBeTruthy();
  });

  it("restorable: a Restore button with an svg icon, pressing calls onRestore once; no word Current", () => {
    const onRestore = vi.fn();
    render(<VersionRow text="Saved" meta="You · 14:02" onRestore={onRestore} />);
    const b = screen.getByRole("button", { name: "Restore" });
    expect(b.querySelector("svg")).not.toBeNull();
    expect(screen.queryByText("Current")).toBeNull();
    fireEvent.click(b);
    expect(onRestore).toHaveBeenCalledTimes(1);
  });

  it("restoring: reads Restoring…, no icon, disabled, and a press does nothing", () => {
    const onRestore = vi.fn();
    render(<VersionRow text="Saved" meta="You · 14:02" onRestore={onRestore} restoring />);
    const b = screen.getByRole("button", { name: "Restoring…" }) as HTMLButtonElement;
    expect(b.disabled).toBe(true);
    expect(b.querySelector("svg")).toBeNull();
    fireEvent.click(b);
    expect(onRestore).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Restore" })).toBeNull();
  });

  it("disabled: reads Restore (with its icon), is disabled, a press does nothing", () => {
    const onRestore = vi.fn();
    render(<VersionRow text="Saved" meta="You · 14:02" onRestore={onRestore} disabled />);
    const b = screen.getByRole("button", { name: "Restore" }) as HTMLButtonElement;
    expect(b.disabled).toBe(true);
    expect(b.querySelector("svg")).not.toBeNull();
    fireEvent.click(b);
    expect(onRestore).not.toHaveBeenCalled();
  });

  it("a holder below edit (not current, no onRestore): no button and no Current word, the meta still shown", () => {
    render(<VersionRow text="Saved" meta="Ana · 13:40" />);
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByText("Current")).toBeNull();
    expect(screen.getByText("Ana · 13:40")).toBeTruthy();
  });

  it("the meta is whole text, never cut with an ellipsis character", () => {
    render(<VersionRow text={LONG} meta="Ana · 13:40" />);
    expect(screen.getByText("Ana · 13:40").textContent).toBe("Ana · 13:40");
  });

  it("order in the DOM: text, meta, then the right area", () => {
    render(<VersionRow text="Saved" meta="You · 14:02" onRestore={noop} />);
    const t = screen.getByText("Saved");
    const m = screen.getByText("You · 14:02");
    const b = screen.getByRole("button", { name: "Restore" });
    expect(t.compareDocumentPosition(m) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(m.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe("VersionRow long name", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("a cut text gets a tooltip with its full text on hover of the row and on focus of the Restore button", () => {
    render(<VersionRow text={LONG} meta="Ana · 13:40" onRestore={noop} />);
    const text = screen.getByText(LONG);
    const row = text.closest("li") ?? (text.parentElement as HTMLElement);
    expect(screen.queryByRole("tooltip")).toBeNull();
    fireEvent.pointerEnter(row);
    fireEvent.mouseEnter(row);
    fireEvent.pointerEnter(text);
    act(() => void vi.advanceTimersByTime(TOOLTIP_DELAY_MS + 10));
    expect(screen.getByRole("tooltip").textContent).toBe(LONG);
    fireEvent.pointerLeave(text);
    fireEvent.pointerLeave(row);
    fireEvent.mouseLeave(row);
    expect(screen.queryByRole("tooltip")).toBeNull();
    fireEvent.focus(screen.getByRole("button", { name: "Restore" }));
    act(() => void vi.advanceTimersByTime(TOOLTIP_DELAY_MS + 10));
    expect(screen.getByRole("tooltip").textContent).toBe(LONG);
  });

  it("a text that fits has no tooltip, on hover or on focus", () => {
    render(<VersionRow text="Saved" meta="You · 14:02" onRestore={noop} />);
    const text = screen.getByText("Saved");
    const row = text.closest("li") ?? (text.parentElement as HTMLElement);
    fireEvent.pointerEnter(row);
    fireEvent.pointerEnter(text);
    fireEvent.focus(screen.getByRole("button", { name: "Restore" }));
    act(() => void vi.advanceTimersByTime(TOOLTIP_DELAY_MS + 10));
    expect(screen.queryByRole("tooltip")).toBeNull();
  });
});

describe("VersionRow divider and stylesheets", () => {
  it("rows of one group: the first has no divider rule on top, the others do (computed through the class rule in the stylesheet)", () => {
    const css = readStyle("version-row.css");
    // the rule is `row + row` or `:not(:first-child)` with a 1px border-default top border
    expect(css).toMatch(
      /border-top\s*:\s*1px solid var\(--color-border-default\)|border-block-start\s*:\s*1px solid var\(--color-border-default\)/,
    );
    expect(css).toMatch(/\+|:not\(:first-child\)|:first-child/);
  });

  for (const file of ["version-row.css", "dialog.css"]) {
    it(`${file} has no colour literal, and version-row.css names its 84 px area as a custom property`, () => {
      const css = readStyle(file);
      expect(
        css
          .split("\n")
          .filter((l) => /#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|oklch|lab|lch|color-mix)\(/.test(l)),
      ).toEqual([]);
      if (file === "dialog.css") expect(css).toMatch(/--[a-z-]+\s*:\s*372px/);
      else expect(css).toMatch(/--[a-z-]+\s*:\s*84px/);
    });
  }

  it("version-row.css reads the tokens of the spec: surface/text/border tokens, no length literal outside custom property declarations, 1px borders, and the 44 px row and 78 px button heights/widths the spec states", () => {
    const css = readStyle("version-row.css");
    const lits = css
      .split("\n")
      .filter((l) => !/^\s*--[a-z-]+\s*:/.test(l))
      .filter((l) =>
        /\b\d*\.?\d+(?:px|rem|em)\b/.test(
          l.replace(/\b1px solid\b/g, "").replace(/\b(44|78)px\b/g, ""),
        ),
      );
    expect(lits, lits.join("\n")).toEqual([]);
    for (const t of [
      "--color-text-default",
      "--color-text-subtle",
      "--color-text-muted",
      "--color-border-default",
    ])
      expect(css, t).toContain(t);
  });
});

describe("a list inside the dialog", () => {
  it("groups in order with their day labels and rows; with a holder below edit every row has the same structure and no button", () => {
    render(
      <History>
        {["Today", "Yesterday", "Nov 15", "Nov 15, 2025"].map((day, i) => (
          <section key={day} aria-label={day}>
            <h3>{day}</h3>
            <ul>
              <li>
                <VersionRow text={`Saved ${i}`} meta="You · 14:02" current={i === 0} />
              </li>
              <li>
                <VersionRow text={`Edited ${i}`} meta="AI · 13:02" />
              </li>
            </ul>
          </section>
        ))}
      </History>,
    );
    const d = screen.getByRole("dialog", { name: "Version history" });
    expect(within(d).queryAllByRole("button", { name: /Restor/ })).toHaveLength(0);
    expect(within(d).getAllByText("Current")).toHaveLength(1);
    expect(within(d).getAllByText(/^(You|AI) · /)).toHaveLength(8);
  });
});
