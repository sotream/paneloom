import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { CheckIcon, ChevronDownIcon } from "./icons.js";
import { hasPopover, useTopLayer } from "./popover.js";
import { Tooltip } from "./Tooltip.js";

export type Level = "view" | "edit" | "manage";

const OPTIONS: { value: Level; text: string; description?: string }[] = [
  { value: "view", text: "Can view" },
  { value: "edit", text: "Can edit" },
  { value: "manage", text: "Can manage", description: "Can edit and share" },
];

/** The words of a level, for a row that shows it as text ("Can view"). */
export const levelText = (level: Level): string => OPTIONS.find((o) => o.value === level)?.text ?? level;

export type LevelSelectProps = {
  /** The accessible name of the button ("Level for Finn Larsen"); the visible text is the value. */
  label: string;
  value: Level;
  onChange: (value: Level) => void;
  disabled?: boolean;
  /** Start open (for a story or a test); the current option takes focus. */
  defaultOpen?: boolean;
};

/** The level of a grant: a select whose list is a custom listbox with a check mark on the current level (not a native `select`). ARIA listbox keys. */
export function LevelSelect({ label, value, onChange, disabled = false, defaultOpen = false }: LevelSelectProps) {
  const uid = useId();
  const [open, setOpen] = useState(defaultOpen);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  // Space chooses on keydown and hands focus to the button, whose keyup would click it and open the list again
  const spaceChose = useRef(false);
  const options = () => [...(list.current?.querySelectorAll<HTMLElement>('[role="option"]') ?? [])];
  useTopLayer(list, button, "end", open);

  // focus goes to the current option when the list opens
  useEffect(() => {
    if (!open) return;
    options().find((o) => o.getAttribute("aria-selected") === "true")?.focus();
    const away = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node) && !list.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  const close = (refocus: boolean) => {
    setOpen(false);
    if (refocus) button.current?.focus();
  };
  const choose = (v: Level) => {
    close(true);
    if (v !== value) onChange(v);
  };
  const onButtonKey = (e: KeyboardEvent) => {
    if (disabled || !["Enter", " ", "ArrowDown", "ArrowUp"].includes(e.key)) return;
    e.preventDefault();
    setOpen(true);
  };
  const onListKey = (e: KeyboardEvent) => {
    const all = options();
    const i = all.indexOf(document.activeElement as HTMLElement);
    const k = e.key;
    if (k === "ArrowDown") all[Math.min(i + 1, all.length - 1)]?.focus();
    else if (k === "ArrowUp") all[Math.max(i - 1, 0)]?.focus();
    else if (k === "Home") all[0]?.focus();
    else if (k === "End") all[all.length - 1]?.focus();
    else if (k === "Enter" || k === " ") {
      const v = OPTIONS[i]?.value;
      if (k === " ") spaceChose.current = true;
      if (v) choose(v);
    } else if (k === "Escape") {
      e.stopPropagation(); // the dialog keeps it for its own second press
      close(true);
    } else if (k === "Tab") {
      close(true); // focus is back on the button before the browser moves it on
      return;
    } else return;
    e.preventDefault();
  };

  const current = OPTIONS.find((o) => o.value === value);
  return (
    <div ref={root} className="pl-level-select">
      <button
        ref={button}
        type="button"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-describedby={`${uid}-value`}
        aria-controls={open ? `${uid}-list` : undefined}
        aria-disabled={disabled || undefined}
        className="pl-level-select__button pl-t-control"
        onClick={() => !disabled && !spaceChose.current && setOpen((o) => !o)}
        onKeyDown={onButtonKey}
        onKeyUp={(e) => {
          if (e.key === " " && spaceChose.current) e.preventDefault();
          spaceChose.current = false;
        }}
      >
        {/* the name is the label ("Level for Finn Larsen"); the value is the button's description, so the name does not have to repeat the visible text */}
        <span className="pl-level-select__text" aria-hidden="true">
          {current?.text}
        </span>
        <ChevronDownIcon className="pl-icon pl-level-select__chevron" />
      </button>
      <span id={`${uid}-value`} hidden>
        {current?.text}
      </span>
      {open && (
        <div ref={list} id={`${uid}-list`} role="listbox" aria-label={label} {...(hasPopover() && { popover: "manual" })} className="pl-listbox pl-level-select__list" onKeyDown={onListKey}>
          {OPTIONS.map((o) => {
            const selected = o.value === value;
            const row = (
              <div
                key={o.value}
                role="option"
                tabIndex={-1}
                aria-selected={selected}
                aria-describedby={o.description ? `${uid}-${o.value}` : undefined}
                className="pl-option pl-t-control"
                onClick={() => choose(o.value)}
              >
                <span className="pl-option__label">{o.text}</span>
                {selected && <CheckIcon />}
              </div>
            );
            return o.description ? (
              <Tooltip key={o.value} text={o.description}>
                {row}
              </Tooltip>
            ) : (
              row
            );
          })}
          {OPTIONS.map(
            (o) =>
              o.description && (
                <span key={o.value} id={`${uid}-${o.value}`} hidden>
                  {o.description}
                </span>
              ),
          )}
        </div>
      )}
    </div>
  );
}
