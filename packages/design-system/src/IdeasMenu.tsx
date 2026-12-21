import { Fragment, useLayoutEffect, useState, type RefObject } from "react";
import { ChatTypeIcon } from "./Chat.js";
import { Combo, ComboboxMenu, ComboboxOption } from "./Combobox.js";
import { MenuMessage, MenuSection } from "./MenuParts.js";

/** One idea: a ready request of the source with the catalog type that draws its icon (`KpiCard`, `LineChart`, `BarChart`, `DataTable`). `id` is the DOM id of its option. */
export type IdeaRow = { id: string; text: string; type: string };
/** A group of rows under a label ("Numbers"); a section with no `label` is a flat list. */
export type IdeasSection = { label?: string; rows: readonly IdeaRow[] };

export type IdeasMenuProps = {
  /** The message field the menu opens above (as wide as it, its left edge at the field's). */
  anchor: RefObject<HTMLElement | null>;
  open: boolean;
  /** The id of the active row; the field names it with `aria-activedescendant`. */
  activeId: string | undefined;
  onActiveChange(id: string): void;
  onPick(row: IdeaRow): void;
  sections: readonly IdeasSection[];
  /** What the person typed after the "/"; a new query keeps the menu in place while its rows change. */
  query: string;
  /** `rows`, `loading` ("Loading ideas…"), or the text of an `empty` message (a menu with no row). */
  status: "rows" | "loading" | (string & {});
  /** The id of the listbox (the field's `aria-controls`). */
  id: string;
};

/**
 * The popup of the ideas menu of a message field: the surface of the `SelectMenu` popup without its search row (the field is the search), built from `ComboboxMenu`, `MenuSection`
 * and `MenuMessage`. In the top layer above its anchor, as wide as it, at most 256 px of rows and at most the room on its side less `space-4`; it has no focus (the field keeps it and names the
 * active row) and a press on it does not move focus. A menu that holds only a message is no listbox, and the message is read politely.
 */
export function IdeasMenu({ anchor, open, activeId, onActiveChange, onPick, sections, query, status, id }: IdeasMenuProps) {
  const rows = status === "rows";
  // a menu mounted together with its anchor finds the anchor's ref empty (a child's effects run before the parent's ref is set): it is drawn from the next pass on
  const [mounted, setMounted] = useState(false);
  useLayoutEffect(() => setMounted(true), []);
  useLayoutEffect(() => {
    if (open && rows && activeId) document.getElementById(activeId)?.scrollIntoView?.({ block: "nearest" });
  }, [open, rows, activeId]);
  if (!open || !mounted) return null;
  return (
    <Combo.Provider value={{ menuId: id, activeId, setActive: onActiveChange, anchor: anchor as RefObject<HTMLDivElement | null> }}>
      <ComboboxMenu className="pl-ideas" label="Ideas" scrollRegion above={{ reserve: 16, key: `${status}\n${query}\n${sections.map((s) => s.rows.length).join(",")}` }}>
        {status === "loading" ? (
          <MenuMessage kind="loading">Loading ideas…</MenuMessage>
        ) : !rows ? (
          <div role="status" aria-live="polite">
            <MenuMessage kind="empty">{status}</MenuMessage>
          </div>
        ) : (
          sections.map((s, i) => {
            const items = s.rows.map((r) => (
              <ComboboxOption key={r.id} id={r.id} icon={<ChatTypeIcon type={r.type} />} title={r.text} onSelect={() => onPick(r)}>
                {r.text}
              </ComboboxOption>
            ));
            return s.label ? (
              <MenuSection key={s.label} label={s.label}>
                {items}
              </MenuSection>
            ) : (
              <Fragment key={i}>{items}</Fragment>
            );
          })
        )}
      </ComboboxMenu>
    </Combo.Provider>
  );
}
