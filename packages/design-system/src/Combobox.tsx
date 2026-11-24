import { createContext, useContext, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { SearchIcon } from "./icons.js";
import { hasPopover, useTopLayer } from "./popover.js";

type Ctx = { menuId: string; activeId: string | undefined; anchor: React.RefObject<HTMLDivElement | null> };
const Combo = createContext<Ctx>({ menuId: "", activeId: undefined, anchor: { current: null } });

export type ComboboxProps = {
  /** The accessible name (the visible heading above the field may say the same). */
  label: string;
  placeholder?: string;
  value: string;
  onValueChange: (value: string) => void;
  /** Whether the `ComboboxMenu` is shown; the menu is rendered by `children` only then. */
  open: boolean;
  /** Called with `false` by Escape (which then does not reach the dialog) and by leaving the field, and with `true` by an arrow key on a closed menu that has options. */
  onOpenChange?: (open: boolean) => void;
  /** The id of the active option, when the caller drives it; by default the field follows the arrow keys itself. */
  activeId?: string;
  onKeyDown?: (e: KeyboardEvent<HTMLInputElement>) => void;
  disabled?: boolean;
  /** A `ComboboxMenu`. */
  children?: ReactNode;
};

/** The options the arrow keys visit: every option of the menu that is not disabled; section labels and messages are not options. */
const optionsOf = (menu: HTMLElement | null) => [...(menu?.querySelectorAll<HTMLElement>('[role="option"]:not([aria-disabled="true"])') ?? [])];

/**
 * A text field that filters a list under it (the ARIA combobox with a listbox popup). Focus stays in the field; ArrowDown and ArrowUp move the active option
 * (`aria-activedescendant`), Enter chooses it, Escape closes an open menu and is left to the dialog only when it is closed.
 */
export function Combobox({ label, placeholder, value, onValueChange, open, onOpenChange, activeId, onKeyDown, disabled, children }: ComboboxProps) {
  const menuId = useId();
  const anchor = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [own, setOwn] = useState<string | undefined>(undefined);
  const active = open ? (activeId ?? own) : undefined;
  // a new text or a closed menu has no active option
  useEffect(() => setOwn(undefined), [value, open]);
  const list = () => optionsOf(document.getElementById(menuId));

  function onKey(e: KeyboardEvent<HTMLInputElement>) {
    onKeyDown?.(e);
    if (e.defaultPrevented) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      const options = list();
      if (!open) {
        // the menu is closed: open it when the caller has options to show (it answers by rendering the menu)
        onOpenChange?.(true);
        e.preventDefault();
        return;
      }
      if (options.length === 0) return;
      const i = options.findIndex((o) => o.id === active);
      const next = e.key === "ArrowDown" ? (i + 1) % options.length : (i - 1 + options.length) % options.length;
      setOwn(options[i === -1 && e.key === "ArrowUp" ? options.length - 1 : next]?.id);
      e.preventDefault();
    } else if (e.key === "Enter" && open && active) {
      document.getElementById(active)?.click();
      e.preventDefault();
    } else if (e.key === "Escape" && open) {
      onOpenChange?.(false);
      e.preventDefault();
      e.stopPropagation();
    }
  }

  return (
    <div ref={anchor} className="pl-combobox">
      <SearchIcon />
      <input
        ref={input}
        type="text"
        role="combobox"
        aria-label={label}
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-autocomplete="list"
        aria-activedescendant={active}
        autoComplete="off"
        className="pl-combobox__input pl-t-control"
        placeholder={placeholder}
        value={value}
        disabled={disabled}
        onChange={(e) => onValueChange(e.target.value)}
        onKeyDown={onKey}
        onBlur={() => onOpenChange?.(false)}
      />
      <Combo.Provider value={{ menuId, activeId: active, anchor }}>{open && children}</Combo.Provider>
    </div>
  );
}

export type ComboboxMenuProps = { children: ReactNode };

/** The popup of a `Combobox`: a listbox in the top layer under the field, as wide as it, at most 320 px high. It holds `ComboboxOption`s, `MenuSection`s and a `MenuMessage`. */
export function ComboboxMenu({ children }: ComboboxMenuProps) {
  const { menuId, anchor } = useContext(Combo);
  const ref = useRef<HTMLDivElement>(null);
  useTopLayer(ref, anchor, "fit");
  // a listbox must hold an option: while there is only a message (searching, no match) the popup is a plain region, so the role is not claimed with nothing in it
  const [options, setOptions] = useState(true);
  useLayoutEffect(() => setOptions(ref.current?.querySelector('[role="option"]') !== null));
  return (
    <div
      ref={ref}
      id={menuId}
      role={options ? "listbox" : undefined}
      {...(hasPopover() && { popover: "manual" })}
      className="pl-listbox pl-combobox__menu"
      // a press on the menu must not take focus from the field
      onMouseDown={(e) => e.preventDefault()}
    >
      {children}
    </div>
  );
}

export type ComboboxOptionProps = {
  /** A 16 px icon before the text, in `icon-muted`. */
  icon?: ReactNode;
  onSelect: () => void;
  children: ReactNode;
};

/** One row of a `ComboboxMenu`: `surface-sunken` while active (by the arrow keys or the pointer). */
export function ComboboxOption({ icon, onSelect, children }: ComboboxOptionProps) {
  const id = useId();
  const { activeId } = useContext(Combo);
  return (
    <div id={id} role="option" aria-selected={activeId === id} className="pl-option pl-t-control" data-active={activeId === id || undefined} onClick={onSelect}>
      {icon && (
        <span className="pl-option__icon" aria-hidden="true">
          {icon}
        </span>
      )}
      <span className="pl-option__label">{children}</span>
    </div>
  );
}
