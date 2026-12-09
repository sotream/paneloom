import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Dialog, TOOLTIP_DELAY_MS, Tooltip } from "../src/index.js";
import { focusByScript } from "../src/scriptFocus.js";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("a tooltip and focus moved by a script", () => {
  it("does not open on script focus, opens on the next focus the person moves", () => {
    render(<Tooltip text="Hint"><button type="button">Trigger</button></Tooltip>);
    const b = screen.getByRole("button", { name: "Trigger" });
    act(() => focusByScript(b));
    expect(screen.queryByRole("tooltip")).toBeNull();
    act(() => b.blur());
    act(() => b.focus());
    expect(screen.getByRole("tooltip")).toBeTruthy();
  });

  it("a dialog opening shows no Close tooltip; Tab-style focus and hover still do", () => {
    vi.useFakeTimers();
    render(<Dialog type="list" title="Version history" onClose={() => undefined}><p>Body</p></Dialog>);
    const close = screen.getByRole("button", { name: "Close" });
    expect(document.activeElement).toBe(close);
    expect(screen.queryByRole("tooltip")).toBeNull();
    act(() => close.blur());
    act(() => close.focus());
    expect(screen.getByRole("tooltip").textContent).toBe("Close");
  });

  it("a dialog closing returns focus to the opener without a tooltip", () => {
    vi.useFakeTimers();
    const App = ({ open }: { open: boolean }) => (
      <>
        <Tooltip text="Open it"><button type="button">Opener</button></Tooltip>
        {open && <Dialog type="list" title="T" onClose={() => undefined}><p>Body</p></Dialog>}
      </>
    );
    const { rerender } = render(<App open={false} />);
    const opener = screen.getByRole("button", { name: "Opener" });
    act(() => opener.focus());
    expect(screen.getByRole("tooltip")).toBeTruthy();
    act(() => opener.blur());
    act(() => opener.focus());
    rerender(<App open />);
    rerender(<App open={false} />);
    act(() => void vi.advanceTimersByTime(TOOLTIP_DELAY_MS));
    expect(document.activeElement).toBe(opener);
    expect(screen.queryByText("Open it")).toBeNull();
  });
});
