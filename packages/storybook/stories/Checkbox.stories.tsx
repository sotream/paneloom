import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ReactNode } from "react";

const meta = { title: "Forms/Checkbox", id: "alertspanel" } satisfies Meta;
export default meta;
type Story = StoryObj;

/** The 400 px inspector's padding and surface, around the checkboxes. */
function Box({ children }: { children: ReactNode }) {
  return <div style={{ boxSizing: "border-box", width: "calc(var(--layout-row-unit) * 5.556)", maxWidth: "100%", padding: "var(--space-4)", background: "var(--color-surface-default)", border: "1px solid var(--color-border-default)", borderRadius: "var(--radius-widget)" }}>{children}</div>;
}

/** The 16 px checkbox: unchecked, checked, focus (forced) and disabled. A native `input type="checkbox"` with the class `pl-check`. */
export const Checkbox: Story = {
  render: () => (
    <Box>
      <style>{`.force-focus .pl-check { box-shadow: var(--effect-focus-ring-surface); }`}</style>
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
        <label className="pl-check-row pl-t-label"><input type="checkbox" className="pl-check" /><span>Ops channel</span><span className="pl-check-row__meta">hooks.example.test</span></label>
        <label className="pl-check-row pl-t-label"><input type="checkbox" className="pl-check" defaultChecked /><span>Incident bot</span><span className="pl-check-row__meta">alerts.example.test:8443</span></label>
        <label className="pl-check-row pl-t-label force-focus"><input type="checkbox" className="pl-check" /><span>Focus</span></label>
        <label className="pl-check-row pl-t-label"><input type="checkbox" className="pl-check" disabled /><span>Disabled</span></label>
      </div>
    </Box>
  ),
};
