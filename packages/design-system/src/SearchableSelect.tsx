import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { Combo, ComboboxOption, optionsOf, useComboKeys } from "./Combobox.js";
import { ChevronDownIcon, SearchIcon } from "./icons.js";
import { MenuDivider } from "./Menu.js";
import { MenuMessage, MenuSection } from "./MenuParts.js";
import { hasPopover, useTopLayer } from "./popover.js";
import { MiddleText } from "./MiddleText.js";
import { ScrollArea } from "./ScrollArea.js";
import { usePresence } from "./presence.js";

export type SelectOption = {
  value: string;
  /** The row's text and, by default, what the trigger shows. */
  label: string;
  /** A short text at the right of the row (never cut). */
  trailing?: ReactNode;
  /** Other words that find the row (an old name). */
  terms?: string[];
  /** A second line under the label (`caption`, `text-subtle`); the label then wraps to two lines and is cut in the middle past them. Not with `trailing`. */
  description?: string;
  /** Not choosable (a limit says why in `description`): dimmed, `aria-disabled`, skipped by the arrow keys, a click and Enter do nothing. */
  disabled?: boolean;
  /** The whole text: the `title` of the row and of the trigger. */
  title?: string;
};

/** A row under the list that does something instead of choosing a value (it never changes the value and `onChange` is not called). */
export type SelectAction = { key: string; label: string; icon: ReactNode; onSelect: () => void };

export type SearchableSelectProps<O extends SelectOption = SelectOption> = {
  /** The accessible name: the trigger is named "<label> <value text>", the list by the label. */
  label: string;
  /** In display order. */
  options: O[];
  value: string;
  /** Called once with the chosen value; not called for the current value. */
  onChange: (value: string) => void;
  /** The trigger text of an option; default its label. */
  valueText?: (option: O) => string;
  /** An option above the sections, in none of them and never a search result (a "None" row). */
  leading?: { value: string; label: string };
  /** Values shown first, in a section, while there is no query. */
  suggested?: string[];
  sectionLabels?: { suggested: string; rest: string };
  /** The placeholder and the accessible name of the search field (default `label`). */
  searchLabel?: string;
  /** The text of an empty result; a function gets the trimmed query. */
  noMatch?: string | ((query: string) => string);
  /** Default: case-insensitively, the label, the value or a term contains the query. */
  match?: (option: O, query: string) => boolean;
  id?: string | undefined;
  /** On the trigger button, only so that code can find the field (`[name=...]`); it is a button, so nothing is submitted and there is no hidden input. */
  name?: string | undefined;
  "aria-describedby"?: string | undefined;
  "aria-invalid"?: boolean | "true" | undefined;
  /** Put on the combobox of the open menu (a button cannot carry it). */
  "aria-required"?: boolean | "true" | undefined;
  disabled?: boolean;
  className?: string | undefined;
  /** Present on the trigger: a `Dialog` starts focus on it. */
  "data-autofocus"?: boolean;
  /** Rows under a divider at the end of the menu, kept while searching and when nothing matches. */
  actions?: SelectAction[];
  /** One line pinned under the search field, outside the scrolling list (`caption`, `text-subtle`); not an option, never filtered. The combobox is described by it. */
  note?: string;
  /** The trigger text, in `text-subtle`, while no option is chosen; not an option. */
  placeholder?: string;
  /** `"middle"`: the trigger text is cut in the middle (default `"end"`). */
  truncate?: "end" | "middle";
  /** `"ghost"`: the trigger looks like a ghost `Button` of size `s` (no border, no fill at rest, `surface-hover` on hover, no visible label) with the `leadingIcon`, the value and a chevron; the menu and the keys are unchanged. */
  trigger?: "ghost" | "button";
  /** A 16 px icon before the value of a ghost trigger. */
  leadingIcon?: ReactNode;
  /** The trigger's accessible name when it is not `label` followed by the shown text (a button whose text is its own name). */
  triggerName?: string;
  /** Start open (for a story or a test). */
  defaultOpen?: boolean;
  /** With `defaultOpen`: the text the search field starts with (a story of the results). */
  defaultQuery?: string;
  /**
   * `false`: the plain menu (`SelectMenu` content `plain`): no search row; typing jumps to the first row that starts with what was typed (as a native select does) and
   * never filters; the list is as tall as the window allows and scrolls in a `ScrollArea`. The field stays, visually hidden, for the keys and the screen reader.
   */
  search?: boolean;
};

