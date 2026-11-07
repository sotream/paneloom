import { TriangleAlert } from "lucide-react";
import { computeMeter } from "./kpi.js";

export type ThresholdMeterProps = {
  current: number;
  limit: number;
  /** The value at the right end of the track. Default 100, so a percentage works as it is. */
  max?: number;
  /** Default `limit <limit>%`. */
  limitText?: string;
};

/** A bar with a limit marker. Colour appears only when the limit is crossed, and the words say the same. */
export function ThresholdMeter({ current, limit, max = 100, limitText }: ThresholdMeterProps) {
  const m = computeMeter(current, limit, max);
  const above = m.state === "above";
  return (
    <div className={`pl-meter pl-meter--${m.state}`} data-state={m.state}>
      <div className="pl-meter__track" aria-hidden="true">
        <div className="pl-meter__rail" />
        <div className="pl-meter__fill" style={{ width: `${m.fill * 100}%` }} />
        <div className="pl-meter__marker" style={{ left: `${m.marker * 100}%` }} />
      </div>
      <div className="pl-meter__row">
        <span className="pl-meter__status pl-t-label">
          {above && <TriangleAlert className="pl-icon" aria-hidden="true" />}
          {above ? "Above threshold" : "Below threshold"}
        </span>
        <span className="pl-meter__limit pl-t-data">{limitText ?? `limit ${limit}%`}</span>
      </div>
    </div>
  );
}
