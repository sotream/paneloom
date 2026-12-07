/**
 * The two motions of the start screen (openspec `start-screen-motion`, designer issue #869): the switch to the dashboard layout on the first request, and the first source being
 * added (the data step becomes the field with ideas). Web Animations API with a FLIP measure; the durations and curves are the exported motion tokens, read from the stylesheet
 * (a value that cannot be read means no motion, never a literal). The numbers below are the designer's own times and distances, which have no token.
 *
 * Nothing is ever missing or doubled in a frame: what leaves is a clone ("ghost") laid over the page at the place it was, what arrives is the real element held in its first
 * frame by `fill: "both"` until its own start, and the swap from ghost to real element happens in one frame with the two identical.
 */

/** ms from the send. */
const PANEL_MS = 640;
const TRIGGER_OUT_MS = 160;
const LINE_DRAW_MS = 360;
const FIELD_START_MS = 80;
const PLACEHOLDER_AT_MS = 420;
const CAPTION_AT_MS = 460;
const WORKING_AT_MS = 720;
const PANEL_FROM_PX = -340;
const START_RISE_PX = 8;
/** The bubble sits this high above the field at LIFT_AT of the time and gets its fill there. */
const LIFT_AT = 0.22;
const LIFT_PX = 44;
/** The one-line text fades out and the wrapped text in, as fractions of the whole time. */
const ONE_LINE_OUT: [number, number] = [0.25, 0.5];
const WRAPPED_IN: [number, number] = [0.3, 0.6];
/** The first source: ms from the close of the dialog. */
const CARD_STAGGER_MS = 30;
const HEADING_FADE_MS = 160;
const IDEAS_AT_MS = 320;

type Tokens = { transition: number; base: number; fast: number; reveal: number; stagger: number; emphasized: string; exit: string; enter: string; revealEase: string };

/** The motion tokens as the browser has them; undefined when any cannot be read (then nothing moves). */
export function motionTokens(): Tokens | undefined {
  if (typeof document === "undefined" || typeof document.documentElement.animate !== "function") return undefined;
  const cs = getComputedStyle(document.documentElement);
  const text = (n: string) => cs.getPropertyValue(n).trim();
  const ms = (n: string) => {
    const raw = text(n);
    const v = parseFloat(raw);
    if (!Number.isFinite(v)) return NaN;
    return /ms$/.test(raw) ? v : /s$/.test(raw) ? v * 1000 : v;
  };
  const t = {
    transition: ms("--motion-duration-transition"),
    base: ms("--motion-duration-base"),
    fast: ms("--motion-duration-fast"),
    reveal: ms("--motion-duration-reveal"),
    stagger: ms("--motion-stagger"),
    emphasized: text("--motion-ease-emphasized"),
    exit: text("--motion-ease-exit"),
    enter: text("--motion-ease-enter"),
    revealEase: text("--motion-ease-reveal"),
  };
  const ok = Object.values(t).every((v) => (typeof v === "number" ? Number.isFinite(v) : v !== ""));
  return ok ? t : undefined;
}

export const reducedMotion = () => typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The progress of a `cubic-bezier(x1, y1, x2, y2)` curve at a fraction of the time (the keyframe offset where the curve is at that time). */
export function progressAt(curve: string, time: number): number {
  const m = /cubic-bezier\(\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*\)/.exec(curve);
  if (!m) return time;
  const [x1, y1, x2, y2] = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])];
  const at = (a: number, b: number, s: number) => 3 * a * s * (1 - s) ** 2 + 3 * b * s * s * (1 - s) + s ** 3;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (at(x1, x2, mid) < time) lo = mid;
    else hi = mid;
  }
  return at(y1, y2, (lo + hi) / 2);
}

const settle = (a: Animation) => a.finished.then(() => undefined, () => undefined);
const px = (n: number) => `${n}px`;
const frame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));

/** Runs an animation held in its first frame until its start and in its last after its end. */
function run(el: Element, keyframes: Keyframe[], o: KeyframeAnimationOptions): Animation {
  return el.animate(keyframes, { fill: "both", ...o });
}

