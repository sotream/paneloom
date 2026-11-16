import { useEffect, useRef, useState } from "react";
import { COPIED_MS } from "@paneloom/design-system";

/** Copies text; the label of the item that asked says "Copied" (or "Could not copy") for a moment and then goes back to `idle`. */
export function useCopy(idle: string, getText: () => Promise<string> | string) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = () => {
    void (async () => {
      let next: "copied" | "failed" = "copied";
      try {
        await navigator.clipboard.writeText(await getText());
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
