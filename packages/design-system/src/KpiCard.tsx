import { Delta } from "./Delta.js";
import type { Polarity } from "./kpi.js";
import { Sparkline } from "./Sparkline.js";
import { Tooltip } from "./Tooltip.js";
import { ThresholdMeter, type ThresholdMeterProps } from "./ThresholdMeter.js";

type WithoutCurrent<T> = T extends unknown ? Omit<T, "current"> : never;
export type KpiThreshold = WithoutCurrent<ThresholdMeterProps>;

export type KpiCardProps = {
  /** The number as text, already formatted by the caller (format, unit, decimals). Never coloured. */
  value: string;
  /**
   * The exact value as text, for a `value` that was shortened (cents dropped, say). When it differs from `value` it is the
   * tooltip of the value, which then takes the keyboard focus so the tooltip can be reached; otherwise nothing changes.
   */
  valueTitle?: string;
  /** default: big value and a sparkline. compact: smaller value, no sparkline. */
  variant?: "default" | "compact";
  current?: number;
  previous?: number | null;
  polarity?: Polarity;
  /** For example "vs Sep". */
  comparison?: string;
  /** Unit of the absolute change shown when `previous` is 0. */
  unit?: string;
  /** Replaces the change row with a meter; needs `current`. */
  threshold?: KpiThreshold;
  /** The series over the period for the sparkline; `null` is a missing value. */
  series?: readonly (number | null)[];
  /** For example "no data Aug", shown beside the change. */
  note?: string;
};

/** The body of a WidgetShell: it fills the shell body and does not format or fetch anything. */
export function KpiCard({ value, valueTitle, variant = "default", current, previous, polarity, comparison, unit, threshold, series, note }: KpiCardProps) {
  if (threshold && current === undefined) throw new Error("KpiCard: threshold needs current");
  return (
    <div className={`pl-kpi pl-kpi--${variant}`}>
      {valueTitle !== undefined && valueTitle !== value ? (
        <Tooltip text={valueTitle}>
          <p className={`pl-kpi__value ${variant === "compact" ? "pl-t-kpi-m" : "pl-t-kpi-xl"}`} tabIndex={0}>
            {value}
          </p>
        </Tooltip>
      ) : (
        <p className={`pl-kpi__value ${variant === "compact" ? "pl-t-kpi-m" : "pl-t-kpi-xl"}`}>{value}</p>
      )}
      {threshold && current !== undefined ? (
        <ThresholdMeter current={current} {...threshold} />
      ) : (
        <div className="pl-kpi__row">
          <Delta current={current} previous={previous} {...(polarity !== undefined && { polarity })} {...(comparison !== undefined && { comparison })} {...(unit !== undefined && { unit })} />
          {note !== undefined && (
            <Tooltip text={note}>
              <span className="pl-kpi__note pl-t-caption" tabIndex={0}>{note}</span>
            </Tooltip>
          )}
        </div>
      )}
      {variant === "default" && <Sparkline values={series ?? []} />}
    </div>
  );
}
