import { ArrowDown, ArrowRight, ArrowUp } from "lucide-react";
import { computeDelta, type Polarity } from "./kpi.js";

export type DeltaProps = {
  current?: number | undefined;
  previous?: number | null | undefined;
  /** Which direction is good: churn going down is favourable. Default neutral. */
  polarity?: Polarity;
  /** Unit of the absolute change shown when the previous value is 0, for example "%" or " users". */
  unit?: string;
  /** Text for the previous period, for example "vs Sep". */
  comparison?: string;
  /** false in table cells, where the column header says what is compared. */
  showComparison?: boolean;
};

/** The change against the previous period. The component decides direction, colour and text. */
export function Delta({ current, previous, polarity = "neutral", unit, comparison, showComparison = true }: DeltaProps) {
  const d = computeDelta(current, previous, polarity, unit);
  const Arrow = d.direction === "up" ? ArrowUp : d.direction === "down" ? ArrowDown : ArrowRight;
  return (
    <div className={`pl-delta pl-delta--${d.change}`} data-change={d.change} data-direction={d.direction}>
      {d.change === "none" ? (
        <p className="pl-delta__none pl-t-label">{d.text}</p>
      ) : (
        <>
          <span className="pl-delta__value">
            <Arrow className="pl-icon" aria-hidden="true" />
            <span className="pl-t-data">{d.text}</span>
          </span>
          {showComparison && comparison !== undefined && <span className="pl-delta__comparison pl-t-label">{comparison}</span>}
        </>
      )}
    </div>
  );
}
