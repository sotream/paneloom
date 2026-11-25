## Context

Input: issue #713 and the Figma nodes it names, read through the Figma MCP (the descriptions of Select 252:1821, SelectMenu 615:24257, MenuItem 253:1829, MenuSection 510:13798, MenuMessage 510:13806 and MenuDivider 377:3976, and the drawn rows of 615:24168). Only design decisions are taken from them.

Today (`main` at a457766c): `report-dialog.tsx` renders Time zone with `SelectInput` (a native `select` in `span.pl-select`) of `zones()`: the stored zone, the browser's zone and `Intl.supportedValuesOf("timeZone")`, each shown as its raw id. The design system has `Combobox` / `ComboboxMenu` / `ComboboxOption` (a text field with a listbox popup in the top layer, ArrowDown/ArrowUp with `aria-activedescendant`, Enter, Escape kept from the dialog), `MenuSection`, `MenuMessage`, `MenuDivider`, `LevelSelect` (a button that opens a listbox with a check on the current value) and `useTopLayer` (`popover.ts`).

What the browsers report (checked in Node 26, the same V8 as Chrome): `Intl.supportedValuesOf("timeZone")` gives 418 ids and uses CLDR's older names for 18 renamed zones (`Europe/Kiev`, `Asia/Calcutta`, `Asia/Saigon`, `America/Buenos_Aires` …) and has no `UTC`; `resolvedOptions().timeZone` of `Europe/Kyiv` is `Europe/Kiev`. Firefox and Safari report the current IANA names. Both names are accepted by `Intl.DateTimeFormat`, and so by the server's `isTimeZone`.

## Decisions

1. **No shadcn, Radix or cmdk.** The Figma text says "shadcn Popover + Command" as the designer's reference for the behaviour. The repository has none of them (no Tailwind, no Radix in any `package.json`), and adding three runtime packages for one popup would bring a second styling and focus system next to ours, more supply-chain surface for a self-hosted image, and a second way to draw a popover. Every piece already exists here: the top layer (`useTopLayer`, used by `ComboboxMenu`, `LevelSelect` and `Tooltip`), the combobox keys and `aria-activedescendant` (`Combobox`), sections and messages. The behaviour she lists (focus in the search, arrows, Enter, Escape, Tab, typing never changes the value, check slot reserved like shadcn's `SelectItem` indicator) is specified one for one. No visual detail depends on cmdk, so nothing is asked.
2. **Where the parts live.** Figma's `Select searchable` is the code's `SelectInput searchable` (the forms' select, which already holds the native and the read-only states), so the prop she names exists. The component itself is `SearchableSelect` in the design system, with Figma's `SelectMenu` as its popup, because the next users (currency, the Ask AI source) are in other screens. Figma's `MenuItem` inside a list with a selection is the code's `ComboboxOption` (`role="option"`); the action `MenuItem` (`role="menuitem"`) gets no `trailing` and no check slot, since no action menu needs them (designer question 1).
3. **One keyboard implementation.** The arrow-key and Enter handling of `Combobox` is moved into a shared hook used by both, so the search field of a `SelectMenu` behaves exactly like the Share picker; the trigger opens with the keys of `LevelSelect`. The search field is the `combobox`; the trigger is a `button` with `aria-haspopup="listbox"` named "<label> <value>" (as `LevelSelect`), not a second `combobox`, so a screen reader meets one combobox at a time.
4. **`aria-selected` marks the chosen value.** In the `SelectMenu` the check and `aria-selected="true"` are on the chosen row, as in `LevelSelect` and her description ("options role=option aria-selected"); the highlight is `aria-activedescendant`. `ComboboxOption` without `selected` keeps today's meaning (the active row), so Share is unchanged.
5. **Rename table, no data dependency.** The labels must not depend on the browser's naming, so `time-zones.ts` holds `ZONE_RENAMES`, the 18 IANA `backward` renames that V8 still reports, plus `Europe/Uzhgorod` and `Europe/Zaporozhye` (merged into Kyiv) for stored values. It is a checked-in object, not a package; a unit test checks that each pair is accepted and has the same offset in January and July. `Intl` cannot do this itself: V8 canonicalises to the old name. A zone missing from the table only keeps its browser label ("Kiev" if V8 ever adds a rename), which the test makes visible when the table is updated.
6. **What is saved.** A choice saves the current IANA name, so a report made in Chrome and one made in Firefox store the same id and the Reports row reads "Europe/Kyiv". A stored old name is kept until the person picks another zone: choosing the same zone under its current name sends no `timezone` (it would reschedule the next send for nothing, `PATCH /reports` "a changed … timezone schedules the next send from now"). Owner question 1.
7. **Offsets are computed once per open dialog**, from `Intl.DateTimeFormat(…, { timeZoneName: "longOffset" })` ("GMT+05:30") for today's date, and formatted "UTC+5:30", "UTC−3", "UTC+0". A zone's offset that changes with summer time shows today's.
8. **A `UTC` row when the browser has none** (V8 lists no `UTC` and no `Etc/*`): reports in UTC are common, and the alert jobs already store `UTC`. Label "UTC", trailing "UTC+0". Designer question 2.
9. **Search** is plain substring matching over the label, the current name, the old names and the `_`-as-space forms, plus one regular expression for offsets; it runs on about 420 rows per key press, which needs no index.

## Non-goals

- Country search, currency, the Ask AI source select (the props are generic; each later user is its own change).
- The Reports list row and the job rows keep showing the stored id ("Europe/Kiev"); showing "Kyiv · UTC+2" there is a later delta if wanted.
- The action `Menu` and its `MenuItem` do not change.
- No API change.

## Open questions

For the owner:

1. Save the current IANA name on a choice and keep a stored old name until another zone is chosen (decision 6)? Recommendation: yes; the alternative, saving whatever the browser lists, stores `Europe/Kiev` from Chrome and `Europe/Kyiv` from Firefox for the same choice.
2. Add the `UTC` row when the browser lists none (decision 8)? Recommendation: yes; otherwise a Chrome user cannot pick UTC at all, and it is one row.

For the designer (to batch on #713):

1. The reserved check slot and `trailing` are specified for options of a list with a selection only (SelectMenu, LevelSelect-style lists), not for action menus (Dashboard actions, Add source), where no row is ever checked and a blank 16 px at the right would only narrow the labels. Recommendation: keep action menus as they are.
2. The zero offset: "UTC+0" (so "+0" finds it and the column lines up), and a "UTC" row labelled "UTC" with "UTC+0" beside it, trigger "UTC · UTC+0". Recommendation: "UTC+0"; if the repeated "UTC" reads badly, the UTC row could show no trailing text.
3. The trigger text style: Figma draws the value in `body-strong`, the code's select uses `control`, as decided for the native select (`report-dialog-prefilled` design, "the code's `pl-field-native` uses `control`, which stays"). Recommendation: keep `control`, so the searchable and the native selects of one form look the same.
