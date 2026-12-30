import { useEffect, useRef, useState } from "react";
import { CheckIcon, CopyIcon } from "./icons.js";
import { Button } from "./Button.js";

export const COPIED_MS = 2000;
export const COPY_FAILED = "Couldn’t copy";

export type CopyButtonProps = {
  label: string;
  /** May be async (fetched on click). A rejection or a throw counts as a failed copy. */
  getText(): Promise<string> | string;
  size?: "sm" | "md";
  /** `ghost`: no border, for a copy that is secondary to another. Default `secondary`. */
  variant?: "secondary" | "ghost";
  /** Shown when `getText` itself fails (nothing to select by hand). Default: `COPY_FAILED`. */
  loadFailed?: string;
  /** Called once for each failed copy (a failed write, or a failed `getText` without `loadFailed`). */
  onFailed?: () => void;
  /** Called once for each successful copy. */
  onCopied?: () => void;
  /** Draws no text for a failed copy: the caller shows the message. */
  quietFailure?: boolean;
  /** Draws no icon (the SQL block of Activity). */
  noIcon?: boolean;
};

export function CopyButton({ label, getText, size = "md", variant = "secondary", loadFailed, onFailed, onCopied, quietFailure, noIcon }: CopyButtonProps) {
  const [state, setState] = useState<"idle" | "copied" | "failed" | "load_failed">("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // the newest click wins: an older one that settles later is ignored, and nothing runs after unmount
  const latest = useRef(0);
  useEffect(
    () => () => {
      latest.current = -1;
      clearTimeout(timer.current);
    },
    [],
  );

  const failed = (state === "failed" && !quietFailure) || state === "load_failed";
  async function copy() {
    const mine = ++latest.current;
    const live = () => latest.current === mine;
    clearTimeout(timer.current);
    // the last result stays until this click settles; the settled result replaces it
    let text: string;
    try {
      text = await getText();
    } catch {
      if (!live()) return;
      setState(loadFailed === undefined ? "failed" : "load_failed");
      if (loadFailed === undefined) onFailed?.();
      return;
    }
    let ok = true;
    try {
      if (!navigator.clipboard) throw new Error("no clipboard");
      await navigator.clipboard.writeText(text);
    } catch {
      ok = false;
    }
    if (!live()) return;
    // the callbacks run after the state is set and outside the try: a throwing one cannot turn a copy into a failure
    if (ok) {
      setState("copied");
      timer.current = setTimeout(() => setState("idle"), COPIED_MS);
      onCopied?.();
    } else {
      setState("failed");
      onFailed?.();
    }
  }

  return (
    <span className="pl-copy">
      <Button variant={variant} size={size === "sm" ? "s" : "m"} icon={noIcon ? null : state === "copied" ? <CheckIcon gesture /> : <CopyIcon />} onClick={() => void copy()}>{label}</Button>
      <span role="status" className="pl-copy__status pl-t-caption" data-failed={failed || undefined}>{state === "copied" ? "Copied" : state === "failed" ? (quietFailure ? "" : COPY_FAILED) : state === "load_failed" ? loadFailed : ""}</span>
    </span>
  );
}
