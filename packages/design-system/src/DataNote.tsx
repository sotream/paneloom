import { useLayoutEffect, useState } from "react";
import { Button } from "./Button.js";
import { ChevronDownIcon } from "./icons.js";
import { Tooltip } from "./Tooltip.js";

export type DataNoteProps = {
  /** One line that says what the data component did with the data (folded, cut, sorted). Truncates; cut, it takes the keyboard focus and a tooltip has it whole. */
  summary: string;
  /** At most one action to see the rest; absent when there is nothing more to show. */
  action?: { label: string; onClick: () => void };
  /** The whole text when `summary` is several notes joined into one line: the summary takes the keyboard focus and a tooltip lists these lines. */
  detail?: string;
};

/** The line under a chart or table: plain text and one ghost button, not a live region. */
export function DataNote({ summary, action, detail }: DataNoteProps) {
  const [el, setEl] = useState<HTMLParagraphElement | null>(null);
  const [cut, setCut] = useState(false);
  useLayoutEffect(() => {
    if (!el) return;
    const check = () => setCut(el.scrollWidth > el.clientWidth);
    check();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, [el, summary]);
  const tip = detail ?? (cut ? summary : undefined);
  const text = <p ref={setEl} className="pl-note__summary pl-t-label" {...(tip !== undefined && { tabIndex: 0 })}>{summary}</p>;
  return (
    <div className="pl-note">
      {/* always the same tree, so the text is not remounted when it starts or stops being cut */}
      <Tooltip text={tip ?? ""} anchor>{text}</Tooltip>
      {action && (
        <Button variant="ghost" size="s" icon={<ChevronDownIcon />} onClick={action.onClick}>
          {action.label}
        </Button>
      )}
    </div>
  );
}
