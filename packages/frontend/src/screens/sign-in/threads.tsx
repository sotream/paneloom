import { ACCENT_WIDTH, ART_HEIGHT, CROSS_OPACITY, DOT_RADIUS, LONGITUDINAL_COUNT, THREADS_SEED, THREAD_OPACITY_MAX, THREAD_OPACITY_MIN, THREAD_WIDTH } from "./constants.js";

/** A small seeded generator (mulberry32): the same seed gives the same numbers on every machine. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type Thread = { d: string; straight: string; series: 1 | 2 | 3 | 4 | 5 | 6; opacity: number };
export type Loom = {
  /** The right end of every thread: the card's left edge plus the cut. */
  end: number;
  warp: Thread[];
  accent: { d: string; straight: string };
  /** The x of each cross thread; they run from `weftTop` down `weftHeight`. */
  weft: number[];
  weftTop: number;
  weftHeight: number;
  dot: { x: number; y: number };
};

const r = (n: number) => Math.round(n * 100) / 100;
/** The slot of the accent thread among the 41 end rows (the 24th, y 375). */
const ACCENT_SLOT = 24;
const ROW_FIRST = 168;
const ROW_STEP = 9;
const WEFT_COUNT = 29;
const WEFT_STEP = 12;

/**
 * The picture: 40 longitudinal threads that start in disorder at the left (x -20) and end on an even row each at `end`, one accent thread among them, and cross threads
 * over the last stretch. `end` is the card's real left edge plus the cut (846 for the designer's 816 card edge). The picture has the box 0..end by 0..ART_HEIGHT.
 */
export function makeLoom(end: number, seed = THREADS_SEED): Loom {
  const rnd = seeded(seed);
  const between = (a: number, b: number) => a + (b - a) * rnd();
  // the flat part begins this far from the end (the designer's 496 of 846)
  const flatFrom = end - 350;
  const rowY = (slot: number) => ROW_FIRST + ROW_STEP * (slot - 1);
  const warp: Thread[] = [];
  let slot = 0;
  for (let i = 0; i < LONGITUDINAL_COUNT; i++) {
    slot += 1;
    if (slot === ACCENT_SLOT) slot += 1;
    const ye = rowY(slot);
    const y0 = between(95, 520);
    const xm = between(130, 300);
    const ym = (y0 + ye) / 2 + between(-70, 70);
    const xe = flatFrom + between(-20, 20);
    const d = [
      `M-20 ${r(y0)}`,
      `C${r(between(30, 90))} ${r(y0 + between(-60, 60))} ${r(xm - 90)} ${r(ym + between(-40, 40))} ${r(xm)} ${r(ym)}`,
      `C${r(xm + 90)} ${r(ym + between(-40, 40))} ${r(xe - 130)} ${r(ye)} ${r(xe)} ${ye}`,
      `H${end}`,
    ].join(" ");
    warp.push({
      d,
      straight: `M-20 ${ye} H${end}`,
      series: ((i % 6) + 1) as Thread["series"],
      opacity: r(THREAD_OPACITY_MIN + (THREAD_OPACITY_MAX - THREAD_OPACITY_MIN) * rnd()),
    });
  }
  const ya = rowY(ACCENT_SLOT);
  const accent = { d: `M-20 499.2 C120 499 190 ${ya} 340 ${ya} H${end}`, straight: `M-20 ${ya} H${end}` };
  const weftX0 = end - 17.36 - WEFT_STEP * (WEFT_COUNT - 1);
  const weft = Array.from({ length: WEFT_COUNT }, (_, j) => r(weftX0 + WEFT_STEP * j));
  return { end, warp, accent, weft, weftTop: 154, weftHeight: 379, dot: { x: end - 98, y: ya } };
}

/** The threads as an SVG: a layer under the card, hidden from assistive technology, no focus, no request, no `style` attribute (classes and attributes only). */
export function Threads({ loom, scale = 1 }: { loom: Loom; scale?: number }) {
  return (
    <svg
      className="signin-threads"
      aria-hidden="true"
      focusable="false"
      viewBox={`0 0 ${loom.end} ${ART_HEIGHT}`}
      width={r(loom.end * scale)}
      height={r(ART_HEIGHT * scale)}
    >
      <g className="signin-threads__weft">
        {loom.weft.map((x) => (
          <line key={x} data-cross="" x1={x} x2={x} y1={loom.weftTop} y2={loom.weftTop + loom.weftHeight} strokeOpacity={CROSS_OPACITY} strokeWidth={THREAD_WIDTH} className="signin-thread signin-thread--cross" />
        ))}
      </g>
      <g data-layer="straight" className="signin-threads__straight">
        {loom.warp.map((t, i) => (
          <path key={i} d={t.straight} strokeOpacity={t.opacity} strokeWidth={THREAD_WIDTH} className={`signin-thread signin-thread--s${t.series}`} />
        ))}
        <path d={loom.accent.straight} strokeWidth={ACCENT_WIDTH} className="signin-thread signin-thread--accent" />
      </g>
      <g data-layer="tangled" className="signin-threads__tangled">
        {loom.warp.map((t, i) => (
          <path key={i} data-warp="" d={t.d} pathLength={1} strokeOpacity={t.opacity} strokeWidth={THREAD_WIDTH} className={`signin-thread signin-thread--s${t.series}`} />
        ))}
        <path data-accent="" d={loom.accent.d} pathLength={1} strokeWidth={ACCENT_WIDTH} className="signin-thread signin-thread--accent" />
      </g>
      <circle data-dot="" cx={loom.dot.x} cy={loom.dot.y} r={DOT_RADIUS} className="signin-dot" />
    </svg>
  );
}
