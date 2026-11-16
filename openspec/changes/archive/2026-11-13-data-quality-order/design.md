## Context (verified in the repository)

- `data-quality-notes` (merged, implemented in #134 and #135) fixes the note order as missing, repeats, non-positive and runs the non-positive aggregate only when fewer than two data-quality notes are known (`packages/backend/src/api/run-extras.ts`, `packages/frontend/src/canvas/data-notes.ts`, `messages.ts`).
- `nonPositive.negativeOnly` is false exactly for an `avg` field, so the frontend can tell the measure from the run result alone.

## Decisions

1. **Order by measure.** When `nonPositive` is present and `negativeOnly` is false (an `avg`), the order is non-positive, missing, repeats; otherwise missing, repeats, non-positive. The cap of 2 data-quality notes, the separate partial-buckets note and the KPI's one line (the first) do not change. Reason: the nulls of an average are already excluded from it, the non-positive rows skew it.
2. **The skip rule.** The non-positive aggregate runs for an `avg` target whatever the known notes (its note is first and fits in the cap); for a `sum` target it runs only when fewer than two data-quality notes are known from the first aggregate, as before. Everything else about the extras is unchanged: at most two per run, after the main query, the remaining time only, no budget unit, no audit row, a failure leaves the fact out.
3. **Text.** avg: `<count> <noun> have <field> of 0 or less` (field with underscores as spaces, digits grouped); sum unchanged.
4. **Tests.** Order for avg and for sum/count (including a KPI showing the first); with missing and repeats known an avg still gets `nonPositive` and a sum does not; the integration case on the helpdesk seed (a count-and-avg widget with 16 missing, repeats and 23 rows of -1 now has `nonPositive`); the avg text.

## Risks / Trade-offs

- A widget with an `avg` field and two known notes now costs one more aggregate, within the run's remaining time.

## Open questions

- None.
