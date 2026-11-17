import type { Meta, StoryObj } from "@storybook/react-vite";

const meta = { title: "Introduction", parameters: { layout: "fullscreen" } } satisfies Meta;
export default meta;
type Story = StoryObj;

/** The design system's first page: what this is and who made it. The credit is the one in `README.md`, word for word. */
export const Introduction: Story = {
  render: () => (
    <main style={{ maxWidth: "40rem", display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
      <h1 className="pl-t-body-strong" style={{ margin: 0 }}>Paneloom design system</h1>
      <p className="pl-t-body" style={{ margin: 0 }}>
        The components a Paneloom dashboard is made of, shown in every state, in the light and the dark theme. Switch the theme in the toolbar.
      </p>
      <p className="pl-t-label" style={{ margin: 0, color: "var(--color-text-muted)" }}>
        Design — dokiart (
        <a href="https://dokiart.com" target="_blank" rel="noopener noreferrer" style={{ color: "inherit" }}>
          dokiart.com
        </a>
        ) · Engineering —{" "}
        <a href="https://www.linkedin.com/in/andrii-prisniak/" target="_blank" rel="noopener noreferrer" style={{ color: "inherit" }}>
          Andrii Prisniak
        </a>
      </p>
    </main>
  ),
};
