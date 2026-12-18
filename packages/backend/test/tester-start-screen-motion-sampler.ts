/*
 * Black-box frame sampler for the motion tests of start-screen-motion (issue #869). Written by the tester from the specs only.
 * `install` puts a requestAnimationFrame loop in the page; every frame it records, for each named target, the effective opacity
 * (product over the ancestors), the summed translation of the ancestors' transforms, the bounding box and the mask position of
 * the element or its nearest ancestor with a mask. Time zero is the capture-phase keydown or click that sends, or the start of a script animation (`anim:<text>`).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

/** A target is a CSS selector, or text: the deepest elements whose text contains it (`re` for a regular expression). */
export type Def = { css?: string; text?: string; re?: string };
export type Rec = {
  found: boolean;
  op: number;
  tx: number;
  ty: number;
  x: number;
  y: number;
  w: number;
  h: number;
  mask: number | null;
  shown: boolean;
  id: number;
  fs: number;
  foc: boolean;
  moving: boolean;
  fading: boolean;
  val: string;
  ph: string;
  text?: string;
};
export type Frame = { t: number; r: Record<string, Rec[]> };

export async function install(
  page: Any,
  defs: Record<string, Def>,
  armOn: string = "keydown",
): Promise<void> {
  await page.evaluate(
    ([d, arm]: [Record<string, Def>, string]) => {
      const S: Any = ((window as Any).__S = {
        t0: null,
        seen: null,
        frames: [],
        defs: d,
        stop: false,
      });
      // "anim:<text>": time zero is the start of the first script animation on an element containing the text
      if (!arm.startsWith("anim:"))
        document.addEventListener(
          arm,
          () => {
            if (S.t0 === null) S.t0 = S.seen = performance.now();
          },
          true,
        );
      const armAnim = (): void => {
        for (const a of document.getAnimations() as Any[]) {
          const el = a.effect?.target as Element | undefined;
          if (
            a.constructor.name === "Animation" &&
            el &&
            (el.textContent ?? "").includes(arm.slice(5))
          ) {
            // A pending animation has no start time yet: it starts at the next frame the browser draws, up to a frame (more under load) after
            // the moment it is first seen. Time zero is its real start, so wait for it.
            S.seen ??= performance.now();
            if (a.startTime === null) return;
            S.t0 = a.startTime;
            return;
          }
        }
      };
      const find = (def: Any): Element[] => {
        if (def.css) return [...document.querySelectorAll(def.css)];
        const re = def.re ? new RegExp(def.re) : null;
        const ok = (e: Element) =>
          re ? re.test(e.textContent ?? "") : (e.textContent ?? "").includes(def.text);
        const out: Element[] = [];
        for (const e of document.body.querySelectorAll("*")) {
          if (e.tagName === "SCRIPT" || e.tagName === "STYLE" || !ok(e)) continue;
          if ([...e.children].some((c) => ok(c))) continue;
          out.push(e);
        }
        return out;
      };
      const ids = new WeakMap<Element, number>();
      let nextId = 1;
      const rec = (e: Element) => {
        let op = 1,
          tx = 0,
          ty = 0;
        for (let n: Element | null = e; n && n !== document.documentElement; n = n.parentElement) {
          const c = getComputedStyle(n);
          op *= Number(c.opacity);
          if (c.transform && c.transform !== "none") {
            const m = new DOMMatrix(c.transform);
            tx += m.m41;
            ty += m.m42;
          }
        }
        // a running animation (script, CSS animation or transition) that changes where or how big the element is: its own or an ancestor's, or one
        // in the subtree of its three nearest ancestors (a sibling that grows pushes it: the source line under the answer opens by grid rows)
        const GEO =
          /^(transform|translate|scale|width|height|top|left|right|bottom|margin|padding|inset|maxHeight|maxWidth|gridTemplate)/;
        let moving = false;
        let up = 0;
        for (let a: Element | null = e; a && !moving; a = a.parentElement, up++)
          for (const an of a.getAnimations({ subtree: up > 0 && up <= 3 }) as Any[]) {
            if (an.playState === "finished" || an.playState === "idle" || !an.effect) continue;
            if (
              (an.effect.getKeyframes() as Any[]).some((k) =>
                Object.keys(k).some((p) => GEO.test(p)),
              )
            ) {
              moving = true;
              break;
            }
          }
        // a running opacity animation of the element or an ancestor: content fading in or out is not a pop
        let fading = false;
        for (let a: Element | null = e; a && !fading; a = a.parentElement)
          for (const an of a.getAnimations() as Any[]) {
            if (an.playState !== "running" || !an.effect) continue;
            if (
              (an.effect.getKeyframes() as Any[]).some((k) => Object.keys(k).includes("opacity"))
            ) {
              fading = true;
              break;
            }
          }
        let mask: number | null = null;
        let n: Element | null = e;
        for (let i = 0; i < 4 && n; i++, n = n.parentElement) {
          const c = getComputedStyle(n) as Any;
          const img = c.maskImage || c.webkitMaskImage;
          if (img && img !== "none") {
            mask = parseFloat(String(c.maskPosition || c.webkitMaskPosition).split(" ")[0] ?? "");
            break;
          }
        }
        let r = e.getBoundingClientRect();
        const own = [...e.childNodes].find(
          (c) => c.nodeType === 3 && (c.textContent ?? "").trim() !== "",
        );
        if (own) {
          const g = document.createRange();
          g.selectNodeContents(own);
          const q = g.getBoundingClientRect();
          if (q.width > 0) r = q;
        }
        const cs = getComputedStyle(e);
        if (!ids.has(e)) ids.set(e, nextId++);
        const inp = e as HTMLTextAreaElement;
        return {
          found: true,
          id: ids.get(e)!,
          op,
          tx,
          ty,
          x: r.x,
          y: r.y,
          w: r.width,
          h: r.height,
          mask,
          fs: parseFloat(cs.fontSize),
          foc: e === document.activeElement,
          moving,
          fading,
          val: typeof inp.value === "string" ? inp.value : "",
          ph: inp.placeholder ?? "",
          shown: r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none",
          text: (e.textContent ?? "").slice(0, 80),
        };
      };
      const loop = (ts: number) => {
        if (S.t0 === null && arm.startsWith("anim:")) armAnim();
        const r: Record<string, Any> = {};
        for (const [k, def] of Object.entries(S.defs)) {
          const els = find(def);
          r[k] = els.length
            ? els.map(rec)
            : [
                {
                  found: false,
                  id: 0,
                  fs: 0,
                  foc: false,
                  moving: false,
                  fading: false,
                  val: "",
                  ph: "",
                  op: 0,
                  tx: 0,
                  ty: 0,
                  x: 0,
                  y: 0,
                  w: 0,
                  h: 0,
                  mask: null,
                  shown: false,
                },
              ];
        }
        S.frames.push({ ts, r });
        if (!S.stop) requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    },
    [defs, armOn] as [Record<string, Def>, string],
  );
}

/** Stops the sampler and returns the frames, times in ms from the send (frames before the send have negative times). */
export async function collect(page: Any): Promise<Frame[]> {
  const raw = await page.evaluate(() => {
    const S = (window as Any).__S;
    S.stop = true;
    return { t0: S.t0, frames: S.frames };
  });
  if (raw.t0 === null) throw new Error("the sampler was never armed: no send happened");
  return raw.frames.map((f: Any) => ({ t: f.ts - raw.t0, r: f.r }));
}

/** The frame nearest to `t` ms, or throws when none is within the tolerance (one frame at 60 Hz plus a little). */
export function at(frames: Frame[], t: number, tol = 34): Frame {
  let best: Frame | undefined;
  for (const f of frames) if (!best || Math.abs(f.t - t) < Math.abs(best.t - t)) best = f;
  if (!best || Math.abs(best.t - t) > tol) throw new Error(`no frame within ${tol} ms of ${t}`);
  return best;
}
/** The first record of a target at a time (the first of a list when the target matches several elements). */
export const rec = (frames: Frame[], k: string, t: number, tol?: number): Rec =>
  at(frames, t, tol).r[k]![0]!;
export const within = (frames: Frame[], a: number, b: number): Frame[] =>
  frames.filter((f) => f.t >= a && f.t <= b);
/** Time zero of the sampler in the page clock, for matching entries of the page's own logs: for a script animation the moment the sampler first saw it (a frame before its real start, which is the time zero of the frames). */
export const zero = (page: Any): Promise<number> =>
  page.evaluate(() => (window as Any).__S.seen ?? (window as Any).__S.t0);

/** The first frame at or after `t` ms. */
export function from(frames: Frame[], t: number): Frame {
  const f = frames.find((x) => x.t >= t);
  if (!f) throw new Error(`no frame from ${t} ms`);
  return f;
}
/** The text of a mask position: 100 hidden, 0 or none drawn. A null (mask removed) is a finished draw. */
export const drawn = (m: number | null): number => m ?? 0;

/** Frames further apart than this are a stall, not consecutive frames (3 frames at 60 Hz). */
export const MAX_GAP_MS = 50;
/**
 * Single-frame steps of the named targets between two times, outside a running animation of the element or an ancestor that
 * changes its place or size ("continuous animation"; its smoothness is checked by the samples of the timeline tests):
 * (1) one element visible in two frames in a row whose visual place moved more than 2 px;
 * (2) an element that becomes visible at once at opacity 0.5 or more, or leaves at once from it (unless it or an ancestor has a running
 *     opacity animation: under reduced motion content fades over 120 ms, and a frame gap can land the first sample past 0.5), with no other visible element
 *     of the target at the same place (within 3 px) to take over or to have been under it (a hand-off with no visible change);
 * (3) an element whose opacity changes by more than 0.55 in one frame.
 * Two frames more than MAX_GAP_MS apart (a stalled main thread: the compositor ran the animations in the gap) are not consecutive frames and are not compared.
 */
export function jumps(
  frames: Frame[],
  keys: string[],
  lo = -Infinity,
  hi = Infinity,
  VW = 1440,
  VH = 900,
): string[] {
  // a fully masked element (mask position 100: the heading and line text are hidden by mask-position, not by opacity) is not visible
  const vis = (r: Rec) =>
    r.found &&
    r.shown &&
    (r.mask ?? 0) < 99 &&
    r.op > 0.05 &&
    r.x + r.w > 0 &&
    r.y + r.h > 0 &&
    r.x < VW &&
    r.y < VH;
  // partly drawn by a mask animation: appearing or leaving through the mask is the animation, not a pop
  const revealing = (r: Rec) => r.mask !== null && r.mask > 0 && r.mask < 99;
  const num = (n: number, d = 1) => Number(n.toFixed(d));
  const out: string[] = [];
  const near = (a: Rec, b: Rec) => Math.abs(a.x - b.x) <= 3 && Math.abs(a.y - b.y) <= 3;
  for (const k of keys)
    for (let i = 1; i < frames.length; i++) {
      const a = frames[i - 1]!;
      const b = frames[i]!;
      if (b.t < lo || b.t > hi || b.t - a.t > MAX_GAP_MS) continue;
      const A = a.r[k]!.filter(vis);
      const B = b.r[k]!.filter(vis);
      const inA = new Map(A.map((r) => [r.id, r]));
      const inB = new Map(B.map((r) => [r.id, r]));
      for (const r of B) {
        const p = inA.get(r.id);
        if (p) {
          const dx = r.x - p.x;
          const dy = r.y - p.y;
          if (Math.hypot(dx, dy) > 2 && !r.moving && !p.moving)
            out.push(`${k}#${r.id} stepped ${num(dx)},${num(dy)} at ${num(b.t, 0)} ms (${r.text})`);
          if (Math.abs(r.op - p.op) > 0.55)
            out.push(
              `${k}#${r.id} flashed ${num(p.op, 2)} -> ${num(r.op, 2)} at ${num(b.t, 0)} ms (${r.text})`,
            );
        } else if (
          r.op >= 0.5 &&
          !r.moving &&
          !r.fading &&
          !revealing(r) &&
          !A.some((q) => q.id !== r.id && near(q, r) && q.op >= r.op * 0.5)
        )
          out.push(
            `${k}#${r.id} pops in at ${num(b.t, 0)} ms, op ${num(r.op, 2)} at ${num(r.x, 0)},${num(r.y, 0)} (${r.text})`,
          );
      }
      for (const p of A)
        if (
          !inB.has(p.id) &&
          p.op >= 0.5 &&
          !p.moving &&
          !p.fading &&
          !revealing(p) &&
          !B.some((r) => r.id !== p.id && near(p, r) && r.op >= p.op * 0.5)
        )
          out.push(
            `${k}#${p.id} vanishes at ${num(b.t, 0)} ms, op ${num(p.op, 2)} at ${num(p.x, 0)},${num(p.y, 0)} (${p.text})`,
          );
    }
  return out;
}
