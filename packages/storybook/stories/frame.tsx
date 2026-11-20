import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

/** A box the size of a widget on the dashboard grid, from the layout tokens: `cols` columns wide, `rows` rows high, the gaps between the rows included (6x4 is 336 px). */
export function Frame({ cols, rows, children }: { cols: number; rows: number; children: ReactNode }) {
  return <div style={{ width: `calc(var(--layout-row-unit) * 1.5 * ${cols})`, maxWidth: "100%", height: `calc(var(--layout-row-unit) * ${rows} + var(--layout-gutter) * ${rows - 1})` }}>{children}</div>;
}

/** Items in a row that wraps, with the gutter between them. */
export function Row({ children }: { children: ReactNode }) {
  return <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-start", gap: "var(--layout-gutter)" }}>{children}</div>;
}

/** Items in a column, with the gutter between them. */
export function Stack({ children }: { children: ReactNode }) {
  return <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: "var(--layout-gutter)" }}>{children}</div>;
}

/** Measures the box it fills and gives its width and height in px to a chart that draws at explicit sizes. */
export function Sized({ children }: { children: (size: { width: number; height: number }) => ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setSize({ width: Math.round(el.clientWidth), height: Math.round(el.clientHeight) });
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={ref} style={{ width: "100%", height: "100%", minHeight: 0 }}>
      {size.width > 0 && children(size)}
    </div>
  );
}

/** A column the width of a form field: four grid units of the layout tokens, never wider than its container. */
export function Box({ children }: { children: ReactNode }) {
  return <div style={{ width: "calc(var(--layout-row-unit) * 4)", maxWidth: "100%" }}>{children}</div>;
}

/** Items in a column that take its full width (fields), with the gutter between them. */
export function Column({ children }: { children: ReactNode }) {
  return <div style={{ display: "flex", flexDirection: "column", gap: "var(--layout-gutter)" }}>{children}</div>;
}
