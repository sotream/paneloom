import { useState } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RunDetail, RunDetails, RunGroup, RunHistoryPanel, RunRow, RunTag } from "../src/index.js";
import { readStyle } from "./helpers.js";

afterEach(cleanup);

function Row({ failed = false }: { failed?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <RunRow
      time="09:12" status={{ state: "triggered" }} change="OK → Triggered" value="4.2% · above 3%" note="Sent to 1 address. Ops channel failed"
      channels={[{ kind: "mail" }, { kind: "webhook", failed }]} open={open} onToggle={() => setOpen(!open)} toggleLabel="Details"
      details={<RunDetails><RunDetail label="Tries">1</RunDetail></RunDetails>}
    />
  );
}

describe("RunRow", () => {
  it("the chevron toggles the details and aria-expanded, by keyboard", async () => {
    const user = userEvent.setup();
    render(<Row />);
    const b = screen.getByRole("button", { name: "Details" });
    expect(b.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByText("Tries")).toBeNull();
    b.focus();
    await user.keyboard("{Enter}");
    expect(b.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText("Tries")).toBeTruthy();
    await user.keyboard(" ");
    expect(b.getAttribute("aria-expanded")).toBe("false");
  });

  it("a failed channel is in status-error, aria-hidden, and the failure stays in the note's words", () => {
    const { container } = render(<Row failed />);
    const icons = container.querySelector(".pl-run__channels")!;
    expect(icons.getAttribute("aria-hidden")).toBe("true");
    expect(icons.querySelectorAll("[data-failed]")).toHaveLength(1);
    expect(screen.getByText("Sent to 1 address. Ops channel failed")).toBeTruthy();
    expect(readStyle("run-history.css")).toMatch(/\.pl-run__channel\[data-failed\]\s*\{\s*color:\s*var\(--color-status-error\)/);
  });

  it("a tag has the shape of JobState and no mark", () => {
    const { container } = render(<RunTag>Run now</RunTag>);
    expect(container.querySelector(".pl-job-state")!.textContent).toBe("Run now");
    expect(container.querySelector("svg, .pl-job-state__dot")).toBeNull();
  });
});

describe("RunGroup", () => {
  it("is a disclosure button that shows its rows", async () => {
    const user = userEvent.setup();
    function G() {
      const [open, setOpen] = useState(false);
      return <RunGroup time="06:00" line="12 checks until 08:45 · OK, nothing sent" open={open} onToggle={() => setOpen(!open)}><p>twelve rows</p></RunGroup>;
    }
    render(<G />);
    const b = screen.getByRole("button", { name: /12 checks until 08:45/ });
    expect(b.getAttribute("aria-expanded")).toBe("false");
    await user.click(b);
    expect(b.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText("twelve rows")).toBeTruthy();
  });
});

describe("RunHistoryPanel", () => {
  it("is a non-modal dialog named by the title, takes focus, and closes with × and Escape", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<RunHistoryPanel title="Refund rate high" subtitle="Run history · Shop sales · Refund rate" summary="s" onClose={onClose}>list</RunHistoryPanel>);
    const d = screen.getByRole("dialog", { name: "Refund rate high" });
    expect(d.getAttribute("aria-modal")).toBe("false");
    expect(document.activeElement).toBe(d);
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("is 440 px wide at the right under the top bar with the popover shadow, and full width below 480 px", () => {
    const css = readStyle("run-history.css");
    expect(css).toContain("--pl-run-panel: 440px");
    expect(css).toMatch(/\.pl-run-panel\s*\{[^}]*top: var\(--pl-topbar\)[^}]*right: 0[^}]*bottom: 0/);
    expect(css).toMatch(/\.pl-run-panel\s*\{[^}]*box-shadow: var\(--effect-shadow-popover\)/);
    expect(css).toMatch(/@media \(max-width: 479px\)\s*\{\s*\.pl-run-panel\s*\{\s*width: 100%/);
  });
});
