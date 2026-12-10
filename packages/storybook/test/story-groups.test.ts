import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

// The table of design-system-docs (openspec/changes/storybook-structure): the group of every component page, in order.
const TABLE: [string, string[]][] = [
  ["Foundations", ["Colors", "Typography", "Spacing & sizes", "Motion", "Icons", "Logo", "Illustrations"]],
  ["Actions", ["Button", "IconButton", "CopyButton", "ShowQuery", "Menu"]],
  ["Forms", ["TextField", "SearchField", "PasswordField", "FormField", "SearchableSelect", "Combobox", "Checkbox", "Radio", "Switch", "SegmentedControl", "DayPicker", "RecipientsField", "FileDrop"]],
  ["Navigation", ["AppNav", "NavItem", "PageHeader", "Tabs"]],
  ["Feedback", ["Dialog", "Notice", "Tooltip", "EmptyState", "JobState", "CountBadge", "Disclosure"]],
  ["Widgets", ["WidgetShell", "AlertBell", "KpiCard", "Delta", "Sparkline", "ThresholdMeter", "BarChart", "LineChart", "DataTable", "DataNote", "Filter", "DateFilter"]],
  ["Product", ["Chat", "IdeaCard", "SourceChoiceCard", "InspectorPanel", "ChoiceSource", "DashboardCard", "LayoutThumbnail", "SourceCard", "AlertsPanel", "AlertRow", "RunHistoryPanel", "ActivityRow", "GrantRow", "LevelSelect", "Share", "VersionRow", "Version history", "SettingsRow", "Identifier"]],
];
const pkgDir = resolve(import.meta.dirname, "..");
const read = (p: string) => readFileSync(p, "utf8");
const allowed = new Set(TABLE.flatMap(([group, names]) => names.map((n) => `${group}/${n}`)));

describe("story groups", () => {
  it("every story title is a group and a component of the table", () => {
    const dir = join(pkgDir, "stories");
    const bad: string[] = [];
    for (const f of readdirSync(dir).filter((x) => x.endsWith(".stories.tsx"))) {
      const m = read(join(dir, f)).match(/title: "([^"]+)"/);
      if (!m) {
        bad.push(`${f}: no title`);
        continue;
      }
      if (m[1] === "Introduction") continue;
      if (!allowed.has(m[1]!)) bad.push(`${f}: ${m[1]}`);
    }
    expect(bad).toEqual([]);
  });

  it("the sidebar order in main.ts (storySorts) is Introduction, then the table's groups with their components in order", () => {
    const text = read(join(pkgDir, ".storybook/main.ts"));
    const body = text.match(/order: (\[[\s\S]*?\n\s*\])/);
    expect(body).not.toBeNull();
    const order = JSON.parse(body![1]!.replace(/,(\s*[\]])/g, "$1")) as (string | string[])[];
    const expected: (string | string[])[] = ["Introduction"];
    for (const [group, names] of TABLE) expected.push(group, names);
    expect(order).toEqual(expected);
  });
});
