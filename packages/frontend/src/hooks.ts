import { useCallback, useEffect, useRef, useState } from "react";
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
