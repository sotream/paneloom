import { createContext, useContext, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { CheckIcon, SearchIcon } from "./icons.js";
import { MiddleText } from "./MiddleText.js";
import { hasPopover, useTopLayer } from "./popover.js";

type Ctx = { menuId: string; activeId: string | undefined; setActive: (id: string) => void; anchor: React.RefObject<HTMLDivElement | null> };
export const Combo = createContext<Ctx>({ menuId: "", activeId: undefined, setActive: () => {}, anchor: { current: null } });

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
export const optionsOf = (menu: HTMLElement | null) => [...(menu?.querySelectorAll<HTMLElement>('[role="option"]:not([aria-disabled="true"])') ?? [])];

/**
 * The keys of an ARIA combobox with a listbox popup, shared by `Combobox` and the search field of a `SelectMenu`: ArrowDown and ArrowUp move the active option
 * (`aria-activedescendant`, wrapping, kept in view), Enter clicks it, Escape closes an open popup and does not reach a dialog. The active option is reset when
 * `resetOn` or `open` changes, to `initial(options)` when given. `onOpenChange(true)` is asked by an arrow key on a closed popup.
 */
export function useComboKeys({ listId, open, resetOn, activeId, initial, onOpenChange }: { listId: string; open: boolean; resetOn: unknown; activeId?: string | undefined; initial?: (options: HTMLElement[]) => string | undefined; onOpenChange?: ((open: boolean) => void) | undefined }) {
  const [own, setOwn] = useState<string | undefined>(undefined);
  const active = open ? (activeId ?? own) : undefined;
  const list = () => optionsOf(document.getElementById(listId));
  // a new text or a closed popup has no active option, unless the caller names a first one (the options are in the DOM by now)
  useLayoutEffect(() => {
    setOwn(open ? initial?.(list()) : undefined);
  }, [resetOn, open]);
  // the first active option is kept in view too
  useLayoutEffect(() => {
    if (open && initial && own) document.getElementById(own)?.scrollIntoView?.({ block: "nearest" });
  }, [open, resetOn, own === undefined]);

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      const options = list();
      if (!open) {
        // the popup is closed: open it when the caller has options to show (it answers by rendering the popup)
        onOpenChange?.(true);
        e.preventDefault();
        return;
      }
      if (options.length === 0) return;
      const i = options.findIndex((o) => o.id === active);
      const next = e.key === "ArrowDown" ? (i + 1) % options.length : (i - 1 + options.length) % options.length;
      const to = options[i === -1 && e.key === "ArrowUp" ? options.length - 1 : next];
      setOwn(to?.id);
      to?.scrollIntoView?.({ block: "nearest" });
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
  return { active, setActive: setOwn, onKeyDown };
}

/**
 * A text field that filters a list under it (the ARIA combobox with a listbox popup). Focus stays in the field; ArrowDown and ArrowUp move the active option
 * (`aria-activedescendant`), Enter chooses it, Escape closes an open menu and is left to the dialog only when it is closed.
 */
export function Combobox({ label, placeholder, value, onValueChange, open, onOpenChange, activeId, onKeyDown, disabled, children }: ComboboxProps) {
  const menuId = useId();
  const anchor = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const keys = useComboKeys({ listId: menuId, open, resetOn: value, activeId, onOpenChange });
  const { active } = keys;

  function onKey(e: KeyboardEvent<HTMLInputElement>) {
    onKeyDown?.(e);
    if (!e.defaultPrevented) keys.onKeyDown(e);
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
      <Combo.Provider value={{ menuId, activeId: active, setActive: keys.setActive, anchor }}>{open && children}</Combo.Provider>
    </div>
  );
}

export type ComboboxMenuProps = {
  children: ReactNode;
  /** The menu sits above its anchor (the ideas menu of a message field); `reserve` px stay free on its side, and a new `key` places it again. */
  above?: { reserve: number; key?: unknown };
  /** An extra class (`pl-ideas`) and the accessible name of the listbox. */
  className?: string;
  label?: string;
  /** A menu that scrolls and holds nothing focusable (the field names the active row) is itself `tabindex="0"`, as axe's `scrollable-region-focusable` asks. The caller closes the menu on Tab before focus moves, so it is never really a stop, and a press on it is prevented. */
  scrollRegion?: boolean;
};

/** The popup of a `Combobox`: a listbox in the top layer under the field, as wide as it, at most 320 px high. It holds `ComboboxOption`s, `MenuSection`s and a `MenuMessage`. */
export function ComboboxMenu({ children, above, className, label, scrollRegion }: ComboboxMenuProps) {
  const { menuId, anchor } = useContext(Combo);
  const ref = useRef<HTMLDivElement>(null);
  useTopLayer(ref, anchor, "fit", true, 0, above);
  // a listbox must hold an option: while there is only a message (searching, no match) the popup is a plain region, so the role is not claimed with nothing in it
  const [options, setOptions] = useState(true);
  useLayoutEffect(() => setOptions(ref.current?.querySelector('[role="option"]') !== null));
  return (
    <div
      ref={ref}
      id={menuId}
      role={options ? "listbox" : undefined}
      aria-label={options ? label : undefined}
      tabIndex={scrollRegion ? 0 : undefined}
      {...(hasPopover() && { popover: "manual" })}
      className={className ? `pl-listbox pl-combobox__menu ${className}` : "pl-listbox pl-combobox__menu"}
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
  /** A short text at the right of the label (a UTC offset): `text-subtle`, tabular figures, never cut. */
  trailing?: ReactNode;
  /** In a list with a chosen value: the row keeps a 16 px check slot at its right end (the check drawn only when true) and `aria-selected` follows it, not the active row. */
  selected?: boolean;
  /** A second line in `caption` / `text-subtle`, cut at the end. With it (and a string label) the label wraps to two lines (breaks after `_`, `-`, `.`, a space) and is cut in the middle past that. */
  description?: string;
  /** The whole text, the row's `title` (for a label that is cut). */
  title?: string;
  /** A fixed `id`, for a caller that names the active row itself (`aria-activedescendant`); by default a generated one. */
  id?: string;
  /** An action under the list: `aria-selected="false"`, and not a row the list starts on. */
  action?: boolean;
  /** Not choosable: `aria-disabled`, dimmed, no hover, skipped by the arrow keys; a click and Enter do nothing. The `description` still shows (why it is off). */
  disabled?: boolean;
  onSelect: () => void;
  children: ReactNode;
};

/** One row of a `ComboboxMenu`: `surface-hover` while active (by the arrow keys or the pointer). */
export function ComboboxOption({ icon, trailing, selected, description, title, action, disabled = false, onSelect, children, id: given }: ComboboxOptionProps) {
  const generated = useId();
  const id = given ?? generated;
  const { activeId, setActive } = useContext(Combo);
  const active = activeId === id && !disabled;
  const two = description !== undefined && typeof children === "string";
  return (
    <div
      id={id}
      role="option"
      aria-selected={action ? false : (selected ?? active)}
      aria-disabled={disabled || undefined}
      aria-label={two ? `${children} ${description}` : undefined}
      title={title}
      className={two ? "pl-option pl-option--two pl-t-control" : "pl-option pl-t-control"}
      data-active={active || undefined}
      data-action={action || undefined}
      onClick={disabled ? undefined : onSelect}
      onMouseMove={() => !disabled && !active && setActive(id)}
    >
      {icon && (
        <span className="pl-option__icon" aria-hidden="true">
          {icon}
        </span>
      )}
      {two ? (
        <span className="pl-option__body">
          <MiddleText text={children} className="pl-option__name pl-t-body" />
          {/* the space keeps the visible text ("CRM PostgreSQL") inside the accessible name; a flex column draws none */}
          {" "}
          <span className="pl-option__desc pl-t-caption">{description}</span>
        </span>
      ) : (
        <span className="pl-option__label">{children}</span>
      )}
      {trailing !== undefined && <span className="pl-option__trailing">{trailing}</span>}
      {selected !== undefined && <span className="pl-option__check">{selected && <CheckIcon />}</span>}
    </div>
  );
}
