import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Dialog, DialogBody, TOOLTIP_DELAY_MS, VersionGroup, VersionRow } from "../src/index.js";
import { readStyle } from "./helpers.js";

afterEach(cleanup);
const exportDir = resolve(import.meta.dirname, "../../catalog/tokens/export");
const hex = (theme: "light" | "dark", name: string) => (JSON.parse(readFileSync(resolve(exportDir, `color.${theme}.json`), "utf8")) as { color: Record<string, { $value: string }> }).color[name]?.$value ?? "";
const channel = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const lum = (h: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => channel(Number.parseInt(h.slice(i, i + 2), 16) / 255)) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: string, b: string) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};

describe("Dialog type list", () => {
  const open = (onClose = () => undefined) =>
    render(
      <Dialog type="list" title="Version history" onClose={onClose}>
        <DialogBody>
          <p>x</p>
        </DialogBody>
      </Dialog>,
    );
  it("is a modal dialog named by its title, wide, with no footer, and focus on Close", () => {
    open();
    const d = screen.getByRole("dialog", { name: "Version history" });
    expect(d.getAttribute("aria-modal")).toBe("true");
    expect(d.getAttribute("tabindex")).toBe("-1");
    expect(d.getAttribute("data-type")).toBe("list");
    expect(d.classList.contains("pl-dialog--wide")).toBe(true);
    expect(d.querySelector(".pl-dialog__footer")).toBeNull();
    expect(screen.getAllByRole("button", { name: "Close" })).toHaveLength(1);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Close" }));
  });
  it("Escape and a click on the scrim close it", () => {
    const onClose = vi.fn();
    open(onClose);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
    const scrim = document.querySelector(".pl-dialog__scrim") as HTMLElement;
    fireEvent.mouseDown(scrim);
    fireEvent.click(scrim);
    expect(onClose).toHaveBeenCalledTimes(2);
  });
  it("its body is at most 372 px (a named property), with no literal in the stylesheet", () => {
    const css = readStyle("dialog.css");
    expect(css).toMatch(/--pl-dialog-list-body:\s*372px;/);
    expect(css).toMatch(/\[data-type="list"\] \.pl-dialog__body\s*\{\s*max-height:\s*var\(--pl-dialog-list-body\);/);
  });
});

describe("VersionRow", () => {
  it("shows the text, the meta and Current, no button", () => {
    render(<VersionRow text="Sorted “Revenue by country” largest first" meta="AI · 14:02" current />);
    expect(screen.getByText("Sorted “Revenue by country” largest first")).toBeTruthy();
    expect(screen.getByText("AI · 14:02")).toBeTruthy();
    expect(screen.getByText("Current").closest(".pl-version-row__end")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });
  it("a restorable row has a ghost s Restore button with the icon; a press calls onRestore once", () => {
    const onRestore = vi.fn();
    render(<VersionRow text="Saved" meta="13:58" onRestore={onRestore} />);
    const b = screen.getByRole("button", { name: "Restore" });
    expect(b.classList.contains("pl-button--ghost") && b.classList.contains("pl-button--s")).toBe(true);
    expect(b.querySelector("svg")).toBeTruthy();
    fireEvent.click(b);
    expect(onRestore).toHaveBeenCalledTimes(1);
  });
  it("restoring: Restoring…, no icon, disabled; disabled: Restore, disabled", () => {
    const { rerender } = render(<VersionRow text="Saved" meta="13:58" onRestore={() => undefined} restoring />);
    const b = screen.getByRole("button", { name: "Restoring…" }) as HTMLButtonElement;
    expect(b.disabled).toBe(true);
    expect(b.querySelector("svg")).toBeNull();
    rerender(<VersionRow text="Saved" meta="13:58" onRestore={() => undefined} disabled />);
    expect((screen.getByRole("button", { name: "Restore" }) as HTMLButtonElement).disabled).toBe(true);
  });
  it("a row with nothing to restore keeps the empty right area", () => {
    const { container } = render(<VersionRow text="Saved" meta="13:58" />);
    expect(container.querySelector(".pl-version-row__end")?.childElementCount).toBe(0);
  });
  it("a cut text gets a tooltip with the full text on hover; a whole text gets none", () => {
    vi.useFakeTimers();
    const widths = vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(300);
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(100);
    const { container, unmount } = render(<VersionRow text="A very long request" meta="13:58" onRestore={() => undefined} />);
    fireEvent.pointerEnter(container.querySelector(".pl-tooltip-anchor") as HTMLElement);
    act(() => void vi.advanceTimersByTime(TOOLTIP_DELAY_MS));
    expect(screen.getByRole("tooltip").textContent).toBe("A very long request");
    unmount();
    widths.mockReturnValue(100);
    const whole = render(<VersionRow text="Saved" meta="13:58" />);
    expect(whole.container.querySelector(".pl-tooltip-anchor")).toBeNull();
    vi.useRealTimers();
  });
  it("the line, the 44 px height and the 84 px area are in the stylesheet, from tokens and named properties", () => {
    const css = readStyle("version-row.css");
    expect(css).toMatch(/--pl-version-row-end:\s*84px;/);
    expect(css).toMatch(/min-height:\s*calc\(2 \* var\(--space-3\)/);
    expect(css).toMatch(/-webkit-line-clamp:\s*2/);
    expect(css).toMatch(/:not\(:first-child\)[^{]*\{\s*border-top:\s*1px solid var\(--color-border-default\);/);
  });
  it("the button inside a row has 7/8 of space-2 of inline padding, scoped to the row, from tokens", () => {
    expect(readStyle("version-row.css")).toMatch(/\.pl-version-row \.pl-button--s\s*\{\s*padding:\s*0 calc\(var\(--space-2\) \* 7 \/ 8\);\s*\}/);
  });
  it("a group has a day label and its rows", () => {
    render(
      <VersionGroup day="Today">
        <VersionRow text="a" meta="1" current />
        <VersionRow text="b" meta="2" onRestore={() => undefined} />
      </VersionGroup>,
    );
    expect(screen.getByRole("heading", { name: "Today", level: 3 })).toBeTruthy();
    expect(document.querySelectorAll(".pl-version-row")).toHaveLength(2);
  });
});

describe("contrast of the row's pairs on surface-sunken", () => {
  for (const theme of ["light", "dark"] as const) {
    for (const t of ["text-subtle", "text-muted"]) {
      it(`${t} is at least 4.5:1 in the ${theme} theme`, () => {
        expect(ratio(hex(theme, t), hex(theme, "surface-sunken"))).toBeGreaterThanOrEqual(4.5);
      });
    }
  }
});

describe("a scrolling DialogBody with nothing focusable inside", () => {
  it("takes a tab stop (a list whose buttons are all disabled can still be scrolled by keyboard)", () => {
    const isBody = (el: HTMLElement) => el.classList.contains("pl-dialog__body");
    const own = vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockImplementation(function (this: HTMLElement) { return isBody(this) ? 500 : 0; });
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockImplementation(function (this: HTMLElement) { return isBody(this) ? 100 : 0; });
    vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} unobserve() {} });
    const { rerender } = render(<DialogBody><VersionRow text="a" meta="1" onRestore={() => undefined} /></DialogBody>);
    expect(document.querySelector(".pl-dialog__body")?.hasAttribute("tabindex")).toBe(false);
    rerender(<DialogBody><VersionRow text="a" meta="1" onRestore={() => undefined} disabled /></DialogBody>);
    // the observers re-read on a mutation; jsdom has MutationObserver
    return new Promise<void>((done) => setTimeout(() => { expect(document.querySelector(".pl-dialog__body")?.getAttribute("tabindex")).toBe("0"); own.mockRestore(); vi.unstubAllGlobals(); done(); }, 10));
  });
});

describe("VersionRow restored", () => {
  it("shows Restored in the right area in place of the button", () => {
    render(<VersionGroup day="Today"><VersionRow text="Saved" meta="You · 14:02" restored onRestore={() => undefined} /></VersionGroup>);
    expect(screen.getByText("Restored").className).toContain("pl-version-row__current");
    expect(screen.queryByRole("button", { name: "Restore" })).toBeNull();
  });
});
