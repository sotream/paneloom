import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DataTable, ScrollArea, type TableColumn } from "../src/index.js";
import { readStyle } from "./helpers.js";

const css = readStyle("scroll-area.css");
const sizes = (el: HTMLElement, s: { scrollHeight: number; clientHeight: number; scrollTop?: number }) => {
  for (const [k, v] of Object.entries({ scrollHeight: s.scrollHeight, clientHeight: s.clientHeight, scrollTop: s.scrollTop ?? 0 })) Object.defineProperty(el, k, { configurable: true, writable: true, value: v });
};
const proto = HTMLElement.prototype;
const patch = (s: { scrollHeight: number; clientHeight: number }) => {
  Object.defineProperty(proto, "scrollHeight", { configurable: true, get: () => s.scrollHeight });
  Object.defineProperty(proto, "clientHeight", { configurable: true, get: () => s.clientHeight });
};
afterEach(() => {
  delete (proto as unknown as Record<string, unknown>)["scrollHeight"];
  delete (proto as unknown as Record<string, unknown>)["clientHeight"];
});

describe("ScrollArea", () => {
  it("is a thin scrollbar in its own track and a fade that takes no click", () => {
    expect(css).toMatch(/\.pl-scroll__view \{[^}]*scrollbar-gutter: stable[^}]*scrollbar-width: thin[^}]*scrollbar-color: var\(--color-border-strong\) transparent/);
    expect(css).toMatch(/\.pl-scroll__fade \{[^}]*display: none[^}]*pointer-events: none/);
    expect(css).toMatch(/\.pl-scroll\[data-more="true"\] > \.pl-scroll__fade \{[^}]*display: block/);
  });

  it("the fade shows only while more follows, and goes at the end", () => {
    patch({ scrollHeight: 300, clientHeight: 100 });
    const { container } = render(<ScrollArea role="region" aria-label="Rows" tabIndex={0}>x</ScrollArea>);
    const region = screen.getByRole("region", { name: "Rows" });
    expect(region.getAttribute("tabindex")).toBe("0");
    expect(container.querySelector(".pl-scroll")?.getAttribute("data-more")).toBe("true");
    expect(container.querySelector(".pl-scroll__fade")?.getAttribute("aria-hidden")).toBe("true");
    sizes(region, { scrollHeight: 300, clientHeight: 100, scrollTop: 200 });
    act(() => void region.dispatchEvent(new Event("scroll")));
    expect(container.querySelector(".pl-scroll")?.getAttribute("data-more")).toBe("false");
  });

  it("no fade when the content fits", () => {
    patch({ scrollHeight: 100, clientHeight: 100 });
    const { container } = render(<ScrollArea>x</ScrollArea>);
    expect(container.querySelector(".pl-scroll")?.getAttribute("data-more")).toBe("false");
  });

  it("reports its state and renders a pre when asked", () => {
    patch({ scrollHeight: 300, clientHeight: 100 });
    const onState = vi.fn();
    const { container } = render(<ScrollArea as="pre" onState={onState}>x</ScrollArea>);
    expect(container.querySelector("pre.pl-scroll__view")).not.toBeNull();
    expect(onState).toHaveBeenCalledWith(expect.objectContaining({ more: true }));
  });
});

describe("DataTable note with a scroll", () => {
  const columns: TableColumn[] = [{ field: "a", label: "A", type: "text", priority: 1 }];
  const rows = Array.from({ length: 13 }, (_, i) => ({ a: `r${i}` }));
  const more = (k: number) => `${k} of 13 rows`;

  it("reads k of n rows while more follows and All n rows at the end", () => {
    patch({ scrollHeight: 460, clientHeight: 100 });
    // jsdom has no layout: the rows in view are counted from offsets, so give every row a 32 px box under a 32 px header
    const rect = proto.getBoundingClientRect;
    proto.getBoundingClientRect = function (this: HTMLElement) {
      const i = this.tagName === "TR" ? Array.from(this.parentElement?.children ?? []).indexOf(this) : -1;
      const top = i < 0 ? 0 : 32 + 32 * i;
      return { top, bottom: i < 0 ? 100 : top + 32, left: 0, right: 0, width: 0, height: 0, x: 0, y: top, toJSON: () => ({}) };
    };
    try {
      const { container } = render(<DataTable columns={columns} rows={rows} width={300} summary="All 13 rows" scrollLabel="Leads table" moreSummary={more} />);
      expect(container.querySelector(".pl-note")?.textContent).toBe("2 of 13 rows");
      const region = screen.getByRole("region", { name: "Leads table" });
      sizes(region, { scrollHeight: 460, clientHeight: 100, scrollTop: 360 });
      act(() => void region.dispatchEvent(new Event("scroll")));
      expect(container.querySelector(".pl-note")?.textContent).toBe("All 13 rows");
    } finally {
      proto.getBoundingClientRect = rect;
    }
  });

  it("a table that fits says All n rows and has no fade", () => {
    patch({ scrollHeight: 100, clientHeight: 100 });
    const { container } = render(<DataTable columns={columns} rows={rows} width={300} summary="All 13 rows" scrollLabel="Leads table" moreSummary={more} />);
    expect(container.querySelector(".pl-note")?.textContent).toBe("All 13 rows");
    expect(container.querySelector(".pl-scroll")?.getAttribute("data-more")).toBe("false");
  });
});
