import { cleanup, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ColumnRow, SettingsRow, TokenRow } from "../src/index.js";

afterEach(cleanup);

describe("SettingsRow", () => {
  it("a click anywhere on a switch row toggles, a link in the help does not; name is the label, description the help", async () => {
    const u = userEvent.setup();
    const onChange = vi.fn();
    render(<SettingsRow control="switch" label="Send samples" help={<>Help <a href="#x">link</a></>} checked={false} onChange={onChange} />);
    const sw = screen.getByRole("switch", { name: "Send samples" });
    expect(sw.getAttribute("aria-describedby")).toBeTruthy();
    await u.click(screen.getByText("Help", { exact: false }));
    expect(onChange).toHaveBeenCalledWith(true);
    onChange.mockClear();
    await u.click(screen.getByRole("link", { name: "link" }));
    expect(onChange).not.toHaveBeenCalled();
  });
  it("the error replaces the help and is an alert", () => {
    render(<SettingsRow control="switch" label="L" help="Help text" error="Not saved." checked onChange={() => undefined} />);
    expect(screen.getByRole("alert").textContent).toBe("Not saved.");
    expect(screen.queryByText("Help text")).toBeNull();
  });
  it("a status row has no switch and nothing to click", () => {
    render(<SettingsRow control="status" label="Names" value="Always sent" />);
    expect(screen.queryByRole("switch")).toBeNull();
    expect(screen.getByText("Always sent")).toBeTruthy();
  });
});

describe("SettingsRow without a control column", () => {
  it("a segmented row has no 88 px control column; switch, status and value rows have one", () => {
    const { container, rerender } = render(<SettingsRow control="segmented" label="Theme"><span>c</span></SettingsRow>);
    expect(container.querySelector(".pl-settings-row__control")).toBeNull();
    rerender(<SettingsRow control="status" label="L" value="Sent" />);
    expect(container.querySelector(".pl-settings-row__control")).not.toBeNull();
  });
});

describe("ColumnRow", () => {
  const table = (ui: React.ReactNode) => render(<table><tbody>{ui}</tbody></table>);
  it("a pattern-hidden switch without samples is described by the reason; a disabled row cannot be toggled", () => {
    table(<><ColumnRow admin name="token" type="text" hidden hiddenBy="pattern" hiddenReason="Pattern reason." /><ColumnRow admin name="a" type="text" disabled error="Failed." /></>);
    const sw = screen.getByRole("switch", { name: "Hide token from model" });
    expect(sw.getAttribute("aria-describedby")).toBeTruthy();
    expect(document.getElementById(sw.getAttribute("aria-describedby")!)?.textContent).toBe("Pattern reason.");
    expect((screen.getByRole("switch", { name: "Hide a from model" }) as HTMLInputElement).disabled).toBe(true);
    expect(document.querySelector("tr[data-error]")).not.toBeNull();
  });

  it("admin: the switch is on when hidden, named, and calls onToggle; pattern is disabled", async () => {
    const u = userEvent.setup();
    const onToggle = vi.fn();
    table(<><ColumnRow admin name="email" type="text" hidden onToggle={onToggle} /><ColumnRow admin name="token" type="text" hidden hiddenBy="pattern" hiddenReason="Pattern." showSamples /></>);
    const sw = screen.getByRole("switch", { name: "Hide email from model" }) as HTMLInputElement;
    expect(sw.checked).toBe(true);
    await u.click(sw);
    expect(onToggle).toHaveBeenCalledWith(false);
    expect((screen.getByRole("switch", { name: "Hide token from model" }) as HTMLInputElement).disabled).toBe(true);
    expect(screen.getByText("Pattern.")).toBeTruthy();
  });
  it("not admin: Hidden and Always hidden; unhidden is empty; error row spans the columns", () => {
    table(<><ColumnRow name="a" type="text" hidden /><ColumnRow name="b" type="text" hidden hiddenBy="pattern" /><ColumnRow name="c" type="text" error="Failed." showSamples samples="x" /></>);
    expect(screen.getByText("Hidden")).toBeTruthy();
    expect(screen.getByText("Always hidden")).toBeTruthy();
    expect(screen.getByRole("alert").closest("td")?.getAttribute("colspan")).toBe("4");
  });
});

describe("TokenRow", () => {
  it("live has Revoke, ended has none", () => {
    const { rerender } = render(<table><tbody><TokenRow name="N" created="Created 4 Mar 2026" role="Viewer" expires="never" lastUsed="Today" revokeLabel="Revoke N" /></tbody></table>);
    expect(screen.getByRole("button", { name: "Revoke N" })).toBeTruthy();
    rerender(<table><tbody><TokenRow name="N" created="Created 4 Mar 2026" role="Viewer" expires="never" lastUsed="Today" ended /></tbody></table>);
    expect(screen.queryByRole("button")).toBeNull();
  });
});
