import { useEffect, useId, useRef, useState, type FocusEvent, type KeyboardEvent, type PointerEvent } from "react";
import { InfoIcon } from "./icons.js";
import { Popover } from "./PopoverPanel.js";
import { groupedCount, spellingText, type Spelling } from "./spellings.js";

/** Up to this many spellings are listed in the popover; the rest are "and k more". */
export const MERGED_POPOVER_MAX = 5;
const CLOSE_DELAY_MS = 150;

export type MergedMarkerProps = {
  /** The spellings of the rule with their rows, as the server gives them; the popover lists the largest five. `count` is how many the rule holds (it may be more than listed). */
  spellings: readonly Spelling[];
  count?: number;
  /** Start open (for a story or a test), as if pressed. */
  defaultOpen?: boolean;
};

/**
 * The small (i) after a merged value: `InfoIcon`, 16 px, `text-muted`, in a button named "Merged from <n> spellings" that carries `aria-expanded`. Hover, keyboard focus and a
 * press open the `Popover`; Escape, blur or a second press close it (a press while it is open by hover keeps it open until the next press). The popover lists the five largest
 * spellings, each in the monospace style with its rows at the right, and says whose decision it is.
 */
export function MergedMarker({ spellings, count = spellings.length, defaultOpen = false }: MergedMarkerProps) {
  const name = `Merged from ${count} ${count === 1 ? "spelling" : "spellings"}`;
  const [open, setOpen] = useState(defaultOpen);
  const [pinned, setPinned] = useState(defaultOpen);
  const button = useRef<HTMLButtonElement>(null);
  const pressed = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const root = useRef<HTMLSpanElement>(null);
  const id = useId();
  const clear = () => {
    if (timer.current !== undefined) clearTimeout(timer.current);
    timer.current = undefined;
  };
  useEffect(() => clear, []);
  const close = () => {
    clear();
    setOpen(false);
    setPinned(false);
  };
  // a press outside closes it (a browser that does not focus a pressed button gives no blur)
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => {
      if (!root.current?.contains(e.target as Node)) close();
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);
  const shown = [...spellings].sort((a, b) => b.rows - a.rows).slice(0, MERGED_POPOVER_MAX);
  const more = Math.max(0, count - shown.length);
  return (
    <span
      ref={root}
      className="pl-merged"
      onPointerEnter={(e: PointerEvent) => {
        if (e.pointerType === "touch") return;
        clear();
        setOpen(true);
      }}
      onPointerLeave={(e: PointerEvent) => {
        if (e.pointerType === "touch" || pinned) return;
        clear();
        timer.current = setTimeout(close, CLOSE_DELAY_MS);
      }}
      onBlur={(e: FocusEvent) => {
        pressed.current = false;
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) close();
      }}
    >
      <button
        ref={button}
        type="button"
        className="pl-merged-marker"
        aria-label={name}
        aria-expanded={open}
        {...(open && { "aria-controls": id })}
        onPointerDown={() => {
          pressed.current = true;
        }}
        onFocus={() => {
          // focus that follows a press is not keyboard focus: the press itself toggles
          if (!pressed.current) {
            clear();
            setOpen(true);
          }
        }}
        onKeyDown={(e: KeyboardEvent) => {
          pressed.current = false;
          if (e.key === "Escape" && open) {
            e.stopPropagation();
            close();
          }
        }}
        onClick={() => {
          pressed.current = false;
          if (open && pinned) close();
          else {
            clear();
            setOpen(true);
            setPinned(true);
          }
        }}
      >
        <InfoIcon />
      </button>
      <Popover open={open} anchor={button} label={name} id={id}>
        <p className="pl-popover__title pl-t-label">{name}</p>
        <ul className="pl-popover__list">
          {shown.map((s) => (
            <li key={s.value} className="pl-popover__item">
              <span className="pl-popover__value pl-t-code">{spellingText(s.value)}</span>
              <span className="pl-popover__rows pl-t-data">{groupedCount(s.rows)}</span>
            </li>
          ))}
        </ul>
        {more > 0 && <p className="pl-popover__more pl-t-label">and {more} more</p>}
        <p className="pl-popover__note pl-t-caption">Your decision. Up to 5 shown; full list in Choices.</p>
      </Popover>
    </span>
  );
}