const defaultMatch = (o: SelectOption, q: string) => {
  const n = q.toLowerCase();
  return [o.label, o.value, ...(o.terms ?? [])].some((t) => t.toLowerCase().includes(n));
};

export type SelectMenuProps<O extends SelectOption = SelectOption> = Pick<SearchableSelectProps<O>, "label" | "options" | "value" | "leading" | "suggested" | "sectionLabels" | "searchLabel" | "noMatch" | "defaultQuery" | "actions" | "note" | "search"> & {
  match: (option: O, query: string) => boolean;
  required?: boolean | "true" | undefined;
  /** The id of the list (the trigger's `aria-controls`). */
  listId: string;
  /** The element the menu is placed under (the trigger). */
  anchor: RefObject<HTMLElement | null>;
  /** False while the exit animation plays. */
  open: boolean;
  onChoose: (value: string | null, action?: SelectAction) => void;
  /** Escape (`refocus`) and Tab ask for it. */
  onClose: (refocus: boolean) => void;
  menuRef: RefObject<HTMLDivElement | null>;
  state: "open" | "closed";
  onAnimationEnd: (e: React.AnimationEvent) => void;
};

type ListProps = { plain: boolean; id: string; role: "listbox" | undefined; "aria-label": string | undefined; style: CSSProperties | undefined; children: ReactNode };
/** The scrolling list of a menu: the plain one is a `ScrollArea` (the same cue as a table), the searchable one a `div` of at most 8 rows. */
function List({ plain, children, ...rest }: ListProps) {
  return plain ? (
    <ScrollArea {...rest} className="pl-select-menu__list">
      {children}
    </ScrollArea>
  ) : (
    <div {...rest} className="pl-select-menu__list">
      {children}
    </div>
  );
}

/**
 * The popup of a `SearchableSelect`: in the top layer under the trigger, a search row (the ARIA `combobox`, focus stays in it), a divider and a list of at most 8 rows. With `search` false it is the plain menu: no search row, no 8-row cap, the list is as tall as the window allows and scrolls.
 * The query is local, so each opening starts empty.
 */
