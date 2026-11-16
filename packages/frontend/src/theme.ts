import { useSyncExternalStore } from "react";

export type ThemeChoice = "system" | "light" | "dark";
const KEY = "paneloom.theme";

// Storage can be blocked or throw (a private window, site data cleared): the theme then lives for the page only.
function read(): ThemeChoice {
  try {
    const v = window.localStorage.getItem(KEY);
    return v === "light" || v === "dark" ? v : "system";
  } catch {
    return "system";
  }
}
function write(c: ThemeChoice) {
  try {
    if (c === "system") window.localStorage.removeItem(KEY);
    else window.localStorage.setItem(KEY, c);
  } catch {
    // not stored: the choice still applies to this page
  }
}

let choice: ThemeChoice | undefined;
const listeners = new Set<() => void>();
const current = () => (choice ??= read());

/** `data-theme` on the root: Light or Dark. With System there is no attribute and the tokens follow `prefers-color-scheme`. */
function apply(c: ThemeChoice) {
  const root = document.documentElement;
  if (c === "system") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", c);
}

/** Applies the stored choice; called before the first paint so the page does not flash the other theme. */
export function initTheme() {
  apply(current());
}

const reduced = () => typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Sets the theme: stored (guarded), put on the root and announced. The page cross-fades where View Transitions exist and motion is allowed. */
export function setTheme(c: ThemeChoice) {
  if (c === current()) return;
  choice = c;
  write(c);
  const change = () => apply(c);
  const vt = (document as Document & { startViewTransition?: (cb: () => void) => unknown }).startViewTransition;
  if (typeof vt === "function" && !reduced()) vt.call(document, change);
  else change();
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** The chosen theme, and the one in use (a System choice is read from the system). */
export function useTheme(): { choice: ThemeChoice; dark: boolean; set: (c: ThemeChoice) => void } {
  const c = useSyncExternalStore(subscribe, current, () => "system" as const);
  const system = useSyncExternalStore(
    (l) => {
      if (typeof window.matchMedia !== "function") return () => undefined;
      const mq = window.matchMedia("(prefers-color-scheme: dark)");
      mq.addEventListener?.("change", l);
      return () => mq.removeEventListener?.("change", l);
    },
    () => typeof window.matchMedia === "function" && window.matchMedia("(prefers-color-scheme: dark)").matches,
    () => false,
  );
  return { choice: c, dark: c === "dark" || (c === "system" && system), set: setTheme };
}

/** Test seam: forget the remembered choice, so the next read goes to storage again. */
export function resetTheme() {
  choice = undefined;
  document.documentElement.removeAttribute("data-theme");
  listeners.forEach((l) => l());
}
