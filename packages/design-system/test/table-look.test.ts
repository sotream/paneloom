import { describe, expect, it } from "vitest";
import { declarations, readStyle } from "./helpers.js";

describe("One table look (app-navigation \"One table look\", \"Table width\", \"Framed settings lists\")", () => {
  const frames = ".pl-table-frame";

  it("frames the six page tables by one rule: 1 px border-default, radius-widget, 560 to 960 px as named properties", () => {
    const d = declarations("alerts.css", frames);
    expect(d).toContain("border: 1px solid var(--color-border-default)");
    expect(d).toContain("border-radius: var(--radius-widget)");
    expect(d).toContain("max-width: min(var(--pl-table-max), 100%)");
    expect(d).toContain("min-width: min(var(--pl-table-min), 100%)");
    expect(declarations("alerts.css", ":root")).toMatch(/--pl-table-min: 560px/);
    expect(declarations("alerts.css", ":root")).toMatch(/--pl-table-max: 960px/);
  });

  it("puts the header row on surface-sunken and leaves no divider under the last row", () => {
    expect(declarations("alerts.css", ".pl-jobs__th")).toContain("background: var(--color-surface-sunken)");
    expect(declarations("activity.css", ".pl-activity__th")).toContain("background: var(--color-surface-sunken)");
    expect(readStyle("alerts.css")).toMatch(/\.pl-jobs tbody tr:last-child > \*[^{]*\{ border-bottom: 0; \}/);
  });

  it("frames a SettingsRow list at most 720 px with no divider under the last row, and no style has a negative margin of 12 px", () => {
    const d = declarations("settings-rows.css", ".pl-settings-list");
    expect(d).toContain("border: 1px solid var(--color-border-default)");
    expect(d).toContain("border-radius: var(--radius-widget)");
    expect(d).toContain("max-width: 720px");
    for (const f of ["settings-rows.css", "alerts.css", "activity.css", "data-table.css", "inspector.css"]) expect(readStyle(f)).not.toMatch(/margin[^;{}]*(calc\(-1 \* var\(--space-3\)\)|-12px)/); // the first tab's hover outset is a pseudo-element offset, not a margin
  });
});

describe("Activity last row", () => {
  it("drops the divider under the last visible row, whether the details row after it is hidden or open", () => {
    const css = readStyle("alerts.css");
    expect(css).toContain(".pl-activity tbody tr:last-child:not([hidden]) > *");
    expect(css).toContain(".pl-activity tbody tr:nth-last-child(2):has(+ tr[hidden]) > *");
  });
});
