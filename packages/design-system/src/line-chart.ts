/** Pure rules of the line chart: scale, label thinning, segments, tooltip placement, end labels, breaches. No React, no DOM. */

export const PLOT_LEFT = 40;
export const PLOT_TOP = 8;
export const BASELINE_GAP = 19;
export const LABEL_BOX = 64;
export const END_NARROW = 84;
export const LEGEND_BLOCK = 28; // a 20 px row and 8 px to the plot
export const CAPTION_BLOCK = 16; // the currency caption row
export const NOTE_BLOCK = 36; // 8 px and a 28 px DataNote
export const MAX_SERIES = 4;
export const END_LABEL_GAP = 16;
export const TOOLTIP_OFFSET = 8;
export const TOOLTIP_MIN_WIDTH = 200;

export type LineSize = "6x4" | "4x3";
export type Pt = { x: number; y: number };

const MANTISSAS = [1, 2, 2.5, 5, 10];

/**
 * Ticks for a value axis. Non-negative data start at 0 and end at the nearest round number not below the largest value (1, 2, 2.5 or 5
 * times a power of ten, so the scale never cuts the data). With `steps` of 1 (the small size) the ticks are 0 and that top; with more,
 * the top is split in four equal steps when the step is itself round (1, 2, 2.5 or 5 times a power of ten) and in five otherwise (a top of
 * 1, 2, 2.5, 5 times a power gives 4 × 0.25, 4 × 0.5, 5 × 0.5, 5 × 1). Data below 0 get the round step of the whole range and the ticks around 0.
 */
export function niceScale(min: number, max: number, steps: number): { ticks: number[]; min: number; max: number } {
  const lo = Number.isFinite(min) ? Math.min(0, min) : 0;
  const hi = Number.isFinite(max) ? Math.max(0, max) : 0;
  const round = (v: number) => Number(v.toPrecision(12));
  if (lo === 0) {
    const exp = Math.floor(Math.log10(hi || 1));
    let top = 0;
    for (const p of [exp, exp + 1]) for (const m of MANTISSAS) if (top === 0 && m * 10 ** p >= (hi || 1) - 1e-12) top = m * 10 ** p;
    const isRound = (v: number) => MANTISSAS.some((m) => Math.abs(v / 10 ** Math.floor(Math.log10(v)) - m) < 1e-9);
    const count = steps <= 1 ? 1 : isRound(top / 4) ? 4 : 5;
    return { ticks: Array.from({ length: count + 1 }, (_, i) => round((i * top) / count)), min: 0, max: round(top) };
  }
  const need = (hi - lo) / steps;
  const exp = Math.floor(Math.log10(need));
  let step = 0;
  for (const p of [exp, exp + 1]) for (const m of MANTISSAS) if (step === 0 && m * 10 ** p >= need - 1e-12) step = m * 10 ** p;
  const first = Math.floor(lo / step + 1e-12);
  const last = Math.ceil(hi / step - 1e-12);
  return { ticks: Array.from({ length: last - first + 1 }, (_, i) => round((first + i) * step)), min: round(first * step), max: round(last * step) };
}

/** X position of point `i` of `n`: the first at the plot's left edge, the last at its right edge, one point centred. */
export const xOf = (i: number, n: number, left: number, right: number): number => (n <= 1 ? (left + right) / 2 : left + ((right - left) * i) / (n - 1));

/** The index of the point nearest to `x`. */
export function nearestIndex(x: number, n: number, left: number, right: number): number {
  let best = 0;
  for (let i = 1; i < n; i++) if (Math.abs(xOf(i, n, left, right) - x) < Math.abs(xOf(best, n, left, right) - x)) best = i;
  return best;
}

/** About 6.5 px a character of the `axis` text (11 px, tabular figures): "12 Jan" is about 39 px, "29 Dec 2025" about 72 px. */
const CHAR_WIDTH = 6.5;
/** The estimated width of a label of the `axis` or `data` font. */
export const textWidth = (text: string): number => Math.ceil(text.length * CHAR_WIDTH);
/** The plot's left edge: 40 px, or 8 px plus the widest Y tick label. */
export const plotLeftFor = (ticks: readonly string[]): number => Math.max(PLOT_LEFT, 8 + Math.max(0, ...ticks.map(textWidth)));
/** The room a label needs: its estimated text width plus an 8 px gap, never less than the design's 64 px box. */
export const labelWidth = (text: string): number => Math.max(LABEL_BOX, Math.ceil(text.length * CHAR_WIDTH) + 8);

