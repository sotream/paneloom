import { useEffect, useRef, useState, type AnimationEvent } from "react";
import type { IconProps } from "./icons.js";

export type TableChartIconProps = IconProps & {
  /** The state the icon shows: `table` is Lucide `table-2`, `chart` is Lucide `chart-column` or `chart-line`. Changing it after the first render morphs the parts. */
  glyph: "table" | "chart";
  /** Which chart the `chart` glyph is: bars (`chart-column`) or a line (`chart-line`). */
  chart: "BarChart" | "LineChart";
};

/**
 * The icon of the widget header's table toggle: one custom SVG that morphs between the table and the chart (lucide-react icons cannot morph into each other).
 * Every animated part is one path with `pathLength="1"`, drawn or hidden by `stroke-dashoffset` (`styles/table-chart-icon.css`). The axis is always drawn.
 * The two 2 px stubs complete the chart axis (they keep the table frame's corners round when they are hidden); the cap closes the table's frame.
 * At rest each state is the Lucide icon of its name: table-2, chart-column, chart-line.
 */
export function TableChartIcon({ glyph, chart, size = 16, className = "pl-icon" }: TableChartIconProps) {
  // the first render is at rest; a change of `glyph` after it sets the direction, which starts the morph
  const last = useRef(glyph);
  const [morph, setMorph] = useState<"to-chart" | "to-table" | undefined>(undefined);
  useEffect(() => {
    if (last.current === glyph) return;
    last.current = glyph;
    setMorph(glyph === "chart" ? "to-chart" : "to-table");
  }, [glyph]);
  // The morph is over when its last part has finished (grid--v going to the table, the third bar or the line going to the chart): clear `data-morph`, so the hover gestures of
  // icon-motion.css, which replace `animation` on the same paths, do not leave the morph rules to restart the morph when they end.
  const onAnimationEnd = (e: AnimationEvent<SVGSVGElement>) => {
    if (e.animationName !== "pl-morph-draw") return;
    const part = e.target instanceof Element ? e.target.classList : undefined;
    if (part?.contains("pl-morph__grid--v") || part?.contains("pl-morph__bar--3") || part?.contains("pl-morph__line")) setMorph(undefined);
  };
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`${className} pl-morph pl-gesture--morph`}
      data-glyph={glyph}
      data-morph={morph}
      onAnimationEnd={onAnimationEnd}
      data-chart={chart === "LineChart" ? "line" : "bar"}
      aria-hidden="true"
    >
      <path className="pl-morph__axis" d="M3 5v14a2 2 0 0 0 2 2h14" />
      <path className="pl-morph__stub pl-morph__stub--top" d="M3 5V3" pathLength="1" />
      <path className="pl-morph__stub pl-morph__stub--right" d="M19 21h2" pathLength="1" />
      <path className="pl-morph__cap" d="M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2" pathLength="1" />
      <path className="pl-morph__grid pl-morph__grid--h" d="M3 9h18" pathLength="1" />
      <path className="pl-morph__grid pl-morph__grid--v" d="M9 21V3" pathLength="1" />
      {chart === "BarChart" ? (
        <>
          <path className="pl-morph__bar pl-morph__bar--1" d="M8 17v-3" pathLength="1" />
          <path className="pl-morph__bar pl-morph__bar--2" d="M13 17V5" pathLength="1" />
          <path className="pl-morph__bar pl-morph__bar--3" d="M18 17V9" pathLength="1" />
        </>
      ) : (
        <path className="pl-morph__line" d="M7 13l3-3 4 4 5-5" pathLength="1" />
      )}
    </svg>
  );
}
