import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Tabs } from "@paneloom/design-system";
import { ForcedStates } from "./forced.js";
import { Stack } from "./frame.js";

const meta = { title: "Navigation/Tabs", id: "tabs", component: Tabs, parameters: { design: { figma: "Tabs" } } } satisfies Meta<typeof Tabs>;
export default meta;
type Story = StoryObj;

const items = [{ id: "query", label: "Query" }, { id: "edit", label: "Edit with AI" }, { id: "alerts", label: "Alerts", count: 2, countLabel: "2 need attention" }];

function Demo() {
  const [value, setValue] = useState("query");
  return (
    <div style={{ width: "calc(var(--layout-row-unit) * 4)" }}>
      <Tabs label="Widget inspector" items={items} value={value} onChange={setValue}>
        <p className="pl-t-body-strong">{value === "query" ? "Query details" : value === "edit" ? "Edit with AI" : "Alerts of this widget"}</p>
      </Tabs>
    </div>
  );
}

/** The Alerts tab carries a count: the badge after its label, the name "Alerts, 2 need attention". The one indicator slides under each tab, tabs of different widths: use the arrow keys or click (the theme is switched in the toolbar). */
export const Default: Story = { render: () => <Demo /> };

function PageBar() {
  const [value, setValue] = useState("reports");
  const tabs = [{ id: "alerts", label: "Alerts" }, { id: "reports", label: "Reports" }];
  return (
    <div style={{ width: "100%", boxSizing: "border-box", paddingInline: "var(--layout-page-inset)" }}>
      <Tabs page label="Monitoring" items={tabs} value={value} onChange={setValue}>
        <p className="pl-t-body-strong">{value === "reports" ? "The reports" : "The alerts"}</p>
      </Tabs>
    </div>
  );
}

/** The page tab bar (`page`: 48 px, 16 px vertical padding on the tabs; the inspector keeps 40 px) holds the tabs only: no action slot. Its 1 px line runs the full width of its container (here from the 40 px inset to the 40 px inset), the first tab has no left padding, so its text and indicator start on the inset line, and the line never moves when the tab changes. */
export const FullWidthLine: Story = { name: "Full width line", render: () => <PageBar /> };

/** Forced hover on the page tab bar (`forced.tsx`; a static story cannot take the pointer): the unselected first tab hovered (its fill and 2 px `border-strong` line stick out 12 px left of the inset line), the selected second tab hovered (fill, `accent-fill` indicator, no hover line), and the selected first tab hovered (its fill sticks out, no hover line). */
export const HoverPageTabs: Story = {
  name: "Hover on page tabs",
  render: () => {
    const tabs = [{ id: "alerts", label: "Alerts" }, { id: "reports", label: "Reports" }];
    const bar = (cls: string, value: string) => (
      <div className={cls} style={{ width: "100%", boxSizing: "border-box", paddingInline: "var(--layout-page-inset)" }}>
        <Tabs page label="Monitoring" items={tabs} value={value} onChange={() => {}}>
          <p className="pl-t-body-strong">{value === "reports" ? "The reports" : "The alerts"}</p>
        </Tabs>
      </div>
    );
    return (
      <Stack>
        <ForcedStates />
        {bar("force-tab-first", "reports")}
        {bar("force-tab-second", "reports")}
        {bar("force-tab-first-selected", "alerts")}
      </Stack>
    );
  },
};
