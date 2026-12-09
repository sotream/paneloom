import type { Meta, StoryObj } from "@storybook/react-vite";
import { CopyButton, InspectorPanel, Tabs } from "@paneloom/design-system";
import { Row } from "./frame.js";

const meta = { title: "Product/InspectorPanel", id: "inspectorpanel", component: InspectorPanel, parameters: { design: { figma: "InspectorPanel" } } } satisfies Meta<typeof InspectorPanel>;
export default meta;
type Story = StoryObj;

const items = [{ id: "query", label: "Query" }, { id: "edit", label: "Edit" }];
const content = (
  <Tabs label="Widget inspector" items={items} value="query" onChange={() => {}}>
    <CopyButton label="Copy for AI" getText={() => "select 1"} />
  </Tabs>
);
const tall = "calc(var(--layout-row-unit) * 6)";

/** The three modes of the viewport: push (1024 and up), overlay (640 to 1023), sheet (below 640). */
export const Modes: Story = {
  render: () => (
    <Row>
      {(["push", "overlay"] as const).map((mode) => (
        <div key={mode} style={{ height: tall }}>
          <InspectorPanel title="Leads" meta="KPI card · All time" mode={mode} onClose={() => {}}>{content}</InspectorPanel>
        </div>
      ))}
    </Row>
  ),
};

export const Sheet: Story = {
  render: () => (
    <div style={{ width: "calc(var(--layout-row-unit) * 3)", height: tall, transform: "translateZ(0)" }}>
      <InspectorPanel title="Leads" meta="KPI card · All time" mode="sheet" onClose={() => {}}>{content}</InspectorPanel>
    </div>
  ),
};
