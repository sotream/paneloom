## Context

Four answers from the designer, each checked against the code before writing this.

## Decisions

1. **Cancelled widget.** Today `useRuns` sets `{ status: "cancelled" }` and the frame draws `ready` with the body "Cancelled." and its own Retry; the shell has no cancelled state. Reading: use the shell's `empty` state, which already has `emptyTitle`, `emptyDetail`, `emptyCentred` and `emptyAction` (the empty-period state uses them): `emptyTitle` "Query cancelled", `emptyDetail` "You stopped it after <n> s.", `emptyCentred`, `emptyAction` `{ label: "Retry" }`. The elapsed time needs a fact the state does not keep: `cancel` records `elapsedMs` (now minus `startedAt`) in the cancelled `WState`. `<n>` is whole seconds, rounded, at least 1; a widget cancelled while queued (no `startedAt`) says "You stopped it." The header keeps the title and Show query; the table toggle and the filter note stay off, as today.
2. **A cancel never shows old rows.** A re-run (a filter changed, the definition changed after a refine was applied) that is cancelled drops the previous result today and keeps doing so: rows fetched for another filter or another query must not sit under the new one (`canvas` spec, "never the old rows under the new filter"). So the card is "Query cancelled" with Retry. If the designer meant that the old data should stay visible after a cancelled re-run, that contradicts that rule and is a product decision: flagged in the pull request.
3. **Refine.** The refine form's Cancel aborts the `edit` request (`tools.tsx`, `ctl.current.abort()`); the server then drops the model call and saves no version, so the widget, its saved version and its data stay as they were, and the card never shows the cancelled state for a refine. There is no gap in behaviour, only no test: one is added.
4. **Week header.** The headers of both chart tables are the aliases of the result columns. For a dimension with a `week` bucket the header reads "Week of" (the cells are `bucketDate`, "1 Dec 2025"); other buckets and other columns keep the alias. One small function for the header, used by both tables.
5. **Table toggle: no gap.** Checked: the glyph is lucide `Table2`, the button sits between Show query and Edit (`WidgetShell`), it exists only for `LineChart` and `BarChart` (the frame passes `tableToggle` for those two), pressed is `aria-pressed="true"` with `color-accent-wash` (`.pl-icon-button[aria-pressed="true"]`, the same fill as the pressed Show query), and the tooltip and `aria-label` are both "Show as table" (`IconButton` shows the `aria-label` as its tooltip). The `design-system` test of `tableToggle` gets a tooltip assertion.
6. **Hidden columns: no gap.** Checked: `columnWidths().hidden` is `columns.length - kept.length`, so the columns dropped by the cap of 8 are counted, and `DataTable` writes "N columns hidden" from it. The existing test asserts `hidden` for 10 columns with mixed priorities, none renders the note for 10 priority-1 columns: one is added. The catalog allows at most 8 columns in a `DataTable` widget, so this only arises for the design-system component used directly.

## Risks / Trade-offs

- Whole seconds: a run stopped after 0.4 s reads "1 s", never "0 s".

## Open questions

- Decision 2: whether the designer wants the old data to stay after a cancelled re-run (flagged, default as above).
