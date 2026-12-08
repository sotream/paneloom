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
export type Rec = { found: boolean; op: number; tx: number; ty: number; x: number; y: number; w: number; h: number; mask: number | null; shown: boolean; id: number; fs: number; foc: boolean; moving: boolean; val: string; ph: string; text?: string };
export type Frame = { t: number; r: Record<string, Rec[]> };

export async function install(page: Any, defs: Record<string, Def>, armOn: string = "keydown"): Promise<void> {
  await page.evaluate(
    ([d, arm]: [Record<string, Def>, string]) => {
      const S: Any = ((window as Any).__S = { t0: null, frames: [], defs: d, stop: false });
      // "anim:<text>": time zero is the start of the first script animation on an element containing the text
      if (!arm.startsWith("anim:")) document.addEventListener(arm, () => { if (S.t0 === null) S.t0 = performance.now(); }, true);
      const armAnim = (): void => {
        for (const a of document.getAnimations() as Any[]) {
          const el = a.effect?.target as Element | undefined;
          if (a.constructor.name === "Animation" && el && (el.textContent ?? "").includes(arm.slice(5))) { S.t0 = a.startTime ?? performance.now() - (a.currentTime ?? 0); return; }
        }
      };
      const find = (def: Any): Element[] => {
        if (def.css) return [...document.querySelectorAll(def.css)];
        const re = def.re ? new RegExp(def.re) : null;
        const ok = (e: Element) => (re ? re.test(e.textContent ?? "") : (e.textContent ?? "").includes(def.text));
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
        let op = 1, tx = 0, ty = 0;
        for (let n: Element | null = e; n && n !== document.documentElement; n = n.parentElement) {
          const c = getComputedStyle(n);
          op *= Number(c.opacity);
          if (c.transform && c.transform !== "none") { const m = new DOMMatrix(c.transform); tx += m.m41; ty += m.m42; }
        }
        // a running animation of the element or an ancestor that changes where or how big it is
        const GEO = /^(transform|translate|scale|width|height|top|left|right|bottom|margin|padding|inset|maxHeight|maxWidth)/;
        let moving = false;
        for (let a: Element | null = e; a && !moving; a = a.parentElement)
          for (const an of a.getAnimations() as Any[]) {
            if (an.playState === "finished" || an.playState === "idle" || !an.effect) continue;
            if ((an.effect.getKeyframes() as Any[]).some((k) => Object.keys(k).some((p) => GEO.test(p)))) { moving = true; break; }
          }
        let mask: number | null = null;
        let n: Element | null = e;
        for (let i = 0; i < 4 && n; i++, n = n.parentElement) {
          const c = getComputedStyle(n) as Any;
          const img = c.maskImage || c.webkitMaskImage;
          if (img && img !== "none") { mask = parseFloat(String(c.maskPosition || c.webkitMaskPosition).split(" ")[0] ?? ""); break; }
        }
        let r = e.getBoundingClientRect();
        const own = [...e.childNodes].find((c) => c.nodeType === 3 && (c.textContent ?? "").trim() !== "");
        if (own) { const g = document.createRange(); g.selectNodeContents(own); const q = g.getBoundingClientRect(); if (q.width > 0) r = q; }
        const cs = getComputedStyle(e);
        if (!ids.has(e)) ids.set(e, nextId++);
        const inp = e as HTMLTextAreaElement;
        return { found: true, id: ids.get(e)!, op, tx, ty, x: r.x, y: r.y, w: r.width, h: r.height, mask, fs: parseFloat(cs.fontSize), foc: e === document.activeElement, moving, val: typeof inp.value === "string" ? inp.value : "", ph: inp.placeholder ?? "", shown: r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none", text: (e.textContent ?? "").slice(0, 80) };
      };
      const loop = (ts: number) => {
        if (S.t0 === null && arm.startsWith("anim:")) armAnim();
        const r: Record<string, Any> = {};
        for (const [k, def] of Object.entries(S.defs)) {
          const els = find(def);
          r[k] = els.length ? els.map(rec) : [{ found: false, id: 0, fs: 0, foc: false, moving: false, val: "", ph: "", op: 0, tx: 0, ty: 0, x: 0, y: 0, w: 0, h: 0, mask: null, shown: false }];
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
  const raw = await page.evaluate(() => { const S = (window as Any).__S; S.stop = true; return { t0: S.t0, frames: S.frames }; });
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
export const rec = (frames: Frame[], k: string, t: number, tol?: number): Rec => at(frames, t, tol).r[k]![0]!;
export const within = (frames: Frame[], a: number, b: number): Frame[] => frames.filter((f) => f.t >= a && f.t <= b);
/** Time zero of the sampler in the page clock, for matching entries of the page's own logs. */
export const zero = (page: Any): Promise<number> => page.evaluate(() => (window as Any).__S.t0);

/** The first frame at or after `t` ms. */
export function from(frames: Frame[], t: number): Frame {
  const f = frames.find((x) => x.t >= t);
  if (!f) throw new Error(`no frame from ${t} ms`);
  return f;
}
/** The text of a mask position: 100 hidden, 0 or none drawn. A null (mask removed) is a finished draw. */
export const drawn = (m: number | null): number => m ?? 0;
