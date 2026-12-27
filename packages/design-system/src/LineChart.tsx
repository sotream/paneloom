import { useEffect, useId, useLayoutEffect, useRef, useState, type AnimationEvent, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { DataNote, type DataNoteProps } from "./DataNote.js";
import { animates } from "./presence.js";
import { MergedMarker, type MergedMarkerProps } from "./MergedMarker.js";
import {
  BASELINE_GAP, CAPTION_BLOCK, END_LABEL_GAP, END_NARROW, LEGEND_BLOCK, MAX_SERIES, NOTE_BLOCK, PLOT_TOP, TOOLTIP_MIN_WIDTH,
  axisTexts, breachNote, breaches, endLabelYs, nearestIndex, niceScale, plotLeftFor, textWidth, placeTooltip, partialTail, segmentsOf, xAxisPlan, xOf, seriesSlot, type LineSize, type Pt,
} from "./line-chart.js";

const seriesVar = (n: number): CSSProperties => ({ "--pl-series": `var(--data-series-${n})` }) as CSSProperties;

export type LegendItemProps = { name: string; /** The colour slot: `data-series-N`, 1 to 5 (a chart with a threshold uses 1, 3, 4, 5). */ series: number; /** The name is a name a merge rule made: the (i) marker follows it. */ merged?: MergedMarkerProps };

/** One series in a legend: a 12 × 2 px line swatch in the series colour and its name. */
export function LegendItem({ name, series, merged }: LegendItemProps) {
  return (
    <li className="pl-lc-legend__item" style={seriesVar(series)}>
      <span className="pl-lc-legend__swatch" aria-hidden="true" />
      <span className="pl-lc-legend__name pl-t-label">{name}</span>
      {merged && <MergedMarker {...merged} />}
    </li>
  );
}

export type ChartTooltipProps = {
  title: string;
  rows: readonly { name: string; series: number; value: string; /** The value is on the bad side of the threshold: drawn in `data-semantic-threshold`. */ breach?: boolean }[];
  notes?: readonly string[];
  style?: CSSProperties;
};

/** The hover card: a header, one row per series (swatch and name left, value right), and notes. */
export const ChartTooltip = ({ title, rows, notes = [], style }: ChartTooltipProps) => (
  <div className="pl-lc-tooltip" style={style} data-testid="chart-tooltip">
    <p className="pl-lc-tooltip__title pl-t-axis">{title}</p>
    <div className="pl-lc-tooltip__rows">
      <div className="pl-lc-tooltip__names">
        {rows.map((r) => (
          <div key={r.series} className="pl-lc-tooltip__name pl-t-label" style={seriesVar(r.series)}>
            <span className="pl-lc-tooltip__swatch" aria-hidden="true" />
            {r.name}
          </div>
        ))}
      </div>
      <div className="pl-lc-tooltip__values">
        {rows.map((r) => (
          <div key={r.series} className={r.breach ? "pl-lc-tooltip__value pl-lc-tooltip__value--breach pl-t-label" : "pl-lc-tooltip__value pl-t-label"}>{r.value}</div>
        ))}
      </div>
    </div>
    {notes.map((n) => (
      <p key={n} className="pl-lc-tooltip__note pl-t-axis">{n}</p>
    ))}
  </div>
);

export type LineSeriesData = {
  name: string;
  /** One value per point; `null` is missing and breaks the line. */
  values: readonly (number | null)[];
  /** The value of each point as text, already formatted by the caller. */
  texts: readonly string[];
  /** The name is a name a merge rule made. The legend shows the (i) marker after it; the end labels are SVG text and carry none, so a chart with `labels: "end"` gets a legend line of its merged series only. */
  merged?: MergedMarkerProps;
};

export type LineChartProps = {
  /** The body's size in px: legend, plot and note together. The chart draws at these sizes, text is never scaled. */
  width: number;
  height: number;
  /** `4x3` draws one series with two ticks per axis; default `6x4`. */
  size?: LineSize;
  /** Names of the series: nothing (one series), a legend above the plot, or at the line ends (the plot 84 px narrower). */
  labels?: "none" | "legend" | "end";
  series: readonly LineSeriesData[];
  /** The x label of each point, already written ("12 Jan"), without the year. */
  xLabels: readonly string[];
  /** The year of each point, only when the points cross a year: the axis writes it on the first label and where it changes ("29 Dec 2025", "5 Jan 2026"). */
  xYears?: readonly number[];
  /** The tooltip header of each point ("Week of 23 Mar"). */
  titles: readonly string[];
  /** A value-axis tick as text (the compact form, without the currency). */
  formatY: (n: number) => string;
  /** The currency text of the value axis ("UAH"): drawn once above the axis on its own 16 px row; no row without it. */
  yCaption?: string;
  /** Which ends are partial, and the tooltip note for each. */
  partial?: { first: boolean; last: boolean; lastCount?: number; firstNote?: string; lastNote?: string };
  /** The limit, what it is called, and which side is bad. */
  threshold?: { value: number; label: string; bad: "above" | "below" };
  /** What the chart did with the data; pinned under the plot, only when given. */
  note?: DataNoteProps;
  /** Names the chart for assistive technology. */
  ariaLabel: string;
  /** A point whose crosshair and tooltip are shown at first, until the pointer or the keyboard moves (for stories and docs). */
  initialActive?: number;
  /** Play the first draw: the lines, with their dashed segment, are revealed left to right over `--motion-duration-chart`. The caller sets it only the first time the chart has data. */
  draw?: boolean;
};

const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const NO_PARTIAL = { first: false, last: false } as const;
/** How long the tooltip stays after the pointer leaves the plot before it fades out. */
const LEAVE_DELAY_MS = 100;
/** A fade that never ends (a hidden tab) clears the tooltip anyway after this long. */
const LEAVE_FALLBACK_MS = 500;

/** The body of a WidgetShell for a trend: 1 to 4 series over time, a partial first or last period, a hover tooltip, an optional threshold (which skips colour slot 2). */
export function LineChart(props: LineChartProps) {
  const { width, height, size = "6x4", labels = "none", xLabels, titles, formatY, threshold, note, ariaLabel } = props;
  const compact = size === "4x3";
  const series = props.series.slice(0, compact ? 1 : MAX_SERIES);
  const partial: NonNullable<LineChartProps["partial"]> = props.partial ?? NO_PARTIAL;
  const n = xLabels.length;
  const ends = labels === "end" && series.length > 1 && !compact;
  // with end labels, a legend line holds only the merged series (their marker cannot sit in SVG text)
  const legendSeries = labels === "legend" ? series : series.filter((s) => s.merged);
  const legend = ((labels === "legend" && series.length > 1) || (ends && legendSeries.length > 0)) && !compact;
  const showThreshold = threshold !== undefined;
  const slot = (k: number) => seriesSlot(k, showThreshold);

  const caption = props.yCaption ? props.yCaption : undefined;
  const plotH = height - (legend ? LEGEND_BLOCK : 0) - (caption ? CAPTION_BLOCK : 0) - (note ? NOTE_BLOCK : 0);
  const right = width - (ends ? END_NARROW : 0);
  const base = plotH - BASELINE_GAP;
  const all = series.flatMap((s) => s.values.filter((v): v is number => v !== null && Number.isFinite(v)));
  const scale = niceScale(Math.min(0, ...all), Math.max(0, ...all), compact ? 1 : 4);
  const tickTexts = scale.ticks.map((t) => formatY(t));
  const left = plotLeftFor(tickTexts);
  const yOf = (v: number) => PLOT_TOP + ((scale.max - v) / (scale.max - scale.min || 1)) * (base - PLOT_TOP);
  const xs = Array.from({ length: n }, (_, i) => xOf(i, n, left, right));
  const labelPlan = compact
    ? (n > 1 ? [0, n - 1] : n === 1 ? [0] : []).map((index, j, a) => ({ index, text: axisTexts(xLabels, props.xYears, a)[j]! }))
    : xAxisPlan(xLabels, props.xYears, left, right);
  const points = series.map((s) => s.values.map((v, i): Pt | null => (v === null || !Number.isFinite(v) ? null : { x: xs[i]!, y: yOf(v) })));
  const parts = points.map((pts) => segmentsOf(pts, partial));
  const hatchId = `pl-hatch-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;

  const [active, setActive] = useState<number | null>(props.initialActive ?? null);
  const pointerFocus = useRef(false);
  const plotRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  // until the card is measured: padding 16, header 14 and 4, rows of 16 with 4 between, and 18 per note
  const [card, setCard] = useState({ width: TOOLTIP_MIN_WIDTH, height: 34 + series.length * 20 - 4 + (partial.first || partial.last || threshold ? 18 : 0) });
  useLayoutEffect(() => {
    const el = cardRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0 && (r.width !== card.width || r.height !== card.height)) setCard({ width: r.width, height: r.height });
  });

  const rowsAt = (i: number) => series.map((s, k) => ({ name: s.name, series: slot(k), value: s.texts[i] ?? "", ...(showThreshold && breaches(s.values[i] ?? null, threshold) && { breach: true }) }));
  const notesAt = (i: number) => {
    const out: string[] = [];
    if (partial.first && i === 0 && partial.firstNote) out.push(partial.firstNote);
    if (i >= n - partialTail(partial) && partial.lastNote) out.push(partial.lastNote);
    if (showThreshold) {
      const names = series.filter((s) => breaches(s.values[i] ?? null, threshold)).map((s) => s.name);
      if (names.length) out.push(series.length === 1 ? breachNote(threshold.label, threshold.bad) : `${names.join(", ")} ${lowerFirst(breachNote(threshold.label, threshold.bad))}`);
    }
    return out;
  };
  const summary = (i: number) => `${titles[i] ?? ""}: ${series.map((s) => `${s.name} ${s.texts[i] ?? ""}`).join(", ")}${notesAt(i).length ? `. ${notesAt(i).join(". ")}` : ""}`;

  // Leaving: the pointer leaving the plot starts a 100 ms wait, a move cancels it; then the tooltip fades out and `active` is cleared at the end
  // of the fade (at once where nothing animates). Escape and blur skip the wait.
  const [leaving, setLeaving] = useState(false);
  const leaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearLeaveTimer = () => {
    if (leaveTimer.current !== null) clearTimeout(leaveTimer.current);
    leaveTimer.current = null;
  };
  const cancelLeave = () => {
    clearLeaveTimer();
    setLeaving(false);
  };
  // the first fade-in has played: a pointer coming back during the leaving fade must not replay it from 0
  const [settled, setSettled] = useState(false);
  const finishLeave = () => {
    setActive(null);
    setLeaving(false);
    setSettled(false);
  };
  useEffect(() => clearLeaveTimer, []);
  useLayoutEffect(() => {
    if (!leaving) return;
    if (!animates(cardRef.current)) return finishLeave();
    const t = setTimeout(finishLeave, LEAVE_FALLBACK_MS);
    return () => clearTimeout(t);
  }, [leaving]);
  // the side of the card at the last render: a change of side moves the card with no transition
  const lastSide = useRef<"right" | "left" | null>(null);

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    cancelLeave();
    const r = e.currentTarget.getBoundingClientRect();
    setActive(nearestIndex(e.clientX - r.left, n, left, right));
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    pointerFocus.current = false;
    if (n === 0) return;
    const at = active ?? 0;
    const to = e.key === "ArrowRight" ? Math.min(n - 1, at + 1) : e.key === "ArrowLeft" ? Math.max(0, at - 1) : e.key === "Home" ? 0 : e.key === "End" ? n - 1 : null;
    if (to !== null) {
      e.preventDefault();
      cancelLeave();
      setActive(to);
    } else if (e.key === "Escape" && active !== null) {
      e.stopPropagation();
      clearLeaveTimer();
      setLeaving(true);
    }
  };

  const crossX = active === null ? 0 : xs[active]!;
  const place =
    active === null
      ? null
      : placeTooltip({
          plot: { left, top: PLOT_TOP, width: right - left, height: base - PLOT_TOP },
          x: crossX,
          size: card,
          points: points.map((p) => p[active]).filter((p): p is Pt => p !== null),
          lines: points.map((pts) => pts.filter((p): p is Pt => p !== null)),
        });
  const flip = place !== null && lastSide.current !== null && lastSide.current !== place.side;
  useLayoutEffect(() => {
    lastSide.current = place?.side ?? null;
  });
  const endYs = ends ? endLabelYs(points.map((pts) => pts[n - 1]?.y ?? base), PLOT_TOP, base, END_LABEL_GAP) : [];
  const thresholdY = showThreshold ? yOf(threshold.value) : 0;

  return (
    <div className={props.draw ? "pl-lc pl-lc--draw" : "pl-lc"} style={{ width, height }}>
      {legend && (
        <ul className="pl-lc-legend">
          {series.map((s, k) => (labels === "legend" || s.merged ? <LegendItem key={k} name={s.name} series={slot(k)} {...(s.merged && { merged: s.merged })} /> : null))}
        </ul>
      )}
      {caption && (
        <div className="pl-lc__caption pl-t-axis" style={{ height: CAPTION_BLOCK, paddingLeft: Math.max(0, left - 8 - Math.max(0, ...tickTexts.map(textWidth))) }}>{caption}</div>
      )}
      <div
        ref={plotRef}
        className="pl-lc__plot"
        style={{ height: plotH }}
        role="group"
        aria-label={ariaLabel}
        tabIndex={0}
        onPointerMove={onPointerMove}
        data-leaving={leaving ? "true" : undefined}
        data-settled={settled ? "true" : undefined}
        onPointerLeave={() => {
          clearLeaveTimer();
          leaveTimer.current = setTimeout(() => {
            leaveTimer.current = null;
            setLeaving(true);
          }, LEAVE_DELAY_MS);
        }}
        onAnimationEnd={(e: AnimationEvent<HTMLDivElement>) => {
          if (leaving && e.animationName === "pl-out-fade") finishLeave();
          else if (!leaving && e.animationName === "pl-in-fade") setSettled(true);
        }}
        onPointerDown={() => {
          pointerFocus.current = true;
        }}
        onFocus={() => {
          if (!pointerFocus.current && n > 0) {
            cancelLeave();
            setActive((a) => a ?? 0);
          }
        }}
        onBlur={() => {
          pointerFocus.current = false;
          clearLeaveTimer();
          if (active !== null) setLeaving(true);
        }}
        onKeyDown={onKeyDown}
      >
        <svg className="pl-lc__svg" width={width} height={plotH} aria-hidden="true" focusable="false">
          {showThreshold && (
            <defs>
              <pattern id={hatchId} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <line x1="0.5" y1="0" x2="0.5" y2="5" className="pl-lc__hatch" />
              </pattern>
            </defs>
          )}
          {scale.ticks.map((t, i) => (
            <g key={t}>
              {t !== 0 && <line x1={left} x2={right} y1={yOf(t)} y2={yOf(t)} className="pl-lc__grid" />}
              <text x={left - 8} y={yOf(t)} textAnchor="end" dominantBaseline="central" className="pl-lc__tick pl-t-axis">{tickTexts[i]}</text>
            </g>
          ))}
          <line x1={left} x2={right} y1={yOf(0)} y2={yOf(0)} className="pl-lc__base" />
          {showThreshold && (
            <g data-testid="chart-threshold">
              {(() => {
                const top = threshold.bad === "above" ? PLOT_TOP : thresholdY;
                const h = threshold.bad === "above" ? thresholdY - PLOT_TOP : base - thresholdY;
                return (
                  <>
                    <rect x={left} y={top} width={right - left} height={Math.max(0, h)} className="pl-lc__wash" />
                    <rect x={left} y={top} width={right - left} height={Math.max(0, h)} fill={`url(#${hatchId})`} />
                    <line x1={left} x2={right} y1={thresholdY} y2={thresholdY} className="pl-lc__threshold-line" />
                    <text x={left + 6} y={thresholdY - 16} dominantBaseline="hanging" className="pl-lc__threshold-label pl-t-axis">{threshold.label}</text>
                  </>
                );
              })()}
            </g>
          )}
          {parts.map((p, k) => (
            <g key={k} className="pl-lc__series" style={seriesVar(slot(k))} data-series={slot(k)}>
              {p.solid.map((run, j) => (
                <polyline key={j} points={run.map((q) => `${q.x},${q.y}`).join(" ")} className="pl-lc__line" />
              ))}
              {p.dashed.map(([a, b], j) => (
                <line key={j} x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="pl-lc__line pl-lc__line--partial" />
              ))}
              {showThreshold &&
                points[k]!.map((q, i) =>
                  q && breaches(series[k]!.values[i] ?? null, threshold) && !(partial.first && i === 0) && !(i >= n - partialTail(partial)) ? (
                    <circle key={i} cx={q.x} cy={q.y} r={5.5} className="pl-lc__breach" />
                  ) : null,
                )}
              {p.hollow.map((q, j) => (
                <circle key={j} cx={q.x} cy={q.y} r={3} className="pl-lc__hollow" />
              ))}
            </g>
          ))}
          {labelPlan.map(({ index: i, text }) => (
            <text
              key={i}
              x={i === 0 ? left : i === n - 1 ? right : xs[i]}
              y={base + 6}
              textAnchor={i === 0 ? "start" : i === n - 1 ? "end" : "middle"}
              dominantBaseline="hanging"
              className="pl-lc__tick pl-t-axis"
            >
              {text}
            </text>
          ))}
          {active !== null && (
            <g className="pl-lc__hover">
              <line x1={0} x2={0} y1={PLOT_TOP} y2={base} className="pl-lc__crosshair" data-testid="chart-crosshair" style={{ transform: `translateX(${crossX}px)` }} />
              {points.map((pts, k) => {
                const q = pts[active];
                return q ? <circle key={k} cx={q.x} cy={q.y} r={5} className="pl-lc__point" style={seriesVar(slot(k))} /> : null;
              })}
            </g>
          )}
        </svg>
        {ends &&
          series.map((s, k) => (
            <div key={k}>
              <span className="pl-lc__end-tick" style={{ ...seriesVar(slot(k)), left: right + 6, top: (points[k]![n - 1]?.y ?? base) - 1 }} aria-hidden="true" />
              <span className="pl-lc__end-label pl-t-axis" style={{ left: right + 16, top: endYs[k]! - 7 }}>{s.name}</span>
            </div>
          ))}
        {active !== null && place && (
          <div ref={cardRef} className="pl-lc__card" data-flip={flip ? "true" : undefined} style={{ transform: `translate(${place.left}px, ${place.top}px)` }}>
            <ChartTooltip title={titles[active] ?? ""} rows={rowsAt(active)} notes={notesAt(active)} />
          </div>
        )}
        <div className="pl-lc__sr" aria-live="polite">{active !== null ? summary(active) : ""}</div>
        <div className="pl-lc__sr-box">
        <table className="pl-lc__sr">
          <caption>{ariaLabel}</caption>
          <thead>
            <tr>
              <th scope="col" />
              {series.map((s, k) => (
                <th key={k} scope="col">{s.name}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {xLabels.map((l, i) => (
              <tr key={i}>
                <th scope="row">{titles[i] ?? l}</th>
                {series.map((s, k) => (
                  <td key={k}>{s.texts[i] ?? ""}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      </div>
      {note && (
        <div className="pl-lc__note">
          <DataNote {...note} />
        </div>
      )}
    </div>
  );
}


