## Why

Browser check of `data-quality-notes` on the helpdesk seed: a KPI that averages `resolution_minutes` shows only "16 of 400 tickets have no resolution minutes". For an average the missing values are already left out correctly, while the 23 rows of 0 or less really skew the number, so that note is the more important one, and it is hidden because missing comes first and a KPI shows one line. The non-positive query is also skipped when two notes are already known. The text "have a resolution minutes of 0 or less" reads wrong.

## What Changes

- **Order by measure.** For a widget whose non-positive fact is for an `avg` field: non-positive, then missing, then repeats. For a `sum` or a plain count: missing, then repeats, then non-positive (as now). At most 2 data-quality notes per widget stay; a KPI shows the first.
- **The second extra query for an `avg`.** It always runs for an `avg` field (its note is first in the order and always fits in the two), no longer only when fewer than two notes are known. For a `sum` the rule stays: only when fewer than two notes are known.
- **Text.** The avg note drops the article: "23 tickets have resolution minutes of 0 or less". The sum note stays "... have a negative <field>".

## Capabilities

### Modified Capabilities

- `widget-run` (see `data-quality-notes`): when the non-positive query runs.
- `data-notes` (see `data-quality-notes`): the order and the avg text.

## Impact

- `packages/backend/src/api/run-extras.ts` (the skip rule), `packages/frontend` (`canvas/data-notes.ts`, `messages.ts`), tests, `docs/api.md`, `docs/ui.md`, `CHANGELOG.md`.
- One more single-row aggregate against the source for a widget with an `avg` field and two known notes (still at most two extras per run, within the run's remaining time).

## Out of scope

- Anything else in `data-quality-notes`: the id-like rule, the cap of two, the KPI one line, people-only display, no prompt change.
