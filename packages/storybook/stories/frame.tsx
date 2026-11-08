import type { ReactNode } from "react";

/** A box the size of a widget on the dashboard grid, from the layout tokens: `cols` columns wide, `rows` rows high. */
export function Frame({ cols, rows, children }: { cols: number; rows: number; children: ReactNode }) {
  return <div style={{ width: `calc(var(--layout-row-unit) * 1.5 * ${cols})`, maxWidth: "100%", height: `calc(var(--layout-row-unit) * ${rows})` }}>{children}</div>;
}

/** Items in a row that wraps, with the gutter between them. */
export function Row({ children }: { children: ReactNode }) {
  return <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-start", gap: "var(--layout-gutter)" }}>{children}</div>;
}

/** Items in a column, with the gutter between them. */
export function Stack({ children }: { children: ReactNode }) {
  return <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: "var(--layout-gutter)" }}>{children}</div>;
}
