import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Tabs } from "@paneloom/design-system";

const meta = { title: "Tabs", component: Tabs, parameters: { design: { figma: "Tabs" } } } satisfies Meta<typeof Tabs>;
export default meta;
type Story = StoryObj;

const items = [{ id: "query", label: "Query" }, { id: "edit", label: "Edit" }];

function Demo() {
  const [value, setValue] = useState("query");
  return (
    <div style={{ width: "calc(var(--layout-row-unit) * 4)" }}>
      <Tabs label="Widget inspector" items={items} value={value} onChange={setValue}>
        <p className="pl-t-body-strong">{value === "query" ? "Query details" : "Edit with AI"}</p>
      </Tabs>
    </div>
  );
}

export const Default: Story = { render: () => <Demo /> };
