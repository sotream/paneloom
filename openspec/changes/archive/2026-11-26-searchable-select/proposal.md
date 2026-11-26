## Why

Issue #713 (the designer, 25 November). The report dialog's Time zone is a native select of about 420 raw IANA ids ("Europe/Kiev", "America/Argentina/Buenos_Aires"), in the browser's order, with no search. The designer drew a searchable Select: city names, the UTC offset beside each, the viewer's zone first and a search field (Figma file W4Mo7g2KGL29K7iuzp0V5u: Select · searchable 615:24168, SelectMenu set 615:24257, examples 615:24258 and 615:24322, report dialog 471:9916).

## What Changes

- **The searchable select** (`form-components`, ADDED as six requirements: the select, its props, trigger, popup, search and list, options, keys): `SelectInput` takes `searchable`; it then renders the new design-system `SearchableSelect`: a trigger that looks like the closed native select and a `SelectMenu` popup (a search row, a divider, a listbox of at most 8 rows, sections with no query, a flat list with a query, an empty message). `ComboboxOption` gets `trailing` (a short text, tabular figures, never truncated) and `selected` (a check slot kept in every row). Keyboard of the ARIA combobox: focus stays in the search field, the arrow keys move the highlight, Enter chooses, Escape and Tab close with no change, typing never changes the value. Without `searchable` the select stays native.
- **The report dialog** (`alerts-screens`, MODIFIED): Time zone is the searchable select.
- **The time zone field** (`alerts-screens`, ADDED as "Time zone rows", "Time zone labels and order", "Time zone search" and "Stored and saved time zones"): the rows (current IANA names through a checked-in rename table, so `Europe/Kiev` shows as Kyiv), the label (the city), the trailing offset ("UTC+2", "UTC+5:30", "UTC−3"), the order, "Your time zone" / "All time zones", the trigger text "Kyiv · UTC+2", search by city, id, old name and offset, and what a stored old name shows and saves.
- No new dependency: no shadcn, Radix or cmdk (design decision 1).

## Impact

- Specs: `form-components`, `alerts-screens` (added by `alerts-ui`, not yet living).
- Code later, after approval: `packages/design-system/src/SearchableSelect.tsx` (new), `Combobox.tsx` (`ComboboxOption` props, the arrow-key logic shared), `styles/combobox.css`, `index.ts`; `packages/frontend/src/ui/index.tsx` (`SelectInput` `searchable`), `packages/frontend/src/time-zones.ts` (new), `screens/report-dialog.tsx`; a Storybook story; `docs/design-system.md`.
- Unchanged: the API and the server's time zone check (it accepts the old and the current names), the native select of every other field, the Reports list row (it still shows the stored id).
- Order: archive after `alerts-ui`, `alerts-ui-corrections`, `alerts-review-448`, `share-ui` and `report-dialog-prefilled`. The MODIFIED "The report dialog" is built on `report-dialog-prefilled`'s version (the newest). The ADDED `form-components` requirements ("The searchable select" and the five after it) refer to "The native select" (`alerts-review-448`), "The read-only select" (`report-dialog-prefilled`) and "Combobox and ComboboxMenu" (`share-ui`).
- Out of scope: country search, the currency select and the Ask AI data source select (the next users; the props are generic so they need no change to the component).
