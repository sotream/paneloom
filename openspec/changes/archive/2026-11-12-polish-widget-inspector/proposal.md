## Why

The browser check of the merged widget inspector (main 08a87fe) and the designer's notes show five gaps in the Query tab and its copies:

- The SQL is one long line, so "collapse to 5 lines" and the toggle never appear.
- "Copy SQL" starts with a `-- for reading; not meant to be run` line, and the designer wants SQL only.
- "Copy for AI" says what to do with the text but not what the widget shows.
- "Show all" on a bar chart expands to hundreds of bars; the designer proposed switching the same widget to a table instead.
- The designer's polarity value `none` is `neutral` in the contract, and nothing says so.

## What Changes

- **SQL display form** (`packages/data`): a pure `displaySql(sql)` that only re-lays out the compiled SQL, one clause per line. The run result gets `displaySql` next to `sql`; the executed `sql` is untouched. The Query tab shows the display form; the copy texts use it with parameters filled in.
- **Copy SQL** is SQL only: the `-- for reading` header is dropped from `sql`. `forAi` keeps one note line that the SQL is for reading.
- **Copy for AI** gets a "What it shows" block built from `queryDetails`.
- **Show all** on a `BarChart` switches the widget to a table of all fetched rows (the design-system `DataTable`), with "Show as chart" to go back. It replaces the expand-to-all-bars behaviour. View state only.
- **Docs**: `docs/catalog.md` says the designer's `none` is `neutral`.

## Capabilities

### New Capabilities

- `sql-display`: the display form of compiled SQL and where it is used.

### Modified Capabilities

- `copy-for-ai` (add-query-details-and-copy-for-ai): `sql` has no header and is in display form; `forAi` gains "What it shows" and the reading note.
- `widget-inspector` (add-widget-inspector): the Query tab shows the display SQL.
- `frontend-components` (swap-frontend-charts-and-table): "Show all" of a bar chart switches to a table.

## Impact

- `packages/data` (one pure function), `packages/backend` (run result field, `copy.ts`), `packages/frontend` (Query tab, bar chart view state, a table of all rows), `docs/catalog.md`, `docs/api.md`, `docs/ui.md`, `CHANGELOG.md`.
- No migration, no change to the dashboard contract, `version` stays as it is. The run result gains one optional field, and `sql` of the copy route loses its first line (a visible change for a script that parsed the header; none exists in this repository).

## Out of scope

- Polarity on `BarChart`: no visual definition yet (open question in `design.md`).
- Replacing the hand-written `Tabs` with shadcn: the project has no shadcn or Radix and the hand-written `Tabs` matches the Figma measures (`design.md`).
- The prompt writing `assumptions` and polarity (separate change `prompt-assumptions-and-polarity`, needs the eval gate).
- The Edit tab design.
