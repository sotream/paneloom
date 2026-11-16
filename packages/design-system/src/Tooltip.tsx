import { usePresence } from "./presence.js";
import { cloneElement, useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactElement } from "react";

export const TOOLTIP_DELAY_MS = 500;

export type TooltipProps = {
  /** The short text; a "\n" starts a new line (the tooltip then grows to the lines). Empty text renders no tooltip. */
  text: string;
  /** The one element the tooltip describes. It gets `aria-describedby` while the tooltip is shown. */
  children: ReactElement<{ "aria-describedby"?: string }>;
};

/** Shown above the trigger after 500 ms of hover, at once on keyboard focus; closed on leave, blur and Esc. */
export function Tooltip({ text, children }: TooltipProps) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const pressed = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const presence = usePresence<HTMLSpanElement>(open);

  const clear = useCallback(() => {
    if (timer.current !== undefined) clearTimeout(timer.current);
    timer.current = undefined;
  }, []);
  const close = useCallback(() => {
    clear();
    setOpen(false);
  }, [clear]);
  useEffect(() => clear, [clear]);

  if (text === "") return children;

  // Focus that follows a pointer press is not keyboard focus: the hover rule applies there.
  const onFocus = () => {
    if (pressed.current) return;
    clear();
    setOpen(true);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLSpanElement>) => {
    pressed.current = false;
    if (e.key === "Escape" && open) close();
  };

  return (
    <span
      className="pl-tooltip-anchor"
      onPointerEnter={() => {
        clear();
        timer.current = setTimeout(() => setOpen(true), TOOLTIP_DELAY_MS);
      }}
      onPointerLeave={close}
      onFocus={onFocus}
      onPointerDown={() => {
        pressed.current = true;
        close();
      }}
      onBlur={() => {
        pressed.current = false;
        close();
      }}
      onKeyDown={onKeyDown}
    >
      {open ? cloneElement(children, { "aria-describedby": id }) : children}
      {presence.mounted && (
        <span role="tooltip" id={id} ref={presence.ref} data-state={presence.state} onAnimationEnd={presence.onAnimationEnd} className={text.includes("\n") ? "pl-tooltip pl-tooltip--lines pl-t-label" : "pl-tooltip pl-t-label"}>
          {text.includes("\n") ? text.split("\n").map((line, i) => <span key={i}>{line}</span>) : text}
        </span>
      )}
    </span>
  );
}