/** Small text is drawn in, left to right with a soft edge (the `pl-draw` mask); the mask goes when the draw is over. */
export function drawIn(el: HTMLElement, t: Tokens, delay: number, duration = t.reveal): Animation {
  el.classList.add("pl-draw");
  const a = run(el, [{ maskPosition: "100% 0%" }, { maskPosition: "0% 0%" }], { delay, duration, easing: t.revealEase });
  void settle(a).then(() => {
    a.cancel();
    el.classList.remove("pl-draw");
  });
  return a;
}

const rect = (el: Element) => el.getBoundingClientRect();

/** What a clone must not carry: ids (duplicates), focus and the accessibility tree. */
function inertClone<T extends HTMLElement>(el: T): T {
  const c = el.cloneNode(true) as T;
  for (const n of [c, ...c.querySelectorAll<HTMLElement>("*")]) {
    n.removeAttribute("id");
    n.removeAttribute("for");
    n.setAttribute("tabindex", "-1");
    n.removeAttribute("aria-labelledby");
    n.removeAttribute("aria-describedby");
  }
  return c;
}

function overlay(): HTMLElement {
  const o = document.createElement("div");
  o.className = "start-ghost";
  o.setAttribute("aria-hidden", "true");
  o.inert = true;
  document.body.appendChild(o);
  return o;
}

/** A clone of the column of the start screen laid over the page at its rect, in the frame the `.screen` rules need. */
function ghostOfColumn(into: HTMLElement, root: HTMLElement, r: DOMRect): HTMLElement {
  const frameEl = document.createElement("div");
  frameEl.className = "screen start-ghost__screen";
  Object.assign(frameEl.style, { left: px(r.left), top: px(r.top), width: px(r.width), height: px(r.height) });
  const col = inertClone(root);
  col.style.width = "100%";
  frameEl.appendChild(col);
  into.appendChild(frameEl);
  return col;
}

/** The "⋯" menu of a stored dashboard joins the header a moment after the switch (the store is applied once the motion is over): it fades in instead of popping in. */
function fadeSideIn(header: HTMLElement, t: Tokens) {
  const obs = new MutationObserver(() => {
    const side = header.querySelector<HTMLElement>(".pl-page-header__side");
    if (!side) return;
    obs.disconnect();
    const a = run(side, [{ opacity: 0 }, { opacity: 1 }], { duration: t.fast, easing: t.enter });
    void settle(a).then(() => a.cancel());
  });
  obs.observe(header, { childList: true, subtree: true });
  // ponytail: a store that never answers leaves the observer to this timeout; nothing else depends on it
  window.setTimeout(() => obs.disconnect(), 10000);
}

// ---------------------------------------------------------------- the gate: the answer waits for the motion

let gate: Promise<void> = Promise.resolve();
let active = false;
let stop: (() => void) | undefined;
/** What the motion in play undoes when it ends or is cancelled. */
let onEnd: (() => void)[] = [];

/** Resolves when the motion of the switch has ended (at once when there is none). The answer and the error of the first request are shown after it. */
export const whenMotionDone = () => gate;
/** A motion is playing now. */
export const motionActive = () => active;
/** The page was left: the ghosts go and the gate opens. */
export const cancelMotion = () => stop?.();

function openGate(): () => void {
  let open!: () => void;
  gate = new Promise<void>((r) => (open = r));
  active = true;
  onEnd = [];
  let done = false;
  const end = () => {
    if (done) return;
    done = true;
    active = false;
    stop = undefined;
    for (const f of onEnd) f();
    onEnd = [];
    open();
  };
  stop = () => {
    for (const o of document.querySelectorAll(".start-ghost")) o.remove();
    end();
  };
  return end;
}

// ---------------------------------------------------------------- the switch to the dashboard layout

export interface SwitchPlan {
  /** After the dashboard layout is in the DOM: measures it and plays the motion. */
  run(): void;
}

/**
 * Before the page changes: the start content is copied to a layer over the page (the page then changes under it), the gate closes. `fade`: no movement (reduced motion,
 * the sheet of a narrow window, a collapsed panel); `text` is the request. Undefined when there is nothing to animate (no browser support, no token, no start screen):
 * the page then switches at once.
 */
