/** Pure rules of the KPI parts. No React, no DOM: the tests pin them with plain numbers. */

export type Polarity = "higher_is_better" | "lower_is_better" | "neutral";
export type DeltaChange = "favourable" | "unfavourable" | "neutral" | "none";
export type DeltaDirection = "up" | "down" | "flat";
export type DeltaResult = { change: DeltaChange; direction: DeltaDirection; text: string };

const FLAT_BELOW_PERCENT = 0.5;
const absolute = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });

function direct(change: number, polarity: Polarity, text: string): DeltaResult {
  const direction: DeltaDirection = change > 0 ? "up" : "down";
  if (polarity === "neutral") return { change: "neutral", direction, text };
  const good = (polarity === "higher_is_better") === change > 0;
  return { change: good ? "favourable" : "unfavourable", direction, text };
}

/**
 * The change against the previous period. No previous (missing, not a number) is `none`. A previous of 0
 * has no percentage, so the signed absolute change is shown with the optional `unit`. Otherwise
 * `(current - previous) / |previous|` as a percent with one decimal and a sign. A change under 0.5 % is
 * flat: `neutral`, the right arrow, still signed. Else the direction is up or down and the colour follows
 * the polarity (`neutral` is grey).
 */
export function computeDelta(current: number | undefined, previous: number | null | undefined, polarity: Polarity = "neutral", unit = ""): DeltaResult {
  if (current === undefined || previous === undefined || previous === null || !Number.isFinite(current) || !Number.isFinite(previous)) {
    return { change: "none", direction: "flat", text: "No comparison" };
  }
  if (previous === 0) {
    const diff = current - previous;
    if (diff === 0) return { change: "neutral", direction: "flat", text: `0${unit}` };
    return direct(diff, polarity, `${diff > 0 ? "+" : "-"}${absolute.format(Math.abs(diff))}${unit}`);
  }
  const percent = ((current - previous) / Math.abs(previous)) * 100;
  const rounded = Math.round(percent * 10) / 10;
  const text = rounded === 0 ? "0.0%" : `${rounded > 0 ? "+" : "-"}${Math.abs(rounded).toFixed(1)}%`;
  if (Math.abs(percent) < FLAT_BELOW_PERCENT) return { change: "neutral", direction: "flat", text };
  return direct(percent, polarity, text);
}

export type MeterResult = { state: "above" | "below"; fill: number; marker: number };

const clamp01 = (n: number) => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0);

/** Fill and marker as fractions of the track (0 to 1), and the result: above only when `current` is over `limit`. */
export function computeMeter(current: number, limit: number, max = 100): MeterResult {
  return { state: current > limit ? "above" : "below", fill: clamp01(current / max), marker: clamp01(limit / max) };
}

export type SparkPoint = { x: number; y: number };

/**
 * The line of a series in a 0 to 100 box. A `null` breaks the line: runs of present values become
 * segments, a run of one value draws no line. `last` is the last present value, for the end dot.
 * Fewer than two present values draw nothing.
 */
export function sparklineGeometry(values: readonly (number | null)[]): { segments: SparkPoint[][]; last: SparkPoint | null } {
  const present = values.filter((v): v is number => v !== null && Number.isFinite(v));
  if (present.length < 2) return { segments: [], last: null };
  const min = Math.min(...present);
  const max = Math.max(...present);
  const n = values.length;
  const point = (v: number, i: number): SparkPoint => ({
    x: (i / (n - 1)) * 100,
    y: max === min ? 50 : (1 - (v - min) / (max - min)) * 100,
  });
  const segments: SparkPoint[][] = [];
  let run: SparkPoint[] = [];
  let last: SparkPoint | null = null;
  values.forEach((v, i) => {
    if (v === null || !Number.isFinite(v)) {
      if (run.length >= 2) segments.push(run);
      run = [];
      return;
    }
    const p = point(v, i);
    run.push(p);
    last = p;
  });
  if (run.length >= 2) segments.push(run);
  return { segments, last };
}