export function SelectMenu<O extends SelectOption = SelectOption>({ listId, label, options, value, leading, suggested, sectionLabels, searchLabel = label, noMatch = "No match", defaultQuery = "", actions, note, search = true, required, match, anchor, open, onChoose, onClose, menuRef, state, onAnimationEnd }: SelectMenuProps<O>) {
  const [query, setQuery] = useState(defaultQuery);
  const noteId = `${listId}-note`;
  const input = useRef<HTMLInputElement>(null);
  const q = query.trim();
  useTopLayer(menuRef, anchor, "fit", true, 16); // space-4 from each side of the window
  // the popup is placed and sized by the effect above, after the scroll area read its first state: it reads again, still before the first paint (no flash of a missing fade)
  useLayoutEffect(() => {
    menuRef.current?.querySelector(".pl-scroll__view")?.dispatchEvent(new Event("pl-scroll-read"));
  }, [menuRef]);
  useEffect(() => input.current?.focus({ preventScroll: true }), []);

  const found = q ? options.filter((o) => match(o, q)) : options;
  const first = suggested?.length && !q ? suggested.flatMap((v) => options.filter((o) => o.value === v)) : []; // in the order of `suggested`
  const sections = first.length > 0 && sectionLabels !== undefined;
  const rest = sections ? options.filter((o) => !first.includes(o)) : found;
  const plain = !search;
  const typed = useRef({ text: "", at: 0 });
  const keys = useComboKeys({
    listId,
    open,
    resetOn: query,
    // the chosen row when nothing is typed (if it is there), else the first match
    // an action is never the first active row: with no option left no row is active until an arrow key
    initial: (all) => {
      const rows = all.filter((r) => !r.hasAttribute("data-action"));
      return (q ? rows[0] : (rows.find((r) => r.getAttribute("aria-selected") === "true") ?? rows[0]))?.id;
    },
    onOpenChange: (o) => !o && onClose(true),
  });
  const row = (o: O) => (
    <ComboboxOption key={o.value} selected={o.value === value} trailing={o.trailing} description={o.description} title={o.title} disabled={o.disabled} onSelect={() => onChoose(o.value)}>
      {o.label}
    </ComboboxOption>
  );
  const none = found.length === 0;
  const lead = leading && !q ? (
    <ComboboxOption key={leading.value} selected={leading.value === value} onSelect={() => onChoose(leading.value)}>
      {leading.label}
    </ComboboxOption>
  ) : null;
  // a plain menu: Home and End, and typeahead (the first row that starts with the typed text, the text kept for 700 ms); a space with nothing typed chooses
  function plainKey(e: KeyboardEvent<HTMLInputElement>): boolean {
    const rows = optionsOf(document.getElementById(listId));
    const go = (to: HTMLElement | undefined) => {
      if (to) {
        keys.setActive(to.id);
        to.scrollIntoView?.({ block: "nearest" });
      }
      e.preventDefault();
      return true;
    };
    if (e.key === "Home") return go(rows[0]);
    if (e.key === "End") return go(rows[rows.length - 1]);
    if (e.timeStamp - typed.current.at > 700) typed.current = { text: "", at: typed.current.at };
    if (e.key === " " && typed.current.text === "") {
      if (keys.active) document.getElementById(keys.active)?.click();
      e.preventDefault();
      return true;
    }
    if (e.key.length !== 1 || e.ctrlKey || e.metaKey || e.altKey) return false;
    typed.current = { text: typed.current.text + e.key.toLowerCase(), at: e.timeStamp };
    const text = typed.current.text;
    const start = Math.max(0, rows.findIndex((r) => r.id === keys.active));
    // one repeated letter cycles through the rows that start with it
    const same = [...text].every((c) => c === text[0]);
    const from = same && text.length > 1 ? start + 1 : start;
    const order = [...rows.slice(from), ...rows.slice(0, from)];
    const key = same && text.length > 1 ? text[0]! : text;
    return go(order.find((r) => (r.textContent ?? "").trim().toLowerCase().startsWith(key)) ?? undefined);
  }
  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Tab") onClose(true); // focus is on the trigger before the browser moves it on
    else if (plain && plainKey(e)) return;
    else keys.onKeyDown(e);
  }

  return (
    <div
      ref={menuRef}
      {...(hasPopover() && { popover: "manual" })}
      data-state={state}
      inert={!open}
      onAnimationEnd={onAnimationEnd}
      className={plain ? "pl-listbox pl-select-menu pl-select-menu--plain" : "pl-listbox pl-select-menu"}
      // a press on the menu must not take focus from the search field
      onMouseDown={(e) => e.preventDefault()}
    >
      <div className={search ? "pl-select-menu__search" : "pl-select-menu__search pl-sr"}>
        <SearchIcon />
        <input
          ref={input}
          type="text"
          role="combobox"
          aria-label={searchLabel}
          aria-expanded={true}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={keys.active}
          aria-describedby={note ? noteId : undefined}
          aria-required={required}
          autoComplete="off"
          spellCheck={false}
          className="pl-combobox__input pl-t-control"
          placeholder={searchLabel}
          value={plain ? "" : query}
          onChange={(e) => !plain && setQuery(e.target.value)}
          onKeyDown={onKeyDown}
        />
      </div>
      {search && <MenuDivider />}
      {note && (
        <p id={noteId} title={note} className="pl-select-menu__note pl-t-caption">
          {note}
        </p>
      )}
      <Combo.Provider value={{ menuId: listId, activeId: keys.active, setActive: keys.setActive, anchor: anchor as RefObject<HTMLDivElement | null> }}>
        {/* a listbox must hold an option: while there is only the message it is a plain region. The options scroll; the actions stay in the listbox but are pinned (`position: sticky`) at its bottom, so they never scroll out of sight. */}
        <List
          plain={plain}
          id={listId}
          role={none && !actions?.length ? undefined : "listbox"}
          aria-label={none && !actions?.length ? undefined : label}
          style={actions?.length ? ({ "--pl-select-actions": `calc(${actions.length} * var(--size-control-m) + var(--space-2) + 1px)` } as CSSProperties) : undefined}
        >
          {none ? (
            <MenuMessage kind="empty">{typeof noMatch === "function" ? noMatch(q) : noMatch}</MenuMessage>
          ) : sections ? (
            <>
              {lead}
              <MenuSection label={sectionLabels.suggested}>{first.map(row)}</MenuSection>
              {rest.length > 0 && <MenuSection label={sectionLabels.rest}>{rest.map(row)}</MenuSection>}
            </>
          ) : (
            <>
              {lead}
              {found.map(row)}
            </>
          )}
          {actions && actions.length > 0 && (
            <div className="pl-select-menu__pinned">
              <div role="presentation" className="pl-menu-divider" />
              <div role="group" className="pl-select-menu__actions">
                {actions.map((a) => (
                  <ComboboxOption key={a.key} action icon={a.icon} onSelect={() => onChoose(null, a)}>
                    {a.label}
                  </ComboboxOption>
                ))}
              </div>
            </div>
          )}
        </List>
      </Combo.Provider>
    </div>
  );
}