export function beginSwitch(text: string, fade: boolean): SwitchPlan | undefined {
  const t = motionTokens();
  const root = document.querySelector<HTMLElement>(".dash-page .start");
  const fieldEl = root?.querySelector<HTMLElement>(".start__field .pl-msgbox__field");
  const header = document.querySelector<HTMLElement>(".dash-page .pl-page-header");
  if (!t || !root || !fieldEl || !header || active) return undefined;
  const layer = overlay();
  const end = openGate();
  const rootRect = rect(root);
  const fieldRect = rect(fieldEl);
  const input = fieldEl.querySelector<HTMLTextAreaElement>(".pl-msgbox__input");
  const inputRect = input ? rect(input) : fieldRect;
  const sendEl = fieldEl.querySelector<HTMLElement>(".pl-msgbox__send");
  // measured now: once the layout has changed the start screen is gone and its rects are all zeros
  const sendFirst = sendEl ? rect(sendEl) : undefined;
  const leadEl = fieldEl.querySelector<HTMLElement>(".pl-msgbox__leading");
  const headerFirst = rect(header);
  // the name itself travels, not the header box: the header grows a back link above the name, which would otherwise push the name down in one frame
  const nameOf = () => header.querySelector<HTMLElement>(".pl-page-header__title") ?? header;
  const nameFirst = rect(nameOf());
  fadeSideIn(header, t);
  const col = ghostOfColumn(layer, root, rootRect);
  const parts = [".start__art", ".start__heading", ".start__line", ".start__ideas"].flatMap((s) => [...col.querySelectorAll<HTMLElement>(s)]);
  const ghostField = col.querySelector<HTMLElement>(".start__field");
  // no `transform` key at all when nothing may move
  const leave = () => parts.map((p) => run(p, fade ? [{ opacity: 1 }, { opacity: 0 }] : [{ opacity: 1, transform: "none" }, { opacity: 0, transform: `translateY(${-START_RISE_PX}px)` }], { duration: fade ? t.fast : t.base, easing: t.exit }));

  const finish = (anims: Animation[], after: () => void) => {
    void Promise.all(anims.map(settle)).then(() => {
      after();
      end();
    });
  };

  if (fade) {
    // the name changes place with the layout: the old header fades out where it was, the new one fades in where it is
    const headerOld = ghostOfColumn(layer, header, headerFirst);
    const out = [...leave(), run(headerOld, [{ opacity: 1 }, { opacity: 0 }], { duration: t.fast, easing: t.exit }), ...(ghostField ? [run(ghostField, [{ opacity: 1 }, { opacity: 0 }], { duration: t.fast, easing: t.exit })] : [])];
    return {
      run() {
        const aside = document.querySelector<HTMLElement>(".dash-page .pl-chat");
        if (aside) cancelEnter(aside);
        const targets = [aside, header].filter((e): e is HTMLElement => !!e);
        const ins = targets.map((e) => run(e, [{ opacity: 0 }, { opacity: 1 }], { duration: t.fast, easing: t.enter }));
        finish([...out, ...ins], () => {
          for (const a of [...out, ...ins]) a.cancel();
          layer.remove();
        });
      },
    };
  }

  // the field travels as a box with the parts of the field laid at fixed offsets from its edges, so nothing in it reflows while the box resizes
  if (ghostField) ghostField.style.visibility = "hidden";
  const box = document.createElement("div");
  box.className = "pl-msgbox__field start-ghost__box";
  Object.assign(box.style, { left: px(fieldRect.left), top: px(fieldRect.top), width: px(fieldRect.width), height: px(fieldRect.height) });
  const lay = (src: HTMLElement | null | undefined, cls: string) => {
    if (!src) return undefined;
    const r = rect(src);
    const c = inertClone(src);
    c.classList.add(cls);
    Object.assign(c.style, { left: px(r.left - fieldRect.left - 1), top: px(r.top - fieldRect.top - 1), width: px(r.width), height: px(r.height) });
    box.appendChild(c);
    return c;
  };
  const lead = lay(leadEl, "start-ghost__part");
  layer.appendChild(box);
  const fadeOut = [lead].filter((e): e is HTMLElement => !!e).map((e) => run(e, [{ opacity: 1 }, { opacity: 0 }], { duration: TRIGGER_OUT_MS, easing: t.exit }));
  const gone = leave();

  const bubble = document.createElement("div");
  bubble.className = "start-ghost__bubble";
  const fill = document.createElement("i");
  const one = document.createElement("span");
  const wrapped = document.createElement("span");
  one.className = wrapped.className = "pl-t-body start-ghost__text";
  one.textContent = wrapped.textContent = text;
  bubble.append(fill, one, wrapped);
  layer.appendChild(bubble);

  return {
    run() {
      const aside = document.querySelector<HTMLElement>(".dash-page .pl-chat");
      const side = document.querySelector<HTMLElement>(".dash-page .dash-chat");
      const comp = aside?.querySelector<HTMLElement>(".pl-chat__footer .pl-msgbox__field");
      const real = aside?.querySelector<HTMLElement>(".pl-msg--user .pl-msg__text");
      const realRow = real?.parentElement;
      if (!aside || !side || !comp || !real || !realRow) {
        // no layout to land in: the plain fade, so the page is never left half-done
        for (const a of [...gone, ...fadeOut]) a.cancel();
        const fallback = [...leave(), run(box, [{ opacity: 1 }, { opacity: 0 }], { duration: t.fast, easing: t.exit }), run(bubble, [{ opacity: 1 }, { opacity: 0 }], { duration: t.fast, easing: t.exit })];
        finish(fallback, () => layer.remove());
        return;
      }
      cancelEnter(aside);
      // the final places, measured with nothing moving yet
      const lastComp = rect(comp);
      const lastBubble = rect(real);
      const cs = getComputedStyle(real);
      const padX = parseFloat(cs.paddingLeft);
      const padY = parseFloat(cs.paddingTop);
      const compSend = comp.querySelector<HTMLElement>(".pl-msgbox__send");
      const sendNow = compSend ? rect(compSend) : undefined;
      const lastName = rect(nameOf());
      const widthOf = (r: DOMRect) => r.width;

      // the real pieces wait where they are: the bubble hidden, the composer's box and send drawn by the ghost
      realRow.style.visibility = "hidden";
      comp.dataset.landing = "on";

      // the send button of the composer travels in the box, anchored to its bottom right corner
      let sendGhost: HTMLElement | undefined;
      let sendAnim: Animation | undefined;
      if (compSend && sendNow) {
        sendGhost = inertClone(compSend);
        sendGhost.classList.add("start-ghost__part", "start-ghost__send");
        const first = sendFirst ?? sendNow;
        const right0 = fieldRect.right - first.right - 1;
        const bottom0 = fieldRect.bottom - first.bottom - 1;
        const right1 = lastComp.right - sendNow.right - 1;
        const bottom1 = lastComp.bottom - sendNow.bottom - 1;
        Object.assign(sendGhost.style, { width: px(sendNow.width), height: px(sendNow.height), right: px(right0), bottom: px(bottom0) });
        box.appendChild(sendGhost);
        sendAnim = run(sendGhost, [{ right: px(right0), bottom: px(bottom0) }, { right: px(right1), bottom: px(bottom1) }], { delay: FIELD_START_MS, duration: t.transition - FIELD_START_MS, easing: t.emphasized });
      }

      // the field: only its container moves and resizes
      const fieldAnim = run(box, [{ transform: "translate(0px, 0px)", width: px(fieldRect.width), height: px(fieldRect.height) }, { transform: `translate(${px(lastComp.left - fieldRect.left)}, ${px(lastComp.top - fieldRect.top)})`, width: px(lastComp.width), height: px(lastComp.height) }], {
        delay: FIELD_START_MS,
        duration: t.transition - FIELD_START_MS,
        easing: t.emphasized,
      });

      // the bubble: the text lifts out of the field, the box gets its fill, then travels to its place; the one-line text cross-fades into the text set at the final width
      one.style.cssText = `left:${px(padX)};top:${px(padY)};width:${px(inputRect.width)}`;
      wrapped.style.cssText = `left:${px(padX)};top:${px(padY)};width:${px(widthOf(lastBubble) - 2 * padX)}`;
      const first = { left: inputRect.left - padX, top: inputRect.top - padY, width: inputRect.width + 2 * padX, height: one.getBoundingClientRect().height + 2 * padY };
      Object.assign(bubble.style, { left: px(first.left), top: px(first.top), width: px(first.width), height: px(first.height) });
      const lift = progressAt(t.emphasized, LIFT_AT);
      const flight = run(
        bubble,
        [
          { offset: 0, transform: "translate(0px, 0px)", width: px(first.width), height: px(first.height) },
          { offset: lift, transform: `translate(0px, ${px(-LIFT_PX)})`, width: px(first.width), height: px(first.height) },
          { offset: 1, transform: `translate(${px(lastBubble.left - first.left)}, ${px(lastBubble.top - first.top)})`, width: px(lastBubble.width), height: px(lastBubble.height) },
        ],
        { duration: t.transition, easing: t.emphasized },
      );
      const lin = { duration: t.transition, easing: "linear" } as const;
      const fillAnim = run(fill, [{ offset: 0, opacity: 0 }, { offset: LIFT_AT, opacity: 1 }, { offset: 1, opacity: 1 }], lin);
      const oneAnim = run(one, [{ offset: 0, opacity: 1 }, { offset: ONE_LINE_OUT[0], opacity: 1 }, { offset: ONE_LINE_OUT[1], opacity: 0 }, { offset: 1, opacity: 0 }], lin);
      const wrapAnim = run(wrapped, [{ offset: 0, opacity: 0 }, { offset: WRAPPED_IN[0], opacity: 0 }, { offset: WRAPPED_IN[1], opacity: 1 }, { offset: 1, opacity: 1 }], lin);

      // the panel slides in; the name (the header, one element) moves right with it; the start content leaves
      const slide = run(side, [{ transform: `translateX(${px(PANEL_FROM_PX)})` }, { transform: "none" }], { duration: PANEL_MS, easing: t.emphasized });
      const move = run(header, [{ transform: `translate(${px(nameFirst.left - lastName.left)}, ${px(nameFirst.top - lastName.top)})` }, { transform: "none" }], { duration: PANEL_MS, easing: t.emphasized });
      const meta = header.querySelector<HTMLElement>(".pl-page-header__meta");
      const back = header.querySelector<HTMLElement>(".pl-page-header__back");
      const drawn = [meta && drawIn(meta, t, 0, LINE_DRAW_MS), back && drawIn(back, t, 0, LINE_DRAW_MS)].filter((a): a is Animation => !!a);

      // the small texts of the end state follow the flight
      const composerInput = comp.querySelector<HTMLElement>(".pl-msgbox__input");
      const caption = aside.querySelector<HTMLElement>(".pl-msgbox__caption");
      const working = aside.querySelector<HTMLElement>(".pl-working__line");
      const late = [composerInput && drawIn(composerInput, t, PLACEHOLDER_AT_MS), caption && drawIn(caption, t, CAPTION_AT_MS), working && drawIn(working, t, WORKING_AT_MS)].filter((a): a is Animation => !!a);
      // typing before the placeholder is drawn shows the text whole
      const typed = () => late[0]?.finish();
      composerInput?.addEventListener("input", typed, { once: true });
      onEnd.push(() => composerInput?.removeEventListener("input", typed));

      const main = [slide, move, flight, fieldAnim, fillAnim, oneAnim, wrapAnim, ...gone, ...fadeOut, ...(sendAnim ? [sendAnim] : [])];
      void Promise.all([flight, fieldAnim, slide, move, ...gone].map(settle)).then(async () => {
        // one frame: the real bubble shows, the composer takes its own box, the layer goes; the ghost and the real pieces are identical, so nothing changes on screen
        realRow.style.visibility = "";
        comp.dataset.landing = "settled";
        layer.remove();
        for (const a of [...main, ...drawn]) a.cancel();
        end();
        await frame();
        await frame();
        delete comp.dataset.landing;
      });
    },
  };
}

