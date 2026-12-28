/** What the design-system line chart needs, from a widget and its run result. Pure: no React, no DOM. */
import type { Widget } from "@paneloom/catalog";
import { MONTH_SHORT as MONTHS, formatBucketDate } from "@paneloom/catalog/date-format";
import { aliasName } from "@paneloom/catalog/reading";
import { MAX_SERIES, type LineSeriesData, type LineSize } from "@paneloom/design-system";
import type { RunResult } from "../types.js";
import { categoryText, formatCompact, formatValue, type NumberFormat } from "../charts/format.js";

type Line = Extract<Widget, { component: "LineChart" }>;

const ISO = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}))?/;

/** A body this wide (px) has room for end labels; narrower shows a legend. */
export const END_LABELS_MIN_WIDTH = 560;
/** A widget this many rows high or less is the 4x3 layout of the design: one series. */
export const SMALL_MAX_ROWS = 3;
/** A body shorter than this (px) cannot hold two or more rows of ticks whatever the layout. */
export const MIN_BODY_HEIGHT = 110;

/**
 * How the chart names its series and how many it draws. The small size is the designer's 4x3 layout: a widget of at most three rows
 * (the real body of a 6x4 widget is shorter than the design's 252 px, because the shell, the toggle and the notes take space, so the
 * height alone cannot tell); a body too short for the ticks is small too.
 */
export function labelsFor(width: number, height: number, series: number, rows: number): { size: LineSize; labels: "none" | "legend" | "end"; shown: number } {
  if (rows <= SMALL_MAX_ROWS || height < MIN_BODY_HEIGHT) return { size: "4x3", labels: "none", shown: 1 };
  const shown = Math.min(series, MAX_SERIES);
  if (shown < 2) return { size: "6x4", labels: "none", shown };
  return { size: "6x4", labels: width >= END_LABELS_MIN_WIDTH ? "end" : "legend", shown };
}

const parts = (s: string) => {
  const m = ISO.exec(s);
  return m ? { y: Number(m[1]), mo: Number(m[2]), d: Number(m[3]), h: m[4] } : null;
};

/** The year is written only when the shown dates cross a calendar year. */
const crossesYear = (isos: readonly string[]): boolean => new Set(isos.map((s) => parts(s)?.y).filter((y) => y !== undefined)).size > 1;

/** "12 Jan", "Jan", "Q1", "2026"; the year is added when the range crosses a year ("12 Jan 2026", "Jan 2026", "Q1 2026"). */
export function xLabel(iso: string, bucket: string | undefined, withYear: boolean): string {
  const p = parts(iso);
  if (!p) return iso;
  if (withYear) return formatBucketDate(iso, bucket === "hour" ? "day" : bucket);
  const year = "";
  if (bucket === "year") return String(p.y);
  if (bucket === "quarter") return `Q${Math.ceil(p.mo / 3)}${year}`;
  if (bucket === "month") return `${MONTHS[p.mo - 1]}${year}`;
  return `${p.d} ${MONTHS[p.mo - 1]}${year}`;
}

/** A tooltip header: "Week of 23 Mar", "23 Mar", "Mar 2026" (a month always has its year), "Q1 2026", "2026", "23 Mar, 14:00". */
export function titleOf(iso: string, bucket: string | undefined, withYear: boolean): string {
  const p = parts(iso);
  if (!p) return iso;
  if (bucket === "year") return String(p.y);
  if (bucket === "quarter") return `Q${Math.ceil(p.mo / 3)} ${p.y}`;
  if (bucket === "month") return `${MONTHS[p.mo - 1]} ${p.y}`;
  const day = `${p.d} ${MONTHS[p.mo - 1]}${withYear ? ` ${p.y}` : ""}`;
  if (bucket === "week") return `Week of ${day}`;
  if (bucket === "hour") return `${day}, ${p.h ?? "00"}:00`;
  return day;
}

/** A bucketed date in a chart's table view: the axis text with the year ("1 Dec 2025", a week by its start day, "Dec 2025", "Q4 2025", "2025"), an hour like the tooltip ("1 Dec 2025, 14:00"). */
export const bucketDate = (iso: string, bucket: string): string => formatBucketDate(iso, bucket);

