import { act, render, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { CopyButton, Dialog, InspectorPanel, Tabs } from "../src/index.js";

const items = [{ id: "a", label: "Query" }, { id: "b", label: "Edit" }, { id: "c", label: "Other" }];
function Harness() {
  const [v, setV] = useState("a");
  return <Tabs label="Inspector" items={items} value={v} onChange={setV}>{`panel ${v}`}</Tabs>;
}

describe("Tabs", () => {
  it("has tablist, tabs with roving tabindex and a panel labelled by its tab", () => {
    render(<Harness />);
    expect(screen.getByRole("tablist", { name: "Inspector" })).toBeTruthy();
    const tabs = screen.getAllByRole("tab");
    expect(tabs.map((t) => t.getAttribute("tabindex"))).toEqual(["0", "-1", "-1"]);
    expect(tabs[0]?.getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("tabpanel", { name: "Query" }).textContent).toBe("panel a");
  });

  it("two Tabs on one page have distinct tab and panel ids", () => {
    render(<><Harness /><Harness /></>);
    const ids = [...document.querySelectorAll("[role=tab], [role=tabpanel]")].map((e) => e.id);
    expect(ids).toHaveLength(8);
    expect(new Set(ids).size).toBe(8);
  });

  it("an unknown value falls back to the first tab", () => {
    render(<Tabs label="X" items={[{ id: "a", label: "A" }, { id: "b", label: "B" }]} value="zzz" onChange={() => {}}>p</Tabs>);
    expect(screen.getAllByRole("tab").map((t) => t.getAttribute("tabindex"))).toEqual(["0", "-1"]);
    expect(screen.getByRole("tabpanel", { name: "A" })).toBeTruthy();
  });

  it("arrows move and activate, wrapping at both ends", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    screen.getByRole("tab", { name: "Query" }).focus();
    await user.keyboard("{ArrowLeft}");
    expect(screen.getByRole("tab", { name: "Other" }).getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(screen.getByRole("tab", { name: "Other" }));
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("tab", { name: "Query" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("tabpanel", { name: "Query" })).toBeTruthy();
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("tabpanel", { name: "Edit" })).toBeTruthy();
  });

  it("Home and End go to the first and last tab", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    screen.getByRole("tab", { name: "Query" }).focus();
    await user.keyboard("{End}");
    expect(screen.getByRole("tabpanel", { name: "Other" })).toBeTruthy();
    await user.keyboard("{Home}");
    expect(screen.getByRole("tabpanel", { name: "Query" })).toBeTruthy();
  });

  it("a click selects a tab", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("tab", { name: "Edit" }));
    expect(screen.getByRole("tabpanel", { name: "Edit" })).toBeTruthy();
  });
});

