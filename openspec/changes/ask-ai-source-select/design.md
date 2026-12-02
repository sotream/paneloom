## Context

The composer of Ask AI (`packages/frontend/src/chat/panel.tsx`) shows the source picker on a draft and on a stored dashboard that is still empty. With sources it is a native `SelectInput` "Data source" with a disabled first option "Choose a source" while none is chosen; with none, an admin (the panel gets `onAdded` only for an admin) sees `AddSource` (the "Add source" menu of Sources and its dialogs) and anyone else the line "Ask an admin to connect a database or upload a CSV file.". `screens/Dashboard.tsx` puts the source last used in this browser (`LAST_SOURCE_KEY`) first.

The design system already has the searchable select of the time zone and the currency: `SearchableSelect`, its popup `SelectMenu` (search row, `MenuDivider`, a list of `ComboboxOption` rows, `MenuMessage` `empty` when nothing matches) and `useTopLayer`, which places the popup above the trigger when there is more room there. Figma calls the row "MenuItem"; in code the row of a `SelectMenu` is `ComboboxOption`. The action menus (`Menu`, `MenuItem` of `Menu.tsx`) are not touched.

The designer's decisions in #759 are final. This document records how they map onto the code and the few choices the issue leaves to the engineer.

## Decisions

1. **Reuse `SearchableSelect`, extend it.** The picker is `SelectInput` with `searchable`, like the time zone and the currency. Three optional props are added to the design system, and none changes an existing caller: `description` on an option (the second line), `actions` on the select (the block under the list), and `truncate: "middle"` with `placeholder` on the trigger. Time zone and currency pass none of them and stay as they are.

2. **The name wraps at separators.** The name gets a break opportunity after each `_`, `-` and `.` (a `<wbr>` after the character, or the same with a zero-width space in the rendered text, never in the value or the `title`); a space breaks as usual. A run of more than one line with no such character may break anywhere (`overflow-wrap: anywhere`) so the row never overflows.

3. **The middle cut is measured.** CSS can only cut at the end. Where the name needs more than two lines (in a row) or more than one (in the trigger), the component measures it and replaces characters in the middle with "…", keeping about as many characters at the end as at the start, so the end (a version, a date, an extension) stays. It is measured again when the width changes. The full name is the `title` and the accessible name, never the cut text.

4. **Natural order in the browser.** `Intl.Collator` with `numeric: true` and `sensitivity: "base"` over the names, ties by id. The remembered last used source only existed to put one source first; with one alphabetical list it has no use, so `LAST_SOURCE_KEY` and its reads and writes go. The "Choose a source" rule (no default when the choice is ambiguous) is unchanged.

5. **The type is matched through `terms`.** Each option carries the source's `type` and its engine label as terms (`csv`, `CSV`; `postgres`, `PostgreSQL`; `mysql` and `MySQL` or `MariaDB` by flavor), so the default match of `SearchableSelect` finds "csv" and "postgres" with no new matcher. The meta numbers are not matched.

6. **The actions are options in a group of their own.** For the keyboard to reach them from the search field, as the designer wants them to be a way out of an empty search, the actions are `role="option"` rows in a `role="group"` under the `MenuDivider`, after the source rows, with no check slot and with the leading icon of `ComboboxOption`. The list stays a `listbox` while it holds an action, also with no match (the message is `presentation` inside it). With no match no row is active, so Enter in the search field does nothing; ArrowDown makes "Upload CSV…" active. Without `actions` the existing no-match state (a plain region, no option) is unchanged.

7. **The dialogs are those of Sources.** An action calls `AddSourceDialog` of `screens/Sources.tsx` with `csv` or `postgres` (the dialogs "Upload CSV" and "Connect PostgreSQL", titles unchanged). On success the panel gets the source as it does today through `onAdded` on a draft: it is added to the list and chosen. On a stored dashboard that is still empty, the new source is chosen through the same path as a source picked from the list (the existing move of the dashboard). Cancel or Escape in the dialog closes it, the value is unchanged and focus goes to the trigger.

8. **Who sees the actions.** Only an admin: the panel shows them when it may add a source, which today is `onAdded`, given only to an admin. The empty stored dashboard gets the same for an admin, as the designer drew one picker and named no exception.

9. **Database meta waits for a count.** A CSV row reads "CSV · <rowCount> rows" from `dataset.rowCount`, already in `GET /sources` (en-US grouping, "1 row" for one). A database row reads the engine ("PostgreSQL", "MySQL", "MariaDB", the words of the Sources list) and, once the source view carries `tableCount`, "· <n> tables" ("1 table"). `tableCount` is the open item of the proposal.

10. **The placeholder.** "Choose a source" is the trigger text while there are sources and none is chosen. It is not an option and cannot be chosen again. It uses `text-subtle`, as the placeholder of the search field; the designer checks this in the built app.

11. **Heights.** A two-line row is taller than `size-control-m`; the list keeps its 256 px maximum and scrolls, so it holds fewer than 8 two-line rows. The action block is inside the scrolling list, after the rows, so it is reached by scrolling or by the arrow keys; a short list shows it at once.

## Rejected alternatives (from #759)

- **One line, meta at the right** (like the trailing UTC offset of the time zone): the meta is never cut, so the name gets about 120 px ("Sales CRM — pro…").
- **Name cut at the end, meta as a second line** (equal row heights, the engineer's earlier proposal): it hides the end of the name, which is the part where data files differ.
- **Sections "Recent" and "All sources", sorted by last use**: with 4 to 8 sources an alphabetical list is more predictable.
- **For zero sources, a select with an empty list and only the actions**: the existing "Add source" button (admin) and the line (others) stay.

## Not here

- Illustration 8 (Ask AI, 240×160) is part of `empty-state-illustrations` (PR #753).
- The labels of the empty Sources page are renamed in `empty-state-illustrations`.

## Risks

- The middle cut measures text in the browser; a test in jsdom cannot see the layout. The cut is a pure function of the text and a fit test, unit-tested with a stub measure, and the browser suite checks the drawn rows.
- `tableCount` may lag behind the database until the next introspection. It is a hint in a menu, not a figure in a widget.
