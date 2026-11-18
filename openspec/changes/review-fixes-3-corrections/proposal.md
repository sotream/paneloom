## Why

`review-fixes-3` is merged and not archived, so it is not edited. The designer looked at what #377 and #379 built and answered the questions that were left open (open questions 5 to 7 and tasks 3.4 and 7.3 of `review-fixes-3`). This change records her answers, as MODIFIED deltas by requirement name with the whole text, and carries the code for them in one pull request. The owner approved it.

## What changes

1. **No tile on the first-run Sources page** (`review-fixes-3` task 3.4). The design-system `EmptyState` takes an optional `icon`; without it no tile is drawn. `Sources.tsx` drops its `database` tile, so the first-run page shows only the animated P. The Dashboards empty page keeps its `layout-grid` tile. The pull request carries the `design-system` label so the designer can look.
2. **Copy SQL** is a ghost `s` button with the `copy` icon (`review-fixes-3` task 7.3; `CopyButton` `variant` exists since #377). "Copy for AI" stays secondary.
3. **Inspector SQL.** An identifier is never split mid-word ("ariel_product_metr / ics" today). A long line scrolls sideways inside the SQL block, with a shadow at the edge that has more; the block is a focusable `region` named "Query text" (`tabindex="0"`, as the `DataTable` scroll region). The collapse to 5 lines with "Show full query · N lines" stays. The rules are in `packages/frontend/src/canvas/canvas.css` (`.query-tab__sql` only; the design-system `inspector.css` and `Tabs.tsx` are not touched: the designer owns Tabs and is changing them).
4. **Her five answers.**
   - (a) Dashboards, an editor who is not an admin, with no source: "No data yet" / "Ask an admin to connect a database or upload a CSV file. Then you can create dashboards here.", no button (an admin still gets "Add your data" and the button to Sources). Sources, a person who is not an admin: "No sources yet" and only the first sentence (already the text; recorded).
   - (b) First run, admin: two visible buttons, not a menu: a primary "Connect database" (opens the Connect dialog with PostgreSQL chosen) and next to it "Upload CSV file". The Type switch inside the dialog still waits for `mysql-adapter` 3.5 and is not built.
   - (c) Relative time: under 1 minute reads "just now" (was "now"). The calendar-day rule ("N h ago" only on the same day, "Yesterday" after midnight) was already built in #379 (`relativeTime`, local zone, UTC math on the date parts) and is unchanged.
   - (d) Show query: the accessible name is "Show query for <title>" ("for", not "of"); the tooltip of the icon-only button and any visible text stay "Show query" so voice control works. The frontend builds the string (`canvas/index.tsx`); the design-system default stays "Show query"; the icon-only `ShowQuery` now gives its `IconButton` the tooltip "Show query" whatever its name is.
   - (e) The summary row 6/10 is confirmed (no change). Tabs are hers (no change).

## Capabilities

### Modified Capabilities

- `source-screens`: "The empty Sources page" (of `review-fixes-3`).
- `app-navigation`: "Empty pages" and "Relative time" (of `review-fixes-3`).
- `widget-inspector`: "Query tab" (of `review-fixes-3`).
- `sql-display` (living): "A long line wraps".
- `widget-tools` (living): "Query view" (the accessible name).
- `tooltip` (living): "Tooltip on icon-only buttons".

## Impact

`packages/design-system` (`EmptyState.tsx`, `ShowQuery.tsx`, comment in `WidgetShell.tsx`), `packages/frontend` (`Sources.tsx`, `Dashboards.tsx`, `messages.ts`, `canvas/index.tsx`, `canvas/query-tab.tsx`, `canvas/canvas.css`), tests and a story. Tester files (`packages/backend/test/tester-*.ts`) are not edited; the lines that change are listed in the pull request. No API, store, model or prompt change.
