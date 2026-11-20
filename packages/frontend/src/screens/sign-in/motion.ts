import {
  ACCENT_MS, ACCENT_START, BASE_MS, CROSS_MS, CROSS_START_FIRST, CROSS_START_LAST, DOT_SCALE_FROM, DOT_START, EASE_ENTER, EASE_EXIT, EASE_STANDARD, FAST_MS,
  FORM_OPACITY_LAG, FORM_OPACITY_MS, FORM_RISE_PX, FORM_START, HEAD_OPACITY_LAG, HEAD_OPACITY_MS, HEAD_RISE_MS, HEAD_RISE_PX, HEAD_START, HEAD_STEP,
  RISE_MS, STAGGER_MS, STRAIGHTEN_MS, THREAD_DRAW_MAX, THREAD_DRAW_MIN, THREAD_START_FIRST, THREAD_START_LAST,
} from "./constants.js";

/** The motion tokens as the browser has them (the stylesheet is the source); the constants are only the fallback when a value cannot be read. */
function tokens(root: Element) {
  const cs = getComputedStyle(root);
  const text = (name: string, fallback: string) => cs.getPropertyValue(name).trim() || fallback;
  const ms = (name: string, fallback: number) => {
    const raw = text(name, "");
    const v = parseFloat(raw);
    // the token CSS may write a duration in seconds ("0.2s") or in milliseconds ("200ms")
    return Number.isFinite(v) ? (/\d\s*s$/.test(raw) && !/ms$/.test(raw) ? v * 1000 : v) : fallback;
  };
  return {
    fast: ms("--motion-duration-fast", FAST_MS),
    base: ms("--motion-duration-base", BASE_MS),
    stagger: ms("--motion-stagger", STAGGER_MS),
    enter: text("--motion-ease-enter", EASE_ENTER),
    exit: text("--motion-ease-exit", EASE_EXIT),
    standard: text("--motion-ease-standard", EASE_STANDARD),
  };
}

export const canAnimate = (el: Element) => typeof (el as Element & { animate?: unknown }).animate === "function";

const all = (root: Element, sel: string) => [...root.querySelectorAll<SVGElement | HTMLElement>(sel)];

/**
 * The entrance of the full view and of the compact view (the motion table of design.md). Every part is a Web Animations API animation with `fill: "both"`, so a part waits
 * in its first frame until its own start. Returns the animations (the tester reads their delays) and a promise for the end of all of them.
 * `compact`: only the form elements (the logo block first) move; the threads and the headline stay in their final frame.
 */
export function playEntrance(root: HTMLElement, compact: boolean): { animations: Animation[]; done: Promise<void> } {
  const t = tokens(root);
  const animations: Animation[] = [];
  const run = (el: Element, frames: Keyframe[], o: KeyframeAnimationOptions) => animations.push(el.animate(frames, { fill: "both", ...o }));
  const rise = (el: Element, delay: number, riseMs: number, lagMs: number, opacityMs: number, px: number) => {
    run(el, [{ transform: `translateY(${px}px)` }, { transform: "none" }], { delay, duration: riseMs, easing: t.enter });
    run(el, [{ opacity: 0 }, { opacity: 1 }], { delay: delay + lagMs, duration: opacityMs, easing: t.enter });
  };
  // the form: the logo block (compact) first, then each element, `stagger` apart
  all(root, "[data-form-item]").forEach((el, i) => rise(el, FORM_START + i * t.stagger, RISE_MS, FORM_OPACITY_LAG, FORM_OPACITY_MS, FORM_RISE_PX));
  if (!compact) {
    const warp = all(root, "[data-warp]");
    warp.forEach((el, i) => {
      const f = warp.length > 1 ? i / (warp.length - 1) : 0;
      // a fixed spread of the draw time over the threads (no random: the same every time)
      const dur = THREAD_DRAW_MIN + ((i * 7) % 5) * ((THREAD_DRAW_MAX - THREAD_DRAW_MIN) / 4);
      run(el, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { delay: THREAD_START_FIRST + f * (THREAD_START_LAST - THREAD_START_FIRST), duration: dur, easing: t.standard });
    });
    const cross = all(root, "[data-cross]");
    cross.forEach((el, i) => {
      const f = cross.length > 1 ? i / (cross.length - 1) : 0;
      run(el, [{ opacity: 0 }, { opacity: 1 }], { delay: CROSS_START_FIRST + f * (CROSS_START_LAST - CROSS_START_FIRST), duration: CROSS_MS, easing: t.standard });
    });
    all(root, "[data-accent]").forEach((el) => run(el, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { delay: ACCENT_START, duration: ACCENT_MS, easing: t.standard }));
    all(root, "[data-head]").forEach((el, i) => rise(el, HEAD_START + i * HEAD_STEP, HEAD_RISE_MS, HEAD_OPACITY_LAG, HEAD_OPACITY_MS, HEAD_RISE_PX));
    all(root, "[data-dot]").forEach((el) =>
      run(el, [{ opacity: 0, transform: `scale(${DOT_SCALE_FROM})` }, { opacity: 1, transform: "scale(1)" }], { delay: DOT_START, duration: t.base, easing: t.enter }),
    );
  }
  // when all are over, drop them: the CSS already holds the final state, and a finished animation would keep a computed transform on the element
  return {
    animations,
    done: Promise.all(animations.map((a) => a.finished.catch(() => undefined))).then(() => animations.forEach((a) => a.cancel?.())),
  };
}

/**
 * After a good token (full view): the form leaves over `fast` with `exit`, the threads straighten over about 1.1 s (the tangled layer fades out, the straight one in),
 * then the promise resolves. In the compact view the threads stay as they are.
 */
export function playLeave(root: HTMLElement, compact: boolean): Promise<void> {
  const t = tokens(root);
  const parts: Animation[] = [];
  for (const el of all(root, "[data-form]")) parts.push(el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: t.fast, easing: t.exit, fill: "forwards" }));
  const form = Promise.all(parts.map((a) => a.finished.catch(() => undefined)));
  if (compact) return form.then(() => undefined);
  const threads: Animation[] = [];
  for (const el of all(root, '[data-layer="tangled"], [data-accent], [data-dot]')) threads.push(el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: STRAIGHTEN_MS, easing: t.standard, fill: "forwards" }));
  for (const el of all(root, '[data-layer="straight"]')) threads.push(el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: STRAIGHTEN_MS, easing: t.standard, fill: "forwards" }));
  return Promise.all([form, ...threads.map((a) => a.finished.catch(() => undefined))]).then(() => undefined);
}
