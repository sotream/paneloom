import { useEffect, useRef, useState } from "react";
import { COPIED_MS } from "@paneloom/design-system";

/**
 * Starts a clipboard write now, in the click's own turn, with the text still to come: Safari refuses a write that begins after an `await`.
 * Browsers with `ClipboardItem` take the promise of the text; the others (and jsdom) wait for it and use `writeText`.
 */
export function writeClipboard(text: Promise<string> | string): Promise<void> {
  const pending = Promise.resolve(text);
  if (typeof ClipboardItem !== "undefined" && typeof navigator.clipboard?.write === "function") {
    return navigator.clipboard.write([new ClipboardItem({ "text/plain": pending.then((t) => new Blob([t], { type: "text/plain" })) })]);
  }
  return pending.then((t) => navigator.clipboard.writeText(t));
}

/** Copies text; the label of the item that asked says "Copied" (or "Could not copy") for a moment and then goes back to `idle`. */
export function useCopy(idle: string, getText: () => Promise<string> | string) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = () => {
    void (async () => {
      let next: "copied" | "failed" = "copied";
      try {
        await writeClipboard(getText()); // called, and the write started, before any await
      } catch {
        next = "failed";
      }
      setState(next);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setState("idle"), COPIED_MS);
    })();
  };
  return { text: state === "copied" ? "Copied" : state === "failed" ? "Could not copy" : idle, copy };
}

/** The address of a dashboard, as it is opened from another browser. */
export const dashboardLink = (id: string) => `${window.location.origin}${window.location.pathname}#/dashboards/${encodeURIComponent(id)}`;

export const useCopyLink = (id: string) => useCopy("Copy link", () => dashboardLink(id));

/** The line of the empty Sources page and of the Dashboards no-source state of an admin. */
export const ADD_DATA_LINE = "Connect a database or upload a CSV file. Paneloom only reads it: nothing is changed in your database.";
