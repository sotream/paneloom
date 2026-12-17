import { sparklineGeometry } from "./kpi.js";

export type SparklineProps = {
  /** The series over the period; `null` is a missing value and breaks the line. */
  values: readonly (number | null)[];
  /** The last point is a partial period (as on LineChart): its end is a hollow dot and the segment into it is dashed. */
  partialEnd?: boolean;
};

/** The shape of a series, not its values: neutral only, no axes, no tooltip. Decorative. */
export function Sparkline({ values, partialEnd = false }: SparklineProps) {
  const { segments, last } = sparklineGeometry(values);
  const pts = (seg: readonly { x: number; y: number }[]) => seg.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(" ");
  // a partial end: the last two points of the last segment are drawn apart, dashed
  const tail = partialEnd && segments.length > 0 ? segments[segments.length - 1]!.slice(-2) : undefined;
  const drawn = tail ? segments.map((seg, i) => (i === segments.length - 1 ? seg.slice(0, -1) : seg)).filter((seg) => seg.length >= 2) : segments;
  return (
    <div className="pl-spark" aria-hidden="true">
      {last && (
        <div className="pl-spark__plot">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="pl-spark__svg">
            {drawn.map((seg, i) => (
              <polyline key={i} className="pl-spark__line" points={pts(seg)} />
            ))}
            {tail && <polyline className="pl-spark__line pl-spark__line--partial" points={pts(tail)} />}
          </svg>
          <span className={tail ? "pl-spark__dot pl-spark__dot--hollow" : "pl-spark__dot"} style={{ left: `${last.x}%`, top: `${last.y}%` }} />
        </div>
      )}
    </div>
  );
}
