import { sparklineGeometry } from "./kpi.js";

export type SparklineProps = {
  /** The series over the period; `null` is a missing value and breaks the line. */
  values: readonly (number | null)[];
  /** The last point, or the last N points, are partial periods (as on LineChart): a hollow dot at the end, the segments into them dashed. */
  partialEnd?: boolean | number;
};

/** The shape of a series, not its values: neutral only, no axes, no tooltip. Decorative. */
export function Sparkline({ values, partialEnd = false }: SparklineProps) {
  const { segments, last } = sparklineGeometry(values);
  const pts = (seg: readonly { x: number; y: number }[]) => seg.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(" ");
  // a partial end: everything right of the last complete point is drawn apart, dashed
  const partial = Number(partialEnd);
  const cut = partial > 0 ? (Math.max(0, values.length - 1 - partial) / (values.length - 1)) * 100 : 100;
  const drawn = segments.map((seg) => seg.filter((p) => p.x <= cut)).filter((seg) => seg.length >= 2);
  const tail = partial > 0 ? segments.map((seg) => seg.filter((p) => p.x >= cut)).filter((seg) => seg.length >= 2) : [];
  return (
    <div className="pl-spark" aria-hidden="true">
      {last && (
        <div className="pl-spark__plot">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="pl-spark__svg">
            {drawn.map((seg, i) => (
              <polyline key={i} className="pl-spark__line" points={pts(seg)} />
            ))}
            {tail.map((seg, i) => (
              <polyline key={`p${i}`} className="pl-spark__line pl-spark__line--partial" points={pts(seg)} />
            ))}
          </svg>
          <span className={partial > 0 ? "pl-spark__dot pl-spark__dot--hollow" : "pl-spark__dot"} style={{ left: `${last.x}%`, top: `${last.y}%` }} />
        </div>
      )}
    </div>
  );
}
