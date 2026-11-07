import { Delta } from "./Delta.js";
import type { Polarity } from "./kpi.js";
import { Sparkline } from "./Sparkline.js";
import { ThresholdMeter } from "./ThresholdMeter.js";

export type KpiCardProps = {
  /** The number as text, already formatted by the caller (format, unit, decimals). Never coloured. */
  value: string;
  /** default: big value and a sparkline. compact: smaller value, no sparkline. */
  variant?: "default" | "compact";
  current?: number;
  previous?: number | null;
  polarity?: Polarity;
  /** For example "vs Sep". */
  comparison?: string;
  /** Replaces the change row with a meter; needs `current`. */
  threshold?: { limit: number; max?: number; limitText?: string };
  /** The series over the period for the sparkline; `null` is a missing value. */
  series?: readonly (number | null)[];
  /** For example "no data Aug", shown beside the change. */
  note?: string;
};

/** The body of a WidgetShell: it fills the shell body and does not format or fetch anything. */
export function KpiCard({ value, variant = "default", current, previous, polarity, comparison, threshold, series, note }: KpiCardProps) {
  if (threshold && current === undefined) throw new Error("KpiCard: threshold needs current");
  return (
    <div className={`pl-kpi pl-kpi--${variant}`}>
      <p className={`pl-kpi__value ${variant === "compact" ? "pl-t-kpi-m" : "pl-t-kpi-xl"}`}>{value}</p>
      {threshold && current !== undefined ? (
        <ThresholdMeter current={current} limit={threshold.limit} {...(threshold.max !== undefined && { max: threshold.max })} {...(threshold.limitText !== undefined && { limitText: threshold.limitText })} />
      ) : (
        <div className="pl-kpi__row">
          <Delta current={current} previous={previous} {...(polarity !== undefined && { polarity })} {...(comparison !== undefined && { comparison })} />
          {note !== undefined && <span className="pl-kpi__note pl-t-caption">{note}</span>}
        </div>
      )}
      {variant === "default" && <Sparkline values={series ?? []} />}
    </div>
  );
}
