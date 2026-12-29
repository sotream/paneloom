import { useLayoutEffect, useRef, useState } from "react";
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
  /**
   * The value shortened by the caller's money rules ("$184.3K"), shown only when the full `value` does not fit the card even at the `kpi-m` size; the full text (`valueTitle`, else
   * `value`) is then the tooltip of the value, which takes the keyboard focus. Without it the value is never cut: it keeps its full text.
   */
  shortValue?: string;
  /**
   * default: big value and a sparkline under it. compact: smaller value, no sparkline. inline: as compact, with the sparkline at the right of the value and the change, shown
   * only when the card is at least 240 px wide (a container query) and there is a `series`.
   */
  variant?: "default" | "compact" | "inline";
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
  /** The last point of `series` (or the last N points) is a partial period: the sparkline ends dashed, in a hollow dot. */
  seriesPartialEnd?: boolean | number;
  /** For example "no data Aug", shown beside the change. The same as `notes` with this one text. */
  note?: string;
  /** Every note of the widget, in order: with the badge, one line beside the change (cut with an ellipsis; a tooltip lists each on its own line). */
  notes?: readonly string[];
  /** A note that is always whole, on lines of its own under the change ("3 tickets dated after today excluded"). */
  footnote?: string | undefined;
  /** The widget is in the low-confidence state: the badge "Low confidence" comes first in the line. */
  lowConfidence?: boolean;
  /** The hint, the first line of the line's tooltip when there is a badge. */
  lowConfidenceHint?: string;
};

/** The badge, then the notes, as one line; a tooltip and a tab stop when it has a badge or is cut. The text is whole in the page. */
function KpiLine({ notes, lowConfidence, hint }: { notes: readonly string[]; lowConfidence: boolean; hint: string | undefined }) {
  const el = useRef<HTMLSpanElement>(null);
  const noteEl = useRef<HTMLSpanElement>(null);
  const [cut, setCut] = useState(false);
  const text = notes.join(" · ");
  useLayoutEffect(() => {
    const e = el.current;
    if (!e) return;
    const n = noteEl.current;
    const check = () => setCut(e.scrollWidth > e.clientWidth || (n !== null && n.scrollWidth > n.clientWidth));
    check();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(check);
    ro.observe(e);
    return () => ro.disconnect();
  }, [text, lowConfidence]);
  const tip = lowConfidence || cut;
  const lines = [...(lowConfidence && hint !== undefined ? [hint] : []), ...notes].join("\n");
  return (
    <Tooltip text={tip ? lines : ""} anchor>
      <span className={`pl-kpi__line pl-t-caption${lowConfidence ? " pl-kpi__line--badge" : ""}`} ref={el} {...(tip && { tabIndex: 0 })}>
        {lowConfidence && <span className="pl-kpi__badge">{text !== "" ? "Low confidence · " : "Low confidence"}</span>}
        {text !== "" && <span className="pl-kpi__note" ref={noteEl}>{text}</span>}
      </span>
    </Tooltip>
  );
}

/** The body of a WidgetShell: it fills the shell body and does not format or fetch anything. */
export function KpiCard({ value, valueTitle, shortValue, variant = "default", current, previous, polarity, comparison, unit, threshold, series, seriesPartialEnd, note, notes, footnote, lowConfidence = false, lowConfidenceHint }: KpiCardProps) {
  if (threshold && current === undefined) throw new Error("KpiCard: threshold needs current");
  // an unseen twin of the full value is measured against the card, so the choice does not depend on which text is shown
  const box = useRef<HTMLDivElement>(null);
  const twin = useRef<HTMLSpanElement>(null);
  const [short, setShort] = useState(false);
  useLayoutEffect(() => {
    const el = box.current;
    const m = twin.current;
    if (shortValue === undefined || !el || !m) return setShort(false);
    const check = () => setShort(m.offsetWidth > el.clientWidth);
    check();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, [value, shortValue, variant]);
  const all = notes ?? (note !== undefined ? [note] : []);
  const line = all.length > 0 || lowConfidence ? <KpiLine notes={all} lowConfidence={lowConfidence} hint={lowConfidenceHint} /> : undefined;
  const type = variant === "default" ? "pl-t-kpi-xl" : "pl-t-kpi-m";
  const shown = short && shortValue !== undefined ? shortValue : value;
  const tip = short ? (valueTitle ?? value) : valueTitle !== undefined && valueTitle !== value ? valueTitle : undefined;
  const parts = (
    <>
      {tip !== undefined ? (
        <Tooltip text={tip}>
          <p className={`pl-kpi__value ${type}`} tabIndex={0}>
            {shown}
          </p>
        </Tooltip>
      ) : (
        <p className={`pl-kpi__value ${type}`}>{shown}</p>
      )}
      {shortValue !== undefined && <span className={`pl-kpi__twin ${type}`} ref={twin} data-text={value} aria-hidden="true" />}
      {threshold && current !== undefined ? (
        <ThresholdMeter current={current} {...threshold} line={line} />
      ) : (
        <div className="pl-kpi__row">
          <Delta current={current} previous={previous} {...(polarity !== undefined && { polarity })} {...(comparison !== undefined && { comparison })} {...(unit !== undefined && { unit })} />
          {line}
        </div>
      )}
      {footnote && <p className="pl-kpi__footnote pl-t-caption">{footnote}</p>}
    </>
  );
  return (
    <div className={`pl-kpi pl-kpi--${variant}`} ref={box}>
      {variant === "inline" && series !== undefined && series.length > 0 ? (
        <div className="pl-kpi__inline">
          <div className="pl-kpi__main">{parts}</div>
          <Sparkline values={series} partialEnd={seriesPartialEnd ?? false} />
        </div>
      ) : (
        parts
      )}
      {variant === "default" && <Sparkline values={series ?? []} partialEnd={seriesPartialEnd ?? false} />}
    </div>
  );
}
