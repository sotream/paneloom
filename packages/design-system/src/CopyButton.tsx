import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "./Button.js";

export const COPIED_MS = 2000;
export const COPY_FAILED = "Could not copy. Select the text and copy it by hand.";

export type CopyButtonProps = {
  label: string;
  /** May be async (fetched on click). A rejection or a throw counts as a failed copy. */
  getText(): Promise<string> | string;
  size?: "sm" | "md";
  /** `ghost`: no border, for a copy that is secondary to another. Default `secondary`. */
  variant?: "secondary" | "ghost";
  /** Shown when `getText` itself fails (nothing to select by hand). Default: the clipboard sentence. */
  loadFailed?: string;
};

export function CopyButton({ label, getText, size = "md", variant = "secondary", loadFailed }: CopyButtonProps) {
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

  async function copy() {
    const mine = ++latest.current;
    const live = () => latest.current === mine;
    clearTimeout(timer.current);
    let text: string;
    try {
      text = await getText();
    } catch {
      if (live()) setState(loadFailed === undefined ? "failed" : "load_failed");
      return;
    }
    try {
      if (!navigator.clipboard) throw new Error("no clipboard");
      await navigator.clipboard.writeText(text);
      if (!live()) return;
      setState("copied");
      timer.current = setTimeout(() => setState("idle"), COPIED_MS);
    } catch {
      if (live()) setState("failed");
    }
  }

  const Icon = state === "copied" ? Check : Copy;
  return (
    <span className="pl-copy">
      <Button variant={variant} size={size === "sm" ? "s" : "m"} icon={<Icon size={16} aria-hidden="true" className={state === "copied" ? "pl-icon" : "pl-icon pl-gesture--copy"} />} onClick={() => void copy()}>{label}</Button>
      <span role="status" className="pl-copy__status pl-t-caption">{state === "copied" ? "Copied" : state === "failed" ? COPY_FAILED : state === "load_failed" ? loadFailed : ""}</span>
    </span>
  );
}
