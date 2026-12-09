import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "./Button.js";
import { UndoIcon } from "./icons.js";
import { Tooltip } from "./Tooltip.js";

export type VersionRowProps = {
  /** What the version did; up to two lines, cut with "…" when too long (the full text is then the tooltip). */
  text: string;
  /** "<actor> · HH:mm"; never cut. */
  meta: string;
  /** The newest version: "Current" in the right area, no button. */
  current?: boolean;
  /** The version the dashboard was just restored from and has not changed since: "Restored" in the right area, as "Current" (no button). */
  restored?: boolean;
  /** Shows a "Restore" button in the right area (not for the current row). */
  onRestore?: () => void;
  /** The button reads "Restoring…" without its icon and is disabled. */
  restoring?: boolean;
  /** The button is disabled (another row is restoring). */
  disabled?: boolean;
};

/** One version of a dashboard: 44 px high (64 px for two lines), text, meta and a fixed 84 px right area. */
export function VersionRow({ text, meta, current = false, restored = false, onRestore, restoring = false, disabled = false }: VersionRowProps) {
  const label = useRef<HTMLSpanElement>(null);
  const [cut, setCut] = useState(false);
  const measure = () => {
    const el = label.current;
    if (el) setCut(el.scrollHeight > el.clientHeight || el.scrollWidth > el.clientWidth);
  };
  useLayoutEffect(measure); // the text, the room or the tooltip wrapper may have changed
  useEffect(() => {
    const el = label.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [cut]);
  const end: ReactNode = current ? (
    <span className="pl-version-row__current pl-t-label">Current</span>
  ) : restored ? (
    <span className="pl-version-row__current pl-t-label">Restored</span>
  ) : (
    onRestore && (
      <Button variant="ghost" size="s" icon={restoring ? undefined : <UndoIcon />} disabled={restoring || disabled} onClick={onRestore}>
        {restoring ? "Restoring…" : "Restore"}
      </Button>
    )
  );
  return (
    <Tooltip text={cut ? text : ""}>
      <div className="pl-version-row">
        <span ref={label} className="pl-version-row__text pl-t-body">{text}</span>
        <span className="pl-version-row__meta pl-t-label">{meta}</span>
        <div className="pl-version-row__end">{end}</div>
      </div>
    </Tooltip>
  );
}

export type VersionGroupProps = { day: string; children: ReactNode };

/** The rows of one day under their label ("Today", "Yesterday", "15 Nov"). */
export function VersionGroup({ day, children }: VersionGroupProps) {
  return (
    <div className="pl-version-group">
      <h3 className="pl-version-group__day pl-t-label">{day}</h3>
      <div className="pl-version-group__rows">{children}</div>
    </div>
  );
}