/** The entrance animations CSS gives a panel and its messages: the motion has its own, and a CSS rise would be a transform where none is allowed. */
function cancelEnter(root: Element) {
  for (const a of root.getAnimations({ subtree: true })) if (a instanceof CSSAnimation && (a.animationName === "pl-in-fade" || a.animationName === "pl-in-rise")) a.cancel();
}

// ---------------------------------------------------------------- the first source is added

let pending: { t0: number; tokens: Tokens; reduced: boolean } | undefined;

/**
 * The dialog of the data step closed with a source: the cards, the heading and the line are copied to a layer and leave there (the page already shows the describe step
 * under it); the describe step plays its own entrance in `playFirstSourceIn`, and its idea cards (loaded a little later) in `playIdeaIn`.
 */
export function beginFirstSource(root: HTMLElement | null): void {
  const t = motionTokens();
  if (!t || !root) return;
  const reduced = reducedMotion();
  const layer = overlay();
  const col = ghostOfColumn(layer, root, rect(root));
  const art = col.querySelector<HTMLElement>(".start__art");
  if (art) art.style.visibility = "hidden";
  const anims: Animation[] = [];
  const slots = [...col.querySelectorAll<HTMLElement>(".start__slot")];
  const out = (el: HTMLElement, delay: number, ms: number, rise: boolean) =>
    anims.push(run(el, rise ? [{ opacity: 1, transform: "none" }, { opacity: 0, transform: `translateY(${px(-START_RISE_PX)})` }] : [{ opacity: 1 }, { opacity: 0 }], { delay, duration: ms, easing: t.exit }));
  slots.forEach((s, i) => out(s, reduced ? 0 : i * CARD_STAGGER_MS, reduced ? t.fast : t.base, !reduced));
  for (const el of col.querySelectorAll<HTMLElement>(".start__heading, .start__line")) out(el, 0, reduced ? t.fast : HEADING_FADE_MS, false);
  pending = { t0: performance.now(), tokens: t, reduced };
  // the idea cards load a little later and still belong to this motion; after that the mark goes
  const mine = pending;
  window.setTimeout(() => {
    if (pending === mine) pending = undefined;
  }, IDEAS_AT_MS + t.reveal + 4 * t.stagger + t.fast);
  void Promise.all(anims.map(settle)).then(() => {
    for (const a of anims) a.cancel();
    layer.remove();
  });
}

