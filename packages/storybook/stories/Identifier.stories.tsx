import type { Meta, StoryObj } from "@storybook/react-vite";
import { Identifier } from "@paneloom/design-system";

const meta = { title: "Product/Identifier", id: "identifier", component: Identifier } satisfies Meta<typeof Identifier>;
export default meta;
type Story = StoryObj;

/** A snake_case name breaks only after an underscore (`<wbr>`), never inside a word and never cut: here in a column narrower than the name. */
export const LongName: Story = {
  render: () => (
    <div style={{ width: 160, border: "1px solid var(--color-border-default)", padding: "var(--space-2)" }}>
      <Identifier>customer_lifetime_value_usd_total</Identifier>
    </div>
  ),
};

/** A name that fits stays on one line. */
export const Short: Story = { render: () => <Identifier>id</Identifier> };