/** The header of a column in a chart's table view: "Week of" for a week bucket, otherwise the readable name of the alias. */
export const chartColumnLabel = (widget: Pick<Widget, "component" | "props">, alias: string, bucket: string | undefined): string => (bucket === "week" ? "Week of" : aliasName(widget, alias));

/** The text of a dimension cell in a chart's table view: a bucketed ISO date as `bucketDate`, anything else as `categoryText`. */
export const chartDimensionText = (v: unknown, bucket: string | undefined, label?: string): string =>
  bucket && typeof v === "string" && parts(v) ? bucketDate(v, bucket) : categoryText(v, bucket, label);

/** "25 Mar" for a date of the result's facts (the year when the data crosses one). */
export const shortDate = (iso: string, withYear = false): string => xLabel(iso, "day", withYear);

export type LineModel = {
  series: LineSeriesData[];
  xLabels: string[];
  /** The year of each point when the range crosses a year (the chart writes it on the first label and where it changes); absent otherwise. */
  xYears?: number[];
  titles: string[];
  formatY: (n: number) => string;
  /** The currency code above the value axis; absent when the values are not currency or the source has no currency. */
  yCaption?: string;
  partial: { first: boolean; last: boolean; lastCount?: number; firstNote?: string; lastNote?: string };
  /** How many measure columns the result has (the chart draws at most four, one at the small size). */
  total: number;
  bucket: string | undefined;
};

/** The chart's data: every measure column as a series, the time dimension as the x labels, the values written like the rest of the app. */
export function lineModel(widget: Line, result: RunResult): LineModel {
  const dim = result.columns.find((c) => c.kind === "dimension") ?? result.columns[0];
  const measures = result.columns.filter((c) => c.kind === "measure" && c !== dim);
  const bucket = widget.query.dimensions.find((d) => d.alias === dim?.alias)?.bucket;
  const raw = result.rows.map((r) => (dim ? r[dim.alias] : undefined));
  const isos = raw.map((v) => (typeof v === "string" ? v : "")).filter((v) => parts(v) !== null);
  const withYear = crossesYear(isos);
  const label = (v: unknown, f: typeof xLabel) => (typeof v === "string" && parts(v) ? f(v, bucket, withYear) : categoryText(v, bucket, dim?.alias));
  const years = raw.every((v) => typeof v === "string" && parts(v)) ? raw.map((v) => parts(v as string)!.y) : undefined;
  const fmt = widget.props.yFormat as NumberFormat | undefined;
  const numbers = measures.map((m) => result.rows.map((r) => (r[m.alias] === null || r[m.alias] === undefined || !Number.isFinite(Number(r[m.alias])) ? null : Number(r[m.alias]))));
  const series = measures.map((m, k) => ({
    name: aliasName(widget, m.alias),
    values: numbers[k]!,
    texts: numbers[k]!.map((v) => (v === null ? "–" : formatValue(v, fmt, { currency: result.currency }))),
  }));
  const pb = result.partialBuckets;
  const word = bucket ?? "period";
  const date = (iso: string | undefined) => (iso === undefined ? undefined : shortDate(iso, withYear));
  const partial = {
    first: pb?.first === true,
    last: pb?.last === true,
    ...(pb?.lastCount !== undefined && { lastCount: pb.lastCount }),
    ...(pb?.first && { firstNote: `Partial ${word}${pb.from ? ` · data from ${date(pb.from)}` : ""}` }),
    ...(pb?.last && { lastNote: `Partial ${word}${pb.until ? ` · data until ${date(pb.until)}` : ""}` }),
  };
  const yCaption = fmt === "currency" && result.currency ? result.currency : undefined;
  return {
    series,
    // the year is not in the labels: the chart writes it on the first label and where it changes
    xLabels: raw.map((v) => (typeof v === "string" && parts(v) ? xLabel(v, bucket, false) : label(v, xLabel))),
    ...(withYear && bucket !== "year" && years && { xYears: years }),
    titles: raw.map((v) => label(v, titleOf)),
    formatY: (n) => formatCompact(n, fmt, { currency: result.currency, axis: true }),
    ...(yCaption && { yCaption }),
    partial,
    total: measures.length,
    bucket,
  };
}
