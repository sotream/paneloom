import type { Meta, StoryObj } from "@storybook/react-vite";
import { colourLeaves, darkValue, lightValue, valueText, type Leaf } from "./tokens.js";

const meta = { title: "Foundations/Colors" } satisfies Meta;
export default meta;
type Story = StoryObj;

/** The groups of the export, in its order. */
const GROUPS: [string, string][] = [
  ["color", "Colour"],
  ["data", "Data"],
];

/** One theme: the page's surface and text in that theme (`data-theme` on the box, so the token CSS takes its values). */
function Theme({ theme, label, value }: { theme: "light" | "dark"; label: string; value: (leaf: Leaf) => { value: unknown; alias?: string } }) {
  return (
    <section data-theme={theme} aria-label={label} style={{ flex: "1 1 320px", minWidth: 0, boxSizing: "border-box", padding: "var(--space-4)", background: "var(--color-surface-canvas)", color: "var(--color-text-default)", border: "1px solid var(--color-border-default)", borderRadius: "var(--radius-widget)" }}>
      <h3 className="pl-t-label" style={{ margin: "0 0 var(--space-3)" }}>{label}</h3>
      {GROUPS.map(([group, heading]) => (
        <div key={group}>
          <h4 className="pl-t-label" style={{ margin: "var(--space-3) 0 var(--space-1)", color: "var(--color-text-muted)" }}>{heading}</h4>
          {colourLeaves.filter((leaf) => leaf.path.startsWith(`${group}.`)).map((leaf) => (
            <div key={leaf.path} style={{ display: "flex", gap: "var(--space-3)", alignItems: "center", padding: "var(--space-2) 0", borderBottom: "1px solid var(--color-border-default)" }}>
              <span aria-hidden="true" style={{ flex: "none", width: "var(--space-6)", height: "var(--space-6)", borderRadius: "var(--radius-control)", background: `var(--${leaf.name})`, border: "1px solid var(--color-border-default)" }} />
              <div style={{ minWidth: 0 }}>
                <code className="pl-t-code" style={{ overflowWrap: "anywhere" }}>{leaf.name}</code>
                <div className="pl-t-caption" style={{ color: "var(--color-text-muted)", overflowWrap: "anywhere" }}>{valueText(value(leaf).value)}{value(leaf).alias !== undefined && ` (alias of ${value(leaf).alias})`}</div>
              </div>
            </div>
          ))}
        </div>
      ))}
    </section>
  );
}

/** Every colour token of the export, in the light and in the dark theme side by side, each swatch with its token name and value. */
export const Colors: Story = {
  render: () => (
    <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-5)", alignItems: "flex-start" }}>
      <Theme theme="light" label="Light" value={lightValue} />
      <Theme theme="dark" label="Dark" value={darkValue} />
    </div>
  ),
};
