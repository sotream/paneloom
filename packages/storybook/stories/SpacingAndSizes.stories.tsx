import type { Meta, StoryObj } from "@storybook/react-vite";
import { dimensionLeaves, TokenLine, valueText } from "./tokens.js";

const meta = { title: "Foundations/Spacing & sizes" } satisfies Meta;
export default meta;
type Story = StoryObj;

/** The space, size, radius and layout tokens of the export, each with a sample of its length (a radius is drawn as a corner). */
export const SpacingAndSizes: Story = {
  render: () => (
    <div style={{ maxWidth: 960 }}>
      {dimensionLeaves.map((leaf) => (
        <TokenLine key={leaf.path} name={leaf.name} value={valueText(leaf.value)} description={leaf.description}>
          {leaf.name.startsWith("radius") ? (
            <span aria-hidden="true" style={{ display: "inline-block", width: "var(--space-7)", height: "var(--space-7)", boxSizing: "border-box", background: "var(--color-surface-sunken)", border: "1px solid var(--color-border-strong)", borderRadius: `var(--${leaf.name})` }} />
          ) : (
            <span aria-hidden="true" style={{ display: "block", maxWidth: "100%", width: `var(--${leaf.name})`, height: "var(--space-3)", background: "var(--color-accent-default)", borderRadius: "var(--radius-control)" }} />
          )}
        </TokenLine>
      ))}
    </div>
  ),
};
