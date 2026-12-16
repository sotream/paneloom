## Why

A source cannot be renamed (issue #1080, https://github.com/sotream/paneloom/issues/1080, by the designer). "Replace file" keeps the old name, so after `sales_Q3.csv` becomes `sales_Q4.csv` the source is still "sales_Q3", and a name taken from a file name leaves cards such as "Report snapshot 8633…" with no way to fix them. The key is immutable and is what dashboards store, so a rename cannot break one.

## What Changes

- Source card ⋯ menu: "Rename" first, then Currency…, Replace file (CSV only), Access…, a divider, Delete source.
- Rename edits the name in place on the card (as the dashboard card's Rename): text selected, Enter or blur saves, Escape cancels, focus returns to the name, an empty or unchanged name saves nothing. The ⋯ stays visible while the input has focus.
- `PATCH /api/v1/sources/{id}` accepts `name` (same rule as on create) as well as `currency`; admin only. Names need not be unique.
- One `settings` activity entry, "Renamed source <old> to <new>"; older entries keep their text; no dashboard version.
- The new name shows wherever the name shows (card, dashboard meta line, Source filter, Ask AI source select, Copy for AI).
- Not in this change: any change to the key, a rename dialog, a pencil on the source page, unique names.

## Impact

- Specs: `sources-api` ("A source has an optional currency", "The key of a source is derived from its name" modified; "A source can be renamed" added), `source-screens` ("A source card" modified; "Renaming a source in place" added), `audit-log` ("A renamed source is recorded" added).
- Code: `packages/backend/src/api/sources.ts`, `packages/design-system/src/SourceCard.tsx`, `styles/cards.css`, `packages/frontend/src/screens/Sources.tsx`, `api.ts`, `messages.ts`, `ui/ui.css`, Storybook `SourceCard.stories.tsx`.
- Tests that pin the old contract change on purpose (listed in `tasks.md`): the "key never changes" scenario (`{ name }` was `400`) and the menu-order tests.
