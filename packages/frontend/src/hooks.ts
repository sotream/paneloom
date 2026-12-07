import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { isAbort } from "./api.js";

export type Load<T> =
  | { state: "loading" }
  | { state: "error"; error: unknown }
  | { state: "ok"; data: T };

/** Runs `fn` on mount and whenever `deps` change; aborts a call still running. `reload` runs it again. */
export function useLoad<T>(fn: (signal: AbortSignal) => Promise<T>, deps: unknown[]): [Load<T>, () => void, (v: T) => void] {
  const [load, setLoad] = useState<Load<T>>({ state: "loading" });
  const [n, setN] = useState(0);
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    const ctl = new AbortController();
    setLoad({ state: "loading" });
    ref.current(ctl.signal).then(
      (data) => {
        if (!ctl.signal.aborted) setLoad({ state: "ok", data });
      },
      (error: unknown) => {
        if (!ctl.signal.aborted && !isAbort(error)) setLoad({ state: "error", error });
      },
    );
    return () => ctl.abort();
  }, [...deps, n]);
  const reload = useCallback(() => setN((x) => x + 1), []);
  const set = useCallback((data: T) => setLoad({ state: "ok", data }), []);
  return [load, reload, set];
}

/** True when the media query matches; falls back to the window width where matchMedia is missing. */
export function useMedia(query: string): boolean {
  const get = () => {
    if (typeof window.matchMedia === "function") return window.matchMedia(query).matches;
    const m = /(min|max)-width:\s*(\d+)px/.exec(query);
    if (!m) return false;
    return m[1] === "min" ? window.innerWidth >= Number(m[2]) : window.innerWidth <= Number(m[2]);
  };
  const [v, setV] = useState(get);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia(query);
    const on = () => setV(mq.matches);
    on();
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, [query]);
  return v;
}

/** The width of an element in px, kept current with a ResizeObserver; 0 before the first measure. */
export function useWidth(ref: RefObject<HTMLElement | null>): number {
  const [w, setW] = useState(0);
  // a layout effect: the first paint already has the measured width, not the window's
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setW(Math.round(el.getBoundingClientRect().width));
    read();
    if (typeof ResizeObserver !== "function") {
      window.addEventListener("resize", read);
      return () => window.removeEventListener("resize", read);
    }
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return w;
}

/** The height of the (sticky) app header in px, kept current on resize; what a panel under it starts below. */
export function useTopbarHeight(): number {
  const [h, setH] = useState(0);
  useLayoutEffect(() => {
    const measure = () => setH(document.querySelector<HTMLElement>(".topbar")?.offsetHeight ?? 0);
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);
  return h;
}

/**
 * The content box of an element in px, or null while unknown (no layout, no ResizeObserver). It is read in a layout effect, so the first
 * paint already has the settled size and never a provisional one; a ResizeObserver keeps it current. Re-reads when `dep` changes.
 */
export function useBox(ref: RefObject<HTMLElement | null>, dep?: unknown): { width: number; height: number } | null {
  const [box, setBox] = useState<{ width: number; height: number } | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const set = (width: number, height: number) => setBox((b) => (b && b.width === width && b.height === height ? b : { width, height }));
    const r = el.getBoundingClientRect();
    if (r.width > 0 || r.height > 0) set(r.width, r.height);
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver((entries) => {
      const c = entries[entries.length - 1]?.contentRect;
      if (c) set(c.width, c.height);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref, dep]);
  return box;
}