/**
 * A select for one value from a long list (a time zone): the trigger looks like the closed native select; it opens a `SelectMenu` with a search field. ARIA: the trigger is a
 * `button` (`aria-haspopup="listbox"`), the search field is the one `combobox`. Typing filters and never changes the value; Enter or a click chooses.
 */
export function SearchableSelect<O extends SelectOption = SelectOption>({ label, options, value, onChange, valueText, leading, suggested, sectionLabels, searchLabel = label, noMatch = "No match", actions, note, placeholder, truncate = "end", trigger: triggerKind, leadingIcon, triggerName, match = defaultMatch as (option: O, query: string) => boolean, id, name, disabled = false, className, defaultOpen = false, defaultQuery, search = true, ...aria }: SearchableSelectProps<O>) {
  const uid = useId();
  const [open, setOpen] = useState(defaultOpen);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const presence = usePresence<HTMLDivElement>(open);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  const close = (refocus: boolean) => {
    setOpen(false);
    if (refocus) trigger.current?.focus();
  };
  const choose = (v: string | null, action?: SelectAction) => {
    close(true);
    if (action) action.onSelect();
    else if (v !== null && v !== value) onChange(v);
  };
  const current = leading && leading.value === value ? (leading as O) : options.find((o) => o.value === value);
  const text = current ? (valueText ?? ((o: O) => o.label))(current) : (placeholder ?? "");
  const middle = truncate === "middle" && text !== "";
  // `"button"`: a ghost `Button` of size `s` that holds only its text (named by `triggerName`) and opens the same menu; no chevron
  const bare = triggerKind === "button";
  const ghost = triggerKind === "ghost" || bare;
  return (
    <div ref={root} className={`pl-searchable${ghost ? " pl-searchable--ghost" : ""}`}>
      <span id={`${uid}-name`} hidden>
        {label}
      </span>
      <button
        ref={trigger}
        type="button"
        id={id}
        name={name}
        disabled={disabled}
        aria-labelledby={triggerName === undefined ? `${uid}-name ${uid}-value` : undefined}
        aria-label={triggerName}
        title={current?.title}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? `${uid}-list` : undefined}
        aria-describedby={aria["aria-describedby"]}
        aria-invalid={aria["aria-invalid"]}
        data-autofocus={aria["data-autofocus"] ? "" : undefined}
        className={(ghost ? ["pl-button", "pl-button--ghost", "pl-button--s", "pl-searchable__trigger", "pl-t-control", className] : ["pl-field-native", "pl-searchable__trigger", "pl-t-control", className]).filter(Boolean).join(" ")}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            setOpen(true);
          }
        }}
      >
        {ghost && leadingIcon}
        <span id={`${uid}-value`} className="pl-searchable__text" data-placeholder={!current && placeholder ? "" : undefined}>
          {middle ? <MiddleText text={text} oneLine overlay /> : text}
        </span>
        {!bare && <ChevronDownIcon className="pl-icon pl-searchable__chevron" />}
      </button>
      {presence.mounted && (
        <SelectMenu
          listId={`${uid}-list`}
          label={label}
          options={options}
          value={value}
          leading={leading}
          suggested={suggested}
          sectionLabels={sectionLabels}
          searchLabel={searchLabel}
          search={search}
          required={aria["aria-required"]}
          noMatch={noMatch}
          actions={actions}
          note={note}
          defaultQuery={defaultQuery}
          match={match}
          anchor={trigger}
          open={open}
          onChoose={choose}
          onClose={close}
          menuRef={presence.ref}
          state={presence.state}
          onAnimationEnd={presence.onAnimationEnd}
        />
      )}
    </div>
  );
}