/**
 * The points whose x labels are drawn: the first (left-aligned at the plot's left edge), then every k-th (centred), the last
 * (right-aligned at the plot's right edge) always. k is the smallest step at which no two label boxes overlap; a box is the width of
 * its label (`widthsFor` gives the widths of a candidate set of points, see `labelWidth`), which includes an 8 px gap.
 */
function planBy(n: number, left: number, right: number, widthsFor: (picked: number[]) => number[]): number[] {
  if (n <= 1) return n === 1 ? [0] : [];
  const spans = (picked: number[]): [number, number][] => {
    const w = widthsFor(picked);
    return picked.map((i, j): [number, number] => (i === 0 ? [left, left + w[j]!] : i === n - 1 ? [right - w[j]!, right] : [xOf(i, n, left, right) - w[j]! / 2, xOf(i, n, left, right) + w[j]! / 2]));
  };
  const fits = (picked: number[]) => {
    const sp = spans(picked);
    return sp.every((x, j) => j === 0 || sp[j - 1]![1] <= x[0]);
  };
  for (let k = 1; k < n; k++) {
    const picked = [0];
    for (let i = k; i < n - 1; i += k) picked.push(i);
    picked.push(n - 1);
    if (fits(picked)) return picked;
    // a middle label that only touches the last box is dropped rather than thinning everything
    const lastLeft = spans(picked).at(-1)![0];
    const sp = spans(picked);
    const trimmed = picked.filter((_, j) => j === 0 || j === picked.length - 1 || sp[j]![1] <= lastLeft);
    if (fits(trimmed)) return trimmed;
  }
  const two = spans([0, n - 1]);
  return two[0]![1] <= two[1]![0] ? [0, n - 1] : [0];
}

export function xLabelPlan(n: number, left: number, right: number, widths: readonly number[] | number = LABEL_BOX): number[] {
  return planBy(n, left, right, (picked) => picked.map((i) => (typeof widths === "number" ? widths : (widths[i] ?? LABEL_BOX))));
}

/** The text of each picked label: the year goes on the first and on each one whose year differs from the previous picked label's. */
export function axisTexts(labels: readonly string[], years: readonly number[] | undefined, picked: readonly number[]): string[] {
  return picked.map((i, j) => (years && years[i] !== undefined && (j === 0 || years[i] !== years[picked[j - 1]!]) ? `${labels[i]} ${years[i]}` : (labels[i] ?? "")));
}

/** The labels drawn on the X axis: which points, and their text with the year only where it is needed (the box of a label with a year is wider). */
export function xAxisPlan(labels: readonly string[], years: readonly number[] | undefined, left: number, right: number): { index: number; text: string }[] {
  const picked = planBy(labels.length, left, right, (p) => axisTexts(labels, years, p).map(labelWidth));
  const texts = axisTexts(labels, years, picked);
  return picked.map((index, j) => ({ index, text: texts[j]! }));
}

export type Segments = { solid: Pt[][]; dashed: [Pt, Pt][]; hollow: Pt[] };

/** How many points at the end are partial. */
export const partialTail = (p: { last: boolean; lastCount?: number }): number => (p.last ? (p.lastCount ?? 1) : 0);

/**
 * The drawn parts of one series. A missing value (null) breaks the line. The segments into a partial end are dashed, its points are
 * hollow, no other point is drawn.
 */
export function segmentsOf(points: readonly (Pt | null)[], partial: { first: boolean; last: boolean; lastCount?: number }): Segments {
  const n = points.length;
  const out: Segments = { solid: [], dashed: [], hollow: [] };
  const tail = partialTail(partial);
  let run: Pt[] = [];
  const flush = () => {
    if (run.length > 1) out.solid.push(run);
    run = [];
  };
  for (let i = 0; i < n - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    if (!a || !b) {
      flush();
      continue;
    }
    if ((partial.first && i === 0) || i >= n - 1 - tail && tail > 0) {
      flush();
      out.dashed.push([a, b]);
      continue;
    }
    if (run.length === 0) run.push(a);
    run.push(b);
  }
  flush();
  if (partial.first && points[0]) out.hollow.push(points[0]);
  if (n > 1) for (let i = Math.max(partial.first ? 1 : 0, n - tail); i < n; i++) if (points[i]) out.hollow.push(points[i]!);
  return out;
}

/** The colour slot (`data-series-N`) of the series at `index`: a chart with a threshold skips slot 2 (ochre), so it uses 1, 3, 4, 5. */
export const seriesSlot = (index: number, hasThreshold: boolean): number => (hasThreshold && index >= 1 ? index + 2 : index + 1);

