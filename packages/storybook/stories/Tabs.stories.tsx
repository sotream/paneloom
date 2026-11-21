import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Tabs } from "@paneloom/design-system";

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
