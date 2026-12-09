import type { CSSProperties } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { TokenLine, typographyLeaves } from "./tokens.js";

const meta = { title: "Foundations/Typography" } satisfies Meta;
export default meta;
type Story = StoryObj;

/** Every text style of the export with its name, size, line height, weight and a sample line in that style (the style is the token's value). */
export const Typography: Story = {
  render: () => (
    <div style={{ maxWidth: 960 }}>
      {typographyLeaves.map((leaf) => {
        const v = (leaf.value ?? {}) as CSSProperties;
        const style: CSSProperties = { ...v, margin: 0, color: "var(--color-text-default)" };
        return (
          <TokenLine key={leaf.path} name={leaf.name} value={Object.values(v).join(" · ")} description={leaf.description}>
            <p style={style}>Revenue 1,240.50 · Orders by country</p>
          </TokenLine>
        );
      })}
    </div>
  ),
};
