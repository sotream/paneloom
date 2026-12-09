import { useState, type ReactNode } from "react";
import { Button } from "@paneloom/design-system";

/** Three cards on the canvas, as in the designer's example: what the scrim covers. */
export function Cards() {
  const card = { flex: "none", boxSizing: "border-box", width: "calc(var(--layout-row-unit) * 2.8)", height: "calc(var(--layout-row-unit) * 1.95)", background: "var(--color-surface-default)", border: "1px solid var(--color-border-default)", borderRadius: "var(--radius-widget)" } as const;
  return (
    <div style={{ display: "flex", gap: "var(--space-6)", boxSizing: "border-box", width: "100%", overflow: "hidden", padding: "var(--space-7)", paddingTop: "calc(var(--layout-row-unit) * 1.3)" }}>
      <div style={card} />
      <div style={card} />
      <div style={card} />
    </div>
  );
}

/**
 * A stage the size of a screen piece. A transform makes it the containing block of the fixed scrim, so the dialog fills the stage and not the whole Storybook page;
 * in the app the scrim fills the viewport. Closing (Escape, the x, Cancel, the scrim where the type allows it) shows a button that opens it again.
 */
export function Stage({ cards = false, make }: { cards?: boolean; make: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(true);
  return (
    <div style={{ position: "relative", transform: "translateZ(0)", overflow: "hidden", boxSizing: "border-box", height: "calc(var(--layout-row-unit) * 9)", background: "var(--color-surface-canvas)", border: "1px solid var(--color-border-default)" }}>
      {cards && <Cards />}
      {!open && (
        <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <Button onClick={() => setOpen(true)}>Open the dialog</Button>
        </div>
      )}
      {open && make(() => setOpen(false))}
    </div>
  );
}
