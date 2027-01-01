## 1. Catalog

- [ ] 1.1 Add the optional widget key `unasked` (indexes into `query.filters`) with its validation; regenerate the exported JSON schema; describe it in `docs/catalog.md`. `DASHBOARD_VERSION` stays.
- [ ] 1.2 `storedAssumptions` in `reading.ts`: leave out a whole "all dates" sentence when the query has a filter. Its type now needs `query`; update the callers (`choiceRows`, `packages/frontend/src/chat/model.ts`).

## 2. Backend: the mark

- [ ] 2.1 New `asked-filters.ts`: a pure function `unaskedFilters(widget, previous, texts)` with the rules of `asked-filters`; unit tests for each scenario and each failure case of the design.
- [ ] 2.2 `chat.ts`: collect the typed messages since the last finished turn, skip a message equal to an option of the question before it, set or clear `unasked` on every widget of a `changes` answer before the stored and the new widgets are compared. Kept widgets keep their mark.
- [ ] 2.3 `generate.ts`: the same for `generate` and the point edit, with the request text.
- [ ] 2.4 `packages/model/src/prompt.ts`: leave `unasked` out of `<dashboard>`, `<widget>` and `<others>`. A test pins that the messages are byte for byte those of the same dashboard without the key.

## 3. Backend: the count

- [ ] 3.1 `run-extras.ts`: `notCounted` from two aggregates (count, min, max of the date column), through the existing `execute` with its deadline. Match the marked conditions of the stored widget by value in the query that ran, because a dashboard filter can replace or add one. Cleaning filters stay with `leftOut`.
- [ ] 3.2 Unit tests, and one integration case on a table with a boolean basis column (fictional data). Add the field to the OpenAPI document and `docs/api.md` where the other facts are.

## 4. Frontend

- [ ] 4.1 `types.ts`, `messages.ts` (`notCountedNote`), `canvas/data-notes.ts`: the text and the place. The condition text is the one `emptyTitle` uses (export it, do not copy it).
- [ ] 4.2 If the KPI notes of #1280 are merged, check that the note is in its "rows left out" group.

## 5. Check

- [ ] 5.1 Run the `verify` skill and `pnpm -r typecheck`.
- [ ] 5.2 In the running app: ask for total sales on a file with two bases, pick an option, and read the note on the card and on the chart, also as a viewer.
