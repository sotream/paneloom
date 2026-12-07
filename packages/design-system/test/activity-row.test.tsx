import { useState } from "react";
import { cleanup, render, screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { ActivityCode, ActivityDay, ActivityRow, ActivityTable } from "../src/index.js";
import { readStyle } from "./helpers.js";

afterEach(cleanup);

function Table() {
  const [open, setOpen] = useState(false);
  return (
    <ActivityTable label="Activity" header={<ActivityRow header />}>
      <ActivityDay>Today</ActivityDay>
      <ActivityRow
        time="09:12" event={{ title: "Query", subtitle: "Leads" }} by="Ariel" dashboard={{ text: "Deleted dashboard", muted: true }} status={{ text: "Timeout", error: true }} took="340 ms"
        open={open} onToggle={() => setOpen(!open)} toggleLabel="Details of the 09:12 Query" details={<ActivityCode>SELECT 1</ActivityCode>}
      />
    </ActivityTable>
  );
}

describe("ActivityRow", () => {
  it("is a table with the six column headers, a day heading and a named chevron", () => {
    render(<Table />);
    const table = screen.getByRole("table", { name: "Activity" });
    expect(within(table).getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["Time", "Event", "By", "Dashboard", "Status", "Took"]);
    expect(within(table).getByText("Today").closest("th")?.getAttribute("scope")).toBe("rowgroup");
    expect(screen.getByText("Timeout").getAttribute("data-error")).toBe("true");
    expect(screen.getByText("Deleted dashboard").getAttribute("data-muted")).toBe("true");
  });

  it("the chevron toggles the details and aria-expanded, by keyboard", async () => {
    const user = userEvent.setup();
    render(<Table />);
    const b = screen.getByRole("button", { name: "Details of the 09:12 Query" });
    expect(b.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByText("SELECT 1")).toBeNull();
    b.focus();
    await user.keyboard("{Enter}");
    expect(b.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText("SELECT 1")).toBeTruthy();
    expect(b.getAttribute("aria-controls")).toBe(screen.getByText("SELECT 1").closest("tr")?.id);
  });
});

describe("the row click", () => {
  it("toggles from any cell, once from the chevron", async () => {
    const user = userEvent.setup();
    render(<Table />);
    const b = screen.getByRole("button", { name: "Details of the 09:12 Query" });
    await user.click(screen.getByText("09:12"));
    expect(b.getAttribute("aria-expanded")).toBe("true");
    await user.click(screen.getByText("Timeout"));
    expect(b.getAttribute("aria-expanded")).toBe("false");
    await user.click(b);
    expect(b.getAttribute("aria-expanded")).toBe("true");
  });
});

describe("activity.css", () => {
  it("has one fixed column width (Event, 400 px), status-error and text-muted, and no colour of its own", () => {
    const css = readStyle("activity.css");
    for (const w of ["104px", "200px", "180px", "140px"]) expect(css).not.toContain(w);
    expect(css).toMatch(/\.pl-activity \{ width: auto; table-layout: auto;/);
    expect(css).toMatch(/\.pl-activity__col--event \{ width: 400px;/);
    expect(css).toContain("var(--color-status-error)");
    expect(css).toContain("var(--color-text-muted)");
    expect(css).not.toContain("var(--color-surface-sunken)");
    // the app's global `th { background: surface-sunken }` must not reach a borderless table: the header and day cells say transparent themselves
    expect(css).toMatch(/\.pl-activity__th \{[^}]*background: transparent/);
    expect(css).toMatch(/\.pl-activity__day th \{[^}]*background: transparent/);
    expect(readStyle("alerts.css")).toMatch(/\.pl-jobs__th \{[^}]*background: transparent/);
    expect(css).toContain("var(--color-surface-popover)");
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(/);
  });
});
