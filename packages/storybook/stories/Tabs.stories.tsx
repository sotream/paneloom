import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { TabAction, Tabs } from "@paneloom/design-system";

const meta = { title: "Tabs", component: Tabs, parameters: { design: { figma: "Tabs" } } } satisfies Meta<typeof Tabs>;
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

function WithAction() {
  const [value, setValue] = useState("reports");
  const tabs = [{ id: "alerts", label: "Alerts" }, { id: "reports", label: "Reports" }];
  return (
    <div style={{ width: "100%" }}>
      <Tabs label="Monitoring" items={tabs} value={value} onChange={setValue} {...(value === "reports" && { action: <TabAction label="New report" onClick={() => {}} /> })}>
        <p className="pl-t-body-strong">{value === "reports" ? "The reports" : "The alerts (no action on this tab)"}</p>
      </Tabs>
    </div>
  );
}

/** The tab bar is 48 px (16 px vertical padding on the tabs) and holds the open tab's main action at its right: a secondary `m` button with the plus icon (`TabAction`), drawn after the `tablist`, so the arrow keys skip it. It changes with the tab: Alerts has none. The line under the tabs spans the tabs and the action. */
export const WithAnAction: Story = { render: () => <div style={{ width: 640 }}><WithAction /></div> };

/** Below 640 px the tabs scroll sideways and the action is the 32 px square secondary button with the plus icon only; its label stays the accessible name and the tooltip. */
export const Narrow: Story = { render: () => <div style={{ width: 390 }}><WithAction /></div> };