describe("InspectorPanel", () => {
  it("shows title, meta and a close button; Esc anywhere inside calls onClose", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<InspectorPanel title="Leads" meta="KPI card · All time" mode="push" onClose={onClose}><button>Inner</button></InspectorPanel>);
    expect(screen.getByText("KPI card · All time")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Close Leads" }));
    expect(onClose).toHaveBeenCalledTimes(1);
    screen.getByRole("button", { name: "Inner" }).focus();
    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("Esc closes while focus is outside the panel (on the opener), but not when another dialog has focus", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(
      <>
        <button>Opener</button>
        <div role="dialog" aria-label="Other"><button>In other</button></div>
        <InspectorPanel title="Leads" mode="overlay" onClose={onClose}>x</InspectorPanel>
      </>,
    );
    screen.getByRole("button", { name: "Opener" }).focus();
    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(1);
    screen.getByRole("button", { name: "In other" }).focus();
    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("uses closeLabel when given", () => {
    render(<InspectorPanel title="Leads" mode="push" onClose={() => {}} closeLabel="Hide">x</InspectorPanel>);
    expect(screen.getByRole("button", { name: "Hide" })).toBeTruthy();
  });

  it("sheet is a modal dialog with focus inside, trapped on Tab", async () => {
    const user = userEvent.setup();
    render(<><button>Outside</button><InspectorPanel title="Leads" mode="sheet" onClose={() => {}}><button>Inner</button></InspectorPanel></>);
    const d = screen.getByRole("dialog", { name: "Leads" });
    expect(d.getAttribute("aria-modal")).toBe("true");
    expect(d.contains(document.activeElement)).toBe(true);
    for (let i = 0; i < 5; i++) {
      await user.tab();
      expect(d.contains(document.activeElement)).toBe(true);
    }
    await user.tab({ shift: true });
    expect(d.contains(document.activeElement)).toBe(true);
  });

  it("sheet pulls focus back when it lands outside", async () => {
    render(<><button>Outside</button><InspectorPanel title="Leads" mode="sheet" onClose={() => {}}><button>Inner</button></InspectorPanel></>);
    const d = screen.getByRole("dialog", { name: "Leads" });
    act(() => screen.getByRole("button", { name: "Outside" }).focus());
    expect(d.contains(document.activeElement)).toBe(true);
  });

  it("sheet leaves focus in a Dialog open over it", () => {
    render(<><InspectorPanel title="Leads" mode="sheet" onClose={() => {}}><button>Inner</button></InspectorPanel><Dialog type="confirm" title="Remove?" onClose={() => {}}><button>Keep</button></Dialog></>);
    act(() => screen.getByRole("button", { name: "Keep" }).focus());
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Keep" }));
  });

  it.each(["push", "overlay"] as const)("%s is a complementary landmark, not modal, no trap", async (mode) => {
    const user = userEvent.setup();
    render(<><button>Outside</button><InspectorPanel title="Leads" mode={mode} onClose={() => {}}><button>Inner</button></InspectorPanel></>);
    const a = screen.getByRole("complementary", { name: "Leads" });
    expect(a.getAttribute("aria-modal")).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
    act(() => screen.getByRole("button", { name: "Outside" }).focus());
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Outside" }));
    await user.tab();
    await user.tab();
    expect(a.contains(document.activeElement)).toBe(true);
  });
});

const FAIL = "Couldn’t copy";
const setClipboard = (c: unknown) => Object.defineProperty(navigator, "clipboard", { value: c, configurable: true });

describe("CopyButton", () => {
  afterEach(() => {
    vi.useRealTimers();
    setClipboard(undefined);
  });

  it("copies, shows Copied in a status, and clears it after 2 s", async () => {
    vi.useFakeTimers();
    const writeText = vi.fn().mockResolvedValue(undefined);
    setClipboard({ writeText });
    render(<CopyButton label="Copy SQL" getText={async () => "select 1"} />);
    await act(async () => { screen.getByRole("button", { name: /Copy SQL/ }).click(); });
    expect(writeText).toHaveBeenCalledWith("select 1");
    expect(screen.getByRole("status").textContent).toContain("Copied");
    await act(async () => { vi.advanceTimersByTime(1999); });
    expect(screen.queryByText("Copied")).not.toBeNull();
    await act(async () => { vi.advanceTimersByTime(2); });
    expect(screen.queryByText("Copied")).toBeNull();
  });

  it("is secondary by default and ghost with variant ghost, the copy icon in both", () => {
    const { rerender } = render(<CopyButton label="Copy SQL" getText={() => "x"} />);
    expect(screen.getByRole("button", { name: /Copy SQL/ }).className).toContain("pl-button--secondary");
    rerender(<CopyButton label="Copy SQL" size="sm" variant="ghost" getText={() => "x"} />);
    const b = screen.getByRole("button", { name: /Copy SQL/ });
    expect(b.className).toContain("pl-button--ghost");
    expect(b.className).not.toContain("pl-button--secondary");
    expect(b.className).toContain("pl-button--s");
    expect(b.querySelector("svg.lucide-copy")).not.toBeNull();
  });

  it("a rejected clipboard write shows the fixed sentence, never Copied", async () => {
    setClipboard({ writeText: vi.fn().mockRejectedValue(new Error("denied")) });
    render(<CopyButton label="Copy for AI" getText={() => "x"} />);
    await act(async () => { screen.getByRole("button", { name: /Copy for AI/ }).click(); });
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe(FAIL));
    expect(screen.queryByText("Copied")).toBeNull();
  });

  it("a missing clipboard shows the same sentence", async () => {
    setClipboard(undefined);
    render(<CopyButton label="Copy for AI" getText={() => "x"} />);
    await act(async () => { screen.getByRole("button", { name: /Copy for AI/ }).click(); });
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe(FAIL));
  });

  it.each([["rejecting", (): Promise<string> => Promise.reject(new Error("no"))], ["throwing", (): string => { throw new Error("no"); }]])("a %s getText shows the sentence", async (_n, getText) => {
    const writeText = vi.fn();
    setClipboard({ writeText });
    render(<CopyButton label="Copy" getText={getText} />);
    await act(async () => { screen.getByRole("button", { name: /Copy/ }).click(); });
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe(FAIL));
    expect(writeText).not.toHaveBeenCalled();
  });

  it("an older click that settles later does not overwrite the newer result", async () => {
    vi.useFakeTimers();
    let release!: (t: string) => void;
    const slow = new Promise<string>((r) => { release = r; });
    let n = 0;
    setClipboard({ writeText: vi.fn().mockResolvedValue(undefined) });
    render(<CopyButton label="Copy" getText={() => (n++ === 0 ? slow : "fast")} />);
    const b = () => screen.getByRole("button", { name: /Copy/ });
    await act(async () => { b().click(); });
    await act(async () => { b().click(); });
    expect(screen.getByRole("status").textContent).toContain("Copied");
    await act(async () => { release("old"); });
    expect(screen.getByRole("status").textContent).toContain("Copied");
    await act(async () => { vi.advanceTimersByTime(2001); });
    expect(screen.queryByText("Copied")).toBeNull();
  });

  it("nothing runs when it unmounts while the text is pending", async () => {
    vi.useFakeTimers();
    let release!: (t: string) => void;
    const writeText = vi.fn().mockResolvedValue(undefined);
    setClipboard({ writeText });
    const { unmount } = render(<CopyButton label="Copy" getText={() => new Promise<string>((r) => { release = r; })} />);
    await act(async () => { screen.getByRole("button", { name: /Copy/ }).click(); });
    unmount();
    await act(async () => { release("x"); });
    expect(vi.getTimerCount()).toBe(0);
  });

  it("a getText that fails shows loadFailed when given, the clipboard sentence otherwise", async () => {
    setClipboard({ writeText: vi.fn() });
    const { unmount } = render(<CopyButton label="Copy" getText={async () => { throw new Error("x"); }} loadFailed="Could not get the text." />);
    await act(async () => { screen.getByRole("button", { name: /Copy/ }).click(); });
    expect(screen.getByRole("status").textContent).toBe("Could not get the text.");
    unmount();
    render(<CopyButton label="Copy" getText={async () => { throw new Error("x"); }} />);
    await act(async () => { screen.getByRole("button", { name: /Copy/ }).click(); });
    expect(screen.getByRole("status").textContent).toBe(FAIL);
  });
});
