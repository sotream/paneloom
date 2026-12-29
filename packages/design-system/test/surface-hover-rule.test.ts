import { describe, expect, it } from "vitest";
import { parseRules, readStyle, styleFiles } from "./helpers.js";

const STATE = /:hover|:focus|\[data-active\]|\[data-open\]|\[data-selected\]|--highlighted/;
const fill = (body: string) => body.match(/(?:^|[;\s])background(?:-color)?:\s*([^;]+)/)?.[1]?.trim();
const rules = styleFiles.flatMap((file) => parseRules(readStyle(file)).map((r) => ({ ...r, file })));

describe("No state selector uses surface-sunken", () => {
  it("no selector with a hover, focus, active, open, selected or highlighted state sets its fill to surface-sunken", () => {
    const bad = rules
      .filter((r) => STATE.test(r.selector) && fill(r.body) === "var(--color-surface-sunken)")
      // a read-only field is recessed and has no hover change: its :hover only keeps the recessed fill
      .filter((r) => r.selector !== ".pl-field-native--readonly, .pl-field-native--readonly:hover")
      // the designer's open Activity row, its details and its chevron are recessed (mockup 1092:4205)
      .filter((r) => !(r.file === "activity.css" && r.selector.includes(".pl-activity__row[data-open]")))
      .map((r) => `${r.file}: ${r.selector}`);
    expect(bad).toEqual([]);
  });

  const moved: Record<string, string[]> = {
    "controls.css": ['.pl-button--secondary:hover:not(:disabled):not([aria-disabled="true"])', '.pl-button--ghost:hover:not(:disabled):not([aria-disabled="true"])', ".pl-button--ghost:focus-visible", ".pl-icon-button:hover:not(:disabled)", ".pl-icon-button:focus-visible"],
    "menu.css": [".pl-menu-item:hover"],
    "filter.css": [".pl-filter-trigger:hover:not(:disabled)", ".pl-filter-option:hover", ".pl-filter-option:focus-visible", ".pl-filter-menu-item--highlighted"],
    "combobox.css": [".pl-option:hover"],
    "app-nav.css": [".pl-nav-item:hover"],
    "inspector.css": [".pl-tabs__tab:hover"],
    "date-filter.css": [".pl-date-preset:hover", ".pl-date-preset:focus-visible", ".pl-cal-day:hover:not(.pl-cal-day--blank)"],
    "alerts.css": [".pl-day:hover", ".pl-alert-item__open:hover", ".pl-jobs__row:hover"],
    "run-history.css": [".pl-jobs__row[data-selected]"],
    "data-table.css": [".pl-th:hover", ".pl-table__table tbody tr:hover > .pl-td"],
    "bar-chart.css": [".pl-bar-row:hover"],
    "activity.css": [".pl-activity__row:hover"],
    "chat.css": [".pl-summary__row:hover"],
  };
  for (const [file, selectors] of Object.entries(moved)) {
    it(`${file}: the listed selectors set surface-hover`, () => {
      for (const sel of selectors) {
        const hits = rules.filter((r) => r.file === file && r.selector.split(",").map((s) => s.trim()).includes(sel) && fill(r.body));
        expect(hits.map((r) => fill(r.body)), sel).toEqual(["var(--color-surface-hover)"]);
      }
    });
  }

  it("the recessed uses stay on surface-sunken", () => {
    for (const [file, sel] of [
      ["chat.css", ".pl-msg--user .pl-msg__text"],
      ["form.css", ".pl-field-native--readonly"],
      ["form.css", ".pl-switch"],
      ["cards.css", ".pl-scard__tile"],
      ["data-table.css", ".pl-table__scroll--auto .pl-th"],
    ] as const) {
      const hit = rules.find((r) => r.file === file && r.selector.split(",").map((s) => s.trim()).includes(sel));
      expect(hit, sel).toBeDefined();
      expect(fill(hit?.body ?? ""), sel).toBe("var(--color-surface-sunken)");
    }
  });
});