/** Whether a value is strictly on the bad side of the threshold. */
export const breaches = (value: number | null, threshold: { value: number; bad: "above" | "below" }): boolean =>
  value !== null && (threshold.bad === "above" ? value > threshold.value : value < threshold.value);

/** "Above target 24 h" from the label "Target 24 h". */
export const breachNote = (label: string, bad: "above" | "below"): string => `${bad === "above" ? "Above" : "Below"} ${label.charAt(0).toLowerCase()}${label.slice(1)}`;

/**
 * Vertical centres of the end labels, in the order of `ys`: sorted top to bottom, each at least `gap` below the one above; when the last
 * would pass `max` the block shifts back up (never above `min`).
 */
export function endLabelYs(ys: readonly number[], min: number, max: number, gap = END_LABEL_GAP): number[] {
  const order = ys.map((y, i) => i).sort((a, b) => ys[a]! - ys[b]! || a - b);
  const placed: number[] = [];
  for (const [j, idx] of order.entries()) placed[j] = j === 0 ? Math.max(min, ys[idx]!) : Math.max(ys[idx]!, placed[j - 1]! + gap);
  for (let j = placed.length - 1; j >= 0; j--) {
    const limit = j === placed.length - 1 ? max : placed[j + 1]! - gap;
    if (placed[j]! > limit) placed[j] = limit;
  }
  const out: number[] = [];
  order.forEach((idx, j) => (out[idx] = placed[j]!));
  return out;
}

export type Rect = { left: number; top: number; width: number; height: number };

const coveredBy = (r: Rect, lines: readonly (readonly Pt[])[]): number => {
  let hits = 0;
  for (const line of lines)
    for (let i = 0; i < line.length - 1; i++) {
      const a = line[i]!;
      const b = line[i + 1]!;
      const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 4));
      for (let s = 0; s <= steps; s++) {
        const x = a.x + ((b.x - a.x) * s) / steps;
        const y = a.y + ((b.y - a.y) * s) / steps;
        if (x >= r.left && x <= r.left + r.width && y >= r.top && y <= r.top + r.height) hits++;
      }
    }
  return hits;
};

const covers = (r: Rect, p: Pt, half = 6): boolean => p.x + half > r.left && p.x - half < r.left + r.width && p.y + half > r.top && p.y - half < r.top + r.height;

/**
 * Where the tooltip card goes: `offset` px from the crosshair, on the right or the left of it, at heights stepped by 8 px, inside the plot,
 * never over a hovered point. The candidate that covers the least of the lines wins; ties go to the right side, then to the top.
 * When none is free of the hovered points the one that covers the fewest is used; when none fits the plot the card is clamped into it.
 */
export function placeTooltip(args: { plot: Rect; x: number; size: { width: number; height: number }; points: readonly Pt[]; lines: readonly (readonly Pt[])[]; offset?: number }): Rect & { side: "right" | "left" } {
  const { plot, x, size, points, lines, offset = TOOLTIP_OFFSET } = args;
  const clampTop = (t: number) => Math.min(Math.max(t, plot.top), Math.max(plot.top, plot.top + plot.height - size.height));
  const best: { score: [number, number, number, number]; rect: Rect; side: "right" | "left" }[] = [];
  const sides: ("right" | "left")[] = ["right", "left"];
  for (const side of sides) {
    const left = side === "right" ? x + offset : x - offset - size.width;
    if (left < plot.left || left + size.width > plot.left + plot.width) continue;
    for (let top = plot.top; top + size.height <= plot.top + plot.height + 0.5; top += 8) {
      const rect = { left, top, width: size.width, height: size.height };
      const over = points.filter((p) => covers(rect, p)).length;
      best.push({ score: [over, coveredBy(rect, lines), side === "right" ? 0 : 1, top], rect, side });
    }
  }
  if (best.length === 0) {
    const side = x + offset + size.width <= plot.left + plot.width ? "right" : "left";
    const left = Math.min(Math.max(side === "right" ? x + offset : x - offset - size.width, plot.left), Math.max(plot.left, plot.left + plot.width - size.width));
    return { left, top: clampTop(plot.top), width: size.width, height: size.height, side };
  }
  best.sort((a, b) => a.score[0] - b.score[0] || a.score[1] - b.score[1] || a.score[2] - b.score[2] || a.score[3] - b.score[3]);
  return { ...best[0]!.rect, side: best[0]!.side };
}
