import { sparklineGeometry } from "./kpi.js";

export type SparklineProps = {
  /** The series over the period; `null` is a missing value and breaks the line. */
  values: readonly (number | null)[];
};

/** The shape of a series, not its values: neutral only, no axes, no tooltip. Decorative. */
export function Sparkline({ values }: SparklineProps) {
  const { segments, last } = sparklineGeometry(values);
  return (
    <div className="pl-spark" aria-hidden="true">
      {last && (
        <div className="pl-spark__plot">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="pl-spark__svg">
            {segments.map((seg, i) => (
              <polyline key={i} className="pl-spark__line" points={seg.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(" ")} />
            ))}
          </svg>
          <span className="pl-spark__dot" style={{ left: `${last.x}%`, top: `${last.y}%` }} />
        </div>
      )}
    </div>
  );
}
