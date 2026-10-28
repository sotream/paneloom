/** Linear scale from `domain` to `range`; a flat domain maps to the middle of the range. */
export function scale(domain: [number, number], range: [number, number]): (v: number) => number {
  const [d0, d1] = domain;
  const [r0, r1] = range;
  if (d0 === d1) return () => (r0 + r1) / 2;
  return (v) => r0 + ((v - d0) / (d1 - d0)) * (r1 - r0);
}

/** Round ticks covering [min, max], at most `count` of them. */
export function niceTicks(min: number, max: number, count = 5): number[] {
  if (min === max) {
    if (min === 0) return [0, 1];
    max = min > 0 ? min * 2 : 0;
    min = min > 0 ? 0 : min * 2;
  }
  const raw = (max - min) / Math.max(1, count - 1);
  const mag = 10 ** Math.floor(Math.log10(raw));
  for (let decade = 0; decade < 4; decade++) {
    for (const f of [1, 2, 5]) {
      const step = f * mag * 10 ** decade;
      if (step < raw) continue;
      const start = Math.floor(min / step) * step;
      const end = Math.ceil(max / step) * step;
      const n = Math.round((end - start) / step);
      if (n + 1 > count) continue;
      return Array.from({ length: n + 1 }, (_, i) => Number((start + i * step).toPrecision(12)));
    }
  }
  return [min, max];
}

export interface Box {
  w: number;
  h: number;
}

/** One polyline (and its closed area) per series; points are evenly spaced along x, y runs up. Missing values are skipped. */
export function linePaths(
  series: (number | null)[][],
  box: Box,
  domain: [number, number],
): { points: string; area: string }[] {
  const y = scale(domain, [box.h, 0]);
  return series.map((values) => {
    const n = values.length;
    const x = (i: number) => (n === 1 ? box.w / 2 : (i / (n - 1)) * box.w);
    const pts = values.flatMap((v, i) => (v === null ? [] : [[x(i), y(v)] as const]));
    const first = pts[0];
    const last = pts[pts.length - 1];
    const base = y(Math.max(domain[0], Math.min(0, domain[1])));
    const area =
      first && last
        ? [`${first[0]},${base}`, ...pts.map(([px, py]) => `${px},${py}`), `${last[0]},${base}`].join(" ")
        : "";
    return { points: pts.map(([px, py]) => `${px},${py}`).join(" "), area };
  });
}

export interface BarRect {
  series: number;
  cat: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Bars for `values[series][category]`. Vertical bars grow up from the zero line, horizontal ones grow right.
 * Stacked bars add the series of one category up (non-negative values stack, negative ones hang below zero).
 */
export function barRects(
  values: number[][],
  box: Box,
  domain: [number, number],
  o: { horizontal?: boolean; stacked?: boolean } = {},
): BarRect[] {
  const cats = Math.max(0, ...values.map((s) => s.length));
  const bandLen = o.horizontal ? box.h : box.w;
  const valLen = o.horizontal ? box.w : box.h;
  const s = scale(domain, [0, valLen]);
  const zero = s(Math.max(domain[0], Math.min(0, domain[1])));
  const band = cats ? bandLen / cats : 0;
  const pad = band * 0.2;
  const groups = o.stacked ? 1 : values.length;
  const barW = groups ? (band - pad) / groups : 0;
  const out: BarRect[] = [];
  for (let c = 0; c < cats; c++) {
    let pos = 0;
    let neg = 0;
    values.forEach((vals, si) => {
      const v = vals[c] ?? 0;
      let from: number;
      let to: number;
      if (o.stacked) {
        if (v >= 0) [from, to, pos] = [pos, pos + v, pos + v];
        else [from, to, neg] = [neg, neg + v, neg + v];
      } else [from, to] = [0, v];
      const a = s(from);
      const b = s(to);
      const lo = Math.min(a, b) + (o.stacked ? 0 : zero - s(0));
      const len = Math.abs(b - a);
      const at = c * band + pad / 2 + (o.stacked ? 0 : si * barW);
      out.push(
        o.horizontal
          ? { series: si, cat: c, x: lo, y: at, w: len, h: barW }
          : { series: si, cat: c, x: at, y: valLen - lo - len, w: barW, h: len },
      );
    });
  }
  return out;
}