/** The describe step has mounted after a first source: its heading and line are drawn in, the field comes up. */
export function playFirstSourceIn(root: HTMLElement | null): void {
  const p = pending;
  if (!p || !root) return;
  const { tokens: t, reduced } = p;
  const heading = root.querySelector<HTMLElement>(".start__heading");
  const line = root.querySelector<HTMLElement>(".start__line");
  const field = root.querySelector<HTMLElement>(".start__field");
  if (reduced) {
    for (const el of [heading, line, field]) if (el) run(el, [{ opacity: 0 }, { opacity: 1 }], { delay: t.fast, duration: t.fast, easing: t.enter });
    return;
  }
  if (heading) drawIn(heading, t, HEADING_FADE_MS);
  if (line) drawIn(line, t, HEADING_FADE_MS + t.stagger);
  if (field) {
    const a = run(field, [{ opacity: 0, transform: `translateY(${px(START_RISE_PX)})` }, { opacity: 1, transform: "none" }], { delay: t.base, duration: t.reveal, easing: t.emphasized });
    void settle(a).then(() => a.cancel());
  }
}

/** The idea cards of the describe step, once they are in the DOM: each comes up like the field, `motion-stagger` apart, from 320 ms of the motion. */
export function playIdeaIn(cards: HTMLElement[]): void {
  const p = pending;
  if (!p) return;
  const { tokens: t, reduced } = p;
  const elapsed = performance.now() - p.t0;
  // the motion is over (the ideas came late): they show as they always did
  if (elapsed > IDEAS_AT_MS + t.reveal + cards.length * t.stagger + t.fast) {
    pending = undefined;
    return;
  }
  cards.forEach((c, i) => {
    const a = reduced
      ? run(c, [{ opacity: 0 }, { opacity: 1 }], { delay: Math.max(0, 2 * t.fast - elapsed), duration: t.fast, easing: t.enter })
      : run(c, [{ opacity: 0, transform: `translateY(${px(START_RISE_PX)})` }, { opacity: 1, transform: "none" }], { delay: Math.max(0, IDEAS_AT_MS + i * t.stagger - elapsed), duration: t.reveal, easing: t.emphasized });
    void settle(a).then(() => a.cancel());
  });
}
