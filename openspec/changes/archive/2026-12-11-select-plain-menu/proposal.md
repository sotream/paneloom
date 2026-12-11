## Why

The designer's issue #1029: a Select without `searchable` opens the browser's native menu, which ignores the theme (a light, blurred popup with a blue highlight in the dark theme) and is positioned by the system, so the two kinds of Select look and behave differently.

## What Changes

- Every Select uses the custom `SelectMenu`; without search it is the `plain` variant: no search row, 32 px rows, check on the right, width of the trigger and at least 280 px, no 8-row cap, the height the window allows (opens upward or shrinks and scrolls in a `ScrollArea`).
- Keyboard and screen reader as a native select (arrows, Home, End, typeahead, Enter, Escape, the chosen value announced).
- `SelectInput` without `searchable`, the alert form's selects, the Activity "Event" filter and the inspector's sort setting move to it; the app has no `<select>` left.
- Replaces the requirement "The native select".

## Impact

- `packages/design-system` (`SearchableSelect`, `combobox.css`), `packages/frontend` (`src/ui`, screens that used a native select), Storybook (SearchableSelect page), docs, tests.
