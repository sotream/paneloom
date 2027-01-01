## Why

A widget can leave out part of the data and not say so: "Total sales without VAT" shows 14,597,786 while 948 of 3,044 rows are missing, and Choices says that all dates are covered (https://github.com/sotream/paneloom/issues/1305). Today only a filter that drops negative values gets a note.

## What Changes

- Code marks each filter of a widget that the person did not ask for in their own words. An answer picked from our options is not their own words.
- A run counts the rows those filters leave out, and the dates of the rows that stay.
- The widget says it: "948 of 3,044 rows are not counted · data until 31 Aug · only rows where vat included is false".
- Choices no longer shows a sentence that all dates are covered when the query has a filter.

No prompt text, tool text or model call changes: **no billed eval run**. No database migration: the mark is an optional key of the widget, an additive change.

The answer buttons with row counts are the separate change `answer-coverage`. The order of the notes of a KPI card and its "+1 note" button belong to #1280.

## Capabilities

### New Capabilities

- `asked-filters`: which filters of a widget a person asked for, decided by code.

### Modified Capabilities

- `dashboard-description`: the optional widget key `unasked`.
- `widget-run`: the fact `notCounted`.
- `data-notes`: the note and its place.
- `widget-assumptions`: the sentence about all dates.

## Impact

`packages/catalog` (schema, `reading.ts`, exported JSON schema), `packages/backend/src/api` (`chat.ts`, `generate.ts`, `run-extras.ts`, one new file for the word check), `packages/model/src/prompt.ts` (only to keep the new key out of the prompt), `packages/frontend/src` (`types.ts`, `messages.ts`, `canvas/data-notes.ts`), `docs/catalog.md`, `docs/ui.md`. At most two more single-row aggregate queries for a widget that has such a filter.
