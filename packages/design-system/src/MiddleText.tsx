import { useLayoutEffect, useRef } from "react";

/**
 * `text` cut in the middle until `fits(candidate)` holds: characters in the middle become "…", about as many kept at the start as at the end, as many as fit.
 * Pure: the caller says what fits. The text itself when it fits, and "…" alone when nothing else does.
 */
export function cutMiddle(text: string, fits: (candidate: string) => boolean): string {
  if (fits(text)) return text;
  const chars = [...text];
  const make = (kept: number) => {
    const head = Math.ceil(kept / 2);
    return chars.slice(0, head).join("") + "…" + chars.slice(chars.length - (kept - head)).join("");
  };
  let lo = 0;
  let hi = chars.length - 1;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (fits(make(mid))) lo = mid;
    else hi = mid - 1;
  }
  return make(lo);
}

/** The parts of a text that a line may end after: `_`, `-`, `.` stay at the end of their part. A space breaks by itself. */
export const breakParts = (text: string): string[] => text.split(/(?<=[_.-])/);

function paint(el: HTMLElement, text: string, breaks: boolean) {
  if (!breaks) return void (el.textContent = text);
  // each word is its own inline block (`.pl-cut__word`): a line breaks at a space first, and inside a word only when the word is longer than the line
  const nodes = text.split(/(\s+)/).map((word, n) => {
    if (n % 2 === 1 || word === "") return document.createTextNode(word);
    const span = document.createElement("span");
    span.className = "pl-cut__word";
    for (const [i, part] of breakParts(word).entries()) {
      if (i > 0) span.append(document.createElement("wbr"));
      span.append(part);
    }
    return span;
  });
  el.replaceChildren(...nodes);
}

const fitsIn = (el: HTMLElement) => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight;

/**
 * A text that breaks after `_`, `-`, `.` and a space and is cut in the middle where the box (its CSS: a one-line `nowrap` or a `max-height` of two lines) cannot hold it,
 * measured again when the width changes; with `overlay` the cut text is drawn from `data-shown` (`::before`), and the DOM keeps the whole text. `oneLine` (a `nowrap` box) adds no `<wbr>`, which would break a `nowrap` line in Chrome. Without `overlay` the DOM text is the cut text: the owner names the whole text (`title`, `aria-label`). Without a layout (a test DOM) it is the whole text.
 */
export function MiddleText({ text, className, oneLine = false, overlay = false, onCut }: { text: string; className?: string; oneLine?: boolean; overlay?: boolean; /** Told after each measure whether the text is cut. */ onCut?: (cut: boolean) => void }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const run = () => {
      const draw = (s: string) => paint(el, s, !oneLine);
      el.removeAttribute("data-shown");
      draw(text);
      if (el.clientWidth === 0) return; // not shown yet
      const shown = cutMiddle(text, (s) => (draw(s), fitsIn(el)));
      // `overlay`: the DOM keeps the whole text (what is read, what a voice command matches) and the cut text is drawn over it by the stylesheet
      if (overlay) {
        draw(text);
        if (shown !== text) el.dataset["shown"] = shown;
      } else draw(shown);
      onCut?.(shown !== text);
    };
    run();
    // a font that arrives later changes the width of the text, not of the box
    const fonts = typeof document !== "undefined" ? document.fonts : undefined;
    fonts?.addEventListener?.("loadingdone", run);
    if (typeof ResizeObserver === "undefined") return () => fonts?.removeEventListener?.("loadingdone", run);
    let width = el.clientWidth;
    const ro = new ResizeObserver(() => {
      if (el.clientWidth !== width) {
        width = el.clientWidth;
        run();
      }
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
      fonts?.removeEventListener?.("loadingdone", run);
    };
  }, [text, oneLine, overlay, onCut]);
  return <span ref={ref} className={["pl-cut", className].filter(Boolean).join(" ")} />;
}
