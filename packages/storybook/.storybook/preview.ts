import { createElement, useEffect, type ReactElement } from "react";
import type { Decorator, Preview } from "@storybook/react-vite";
import "virtual:paneloom-tokens.css";
import "@paneloom/design-system/styles.css";

type Theme = "light" | "dark" | "side-by-side";

const systemTheme = (): Theme => (typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");

const surface = { background: "var(--color-surface-canvas)", color: "var(--color-text-default)", padding: "var(--space-5)", boxSizing: "border-box" } as const;

function Themed({ theme, children }: { theme: "light" | "dark"; children: ReactElement }) {
  return createElement("div", { "data-theme": theme, style: { ...surface, flex: "1 1 0", minWidth: 0 } }, children);
}

function Root({ theme, figma, children }: { theme: Theme; figma?: string; children: ReactElement }) {
  // data-theme on the preview root, so `:root[data-theme]` applies to the single views.
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme === "side-by-side" ? "light" : theme);
  }, [theme]);
  const caption = figma ? createElement("p", { className: "pl-t-caption", style: { margin: 0, padding: "var(--space-2) var(--space-5)", color: "var(--color-text-subtle)" } }, `Figma frame: ${figma}`) : null;
  if (theme !== "side-by-side") {
    return createElement("div", { style: { minHeight: "100vh", background: "var(--color-surface-canvas)" } }, caption, createElement(Themed, { theme }, children));
  }
  return createElement(
    "div",
    { style: { minHeight: "100vh" } },
    caption,
    createElement("div", { style: { display: "flex", flexWrap: "wrap" } }, createElement(Themed, { theme: "light" }, children), createElement(Themed, { theme: "dark" }, children)),
  );
}

const withTheme: Decorator = (Story, context) => {
  const figma = (context.parameters["design"] as { figma?: string } | undefined)?.figma;
  const props = { theme: context.globals["theme"] as Theme, children: createElement(Story), ...(figma !== undefined && { figma }) };
  return createElement(Root, props);
};

const preview: Preview = {
  decorators: [withTheme],
  initialGlobals: { theme: systemTheme() },
  globalTypes: {
    theme: {
      description: "Theme (data-theme)",
      toolbar: {
        title: "Theme",
        icon: "contrast",
        dynamicTitle: true,
        items: [
          { value: "light", title: "Light" },
          { value: "dark", title: "Dark" },
          { value: "side-by-side", title: "Side by side" },
        ],
      },
    },
  },
  parameters: {
    layout: "fullscreen",
    controls: { disable: true },
    actions: { disable: true },
    // The sidebar: Introduction, then the groups; each group lists its components in order (Storybook needs this inline).
    options: {
      storySort: {
        order: [
          "Introduction",
          "Foundations", ["Colors", "Typography", "Spacing & sizes", "Motion", "Icons", "Logo", "Illustrations"],
          "Actions", ["Button", "IconButton", "CopyButton", "ShowQuery", "Menu"],
          "Forms", ["TextField", "SearchField", "PasswordField", "FormField", "SearchableSelect", "Combobox", "Checkbox", "Radio", "Switch", "SegmentedControl", "DayPicker", "RecipientsField", "FileDrop"],
          "Navigation", ["AppNav", "NavItem", "PageHeader", "Tabs"],
          "Feedback", ["Dialog", "Notice", "Tooltip", "EmptyState", "JobState", "CountBadge", "Disclosure"],
          "Widgets", ["WidgetShell", "AlertBell", "KpiCard", "Delta", "Sparkline", "ThresholdMeter", "BarChart", "LineChart", "DataTable", "DataNote", "Filter", "DateFilter"],
          "Product", ["Chat", "IdeaCard", "SourceChoiceCard", "InspectorPanel", "ChoiceSource", "DashboardCard", "LayoutThumbnail", "SourceCard", "AlertsPanel", "AlertRow", "RunHistoryPanel", "ActivityRow", "GrantRow", "LevelSelect", "Share", "VersionRow", "Version history", "SettingsRow", "Identifier"],
        ],
      },
    },
  },
};

export default preview;
