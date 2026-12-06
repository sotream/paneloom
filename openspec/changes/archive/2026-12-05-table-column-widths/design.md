## Decisions

### Designer decisions (issue #854, https://github.com/sotream/paneloom/issues/854)

**Decision: a column is as wide as its longest value, within a min and a max; name-like columns at most 280 px.** "A column is as wide as its longest value, header included, within a min and a max. Name-like columns: max 280 px; past that the text wraps."
Why: stated in the issue: page tables stretch to the full width and share the spare width between the text columns, so short columns end up far apart (View data: the column name about 300 px from its "Hide from model" switch; Reports: "Daily ops" about 500 px from its schedule).
Rejected: none stated.

**Decision: a two-line cell is measured by the longer line.** "A cell with two lines (a name and a secondary line under it) is measured by the longer of the two lines."
Why: stated in the issue: the name cells carry a secondary line (host, time zone), so one line alone would mis-measure the column.
Rejected: none stated.

**Decision: at most one fill column.** "A table has at most one fill column, and only where the content is long running text. It takes the spare width."
Why: stated in the issue: the first text column getting a double share spreads the short columns apart; only long running text needs the spare width.
Rejected: none stated.

**Decision: a table without a fill column does not stretch and sits at the start.** "A table without a fill column is as wide as its columns and sits at the start of the content (left edge). It never stretches."
Why: stated in the issue: with sample values off View data is three short columns spread over 1200 px.
Rejected: none stated.

**Decision: identifiers wrap after `_`.** "Identifiers (snake_case table and column names) wrap after `_` (`<wbr>` after each underscore), never mid-word, never truncated."
Why: stated in the issue: names are identifiers and must stay whole and readable when the 280 px maximum is passed.
Rejected: none stated (never mid-word and never truncated are stated as the limits).

**Decision: tables of the same kind on one page share widths.** "Tables of the same kind stacked on one page share column widths, computed from the longest value across all of them, so columns line up between sections (View data: one table per source table)."
Why: stated in the issue: so the columns line up between the sections.
Rejected: none stated.

**Decision: overflow keeps today's behaviour.** "When the content is wider than the container, today's behaviour stays (horizontal scroll; DataTable drops columns by priority)."
Why: stated in the issue: the rule is about spare width, not about narrow windows.
Rejected: none stated.

**Decision: the table inside a widget is out of scope.** "Out of scope: the table inside a widget. A widget has a fixed size and the table fills it."
Why: stated in the issue: a widget has a fixed size and the table fills it.
Rejected: none stated.

**Decision: the per-table fill columns.** View data (`SourceOverview.tsx`, app `Table`): Samples, none when sample values are off, widths shared across the source's tables. Activity (`.pl-activity`, `ActivityRow`): Event. Access tokens (once it is a table, #528), Webhooks, Alerts, Reports (`JobTable`): none; the name column (Name / Destination / Alert / Report) sizes to content up to 280 px; Reports: Schedule sizes to content too, its longest text is "Mon, Tue, Wed, Thu, Fri, Sat at 08:30", the time zone under it is at most an IANA name.
Why: stated in the issue: the fill column is where the content is long running text (Samples, Event); the others are short.
Rejected: none stated.

Design references (read from the issue, not re-measured): View data frames 773:9199 (fill = Samples) and 773:9386 (no fill, 424 px wide), `ColumnRow` 773:8905; Reports frame 472:11058; row components `TokenRow` 773:8505, `WebhookRow` 469:9814, `AlertRow` 469:9690, `ReportRow` 469:9784, `ActivityRow` 661:26570. Their fixed widths are a snapshot of the rule for the mockup data.

## Engineering decisions

- Values the issue leaves open are taken from the code:
  - the width estimate is 7 px per character (`CHAR_WIDTH`) plus 16 px of padding (`CELL_PADDING`), as `contentWidth` in `table.ts`; the header adds 20 px only where the header has a sort arrow (the page tables have none);
  - the minimum of a content column is 72 px (`MIN_CONTENT_WIDTH`);
  - the minimum of the fill column is 120 px (`MIN_TEXT_WIDTH`);
  - the maximum is 280 px for every column that is not the fill column and not an icon or switch column; the old 120 px content maximum belongs to the widget table and stays there. Columns of an icon, a switch or the ⋯ keep their fixed size.
- `columnWidths` is the widget table's and is untouched (rule 8). The issue names it as the source of the stretching; the page tables stretch through `width: 100%` and `table-layout: fixed` in CSS, which is what changes. The constants may be exported from `table.ts` for the estimate; the function is not reused.
- The column-width estimate (pure function in the design system, unit-tested: given the columns, their lines and an optional fill column it returns the widths) serves View data, where the app `Table` uses `table-layout: fixed` with a `colgroup` and the same function is called with the rows of all the source's tables so they share widths (rule 6; browsers cannot share widths across tables). The jobs and activity tables use the browser's own auto layout instead: a cell box is `width: max-content` with `max-width: 280px` and `min-width: min-content`, so a column is exactly as wide as its longest line up to 280 px and wraps past it; a single word longer than 280 px widens its column (never cut, never overlapping). The Activity table is `width: 100%` and its non-Event columns ask for `width: 1%`, so Event takes the rest.
- In View data a single unbroken identifier longer than the column maximum (Postgres allows 63 characters without an underscore) breaks anywhere (`overflow-wrap: anywhere`, scoped to the identifier), because a fixed-layout cell cannot widen; it is never truncated. Identifiers with underscores break after `_` first.
- The identifier helper (`<wbr>` after each underscore) is a small design-system function used for table and column names in View data.
- Cells wrap instead of ellipsis in these tables (`white-space: normal`, `overflow-wrap: normal`), a row is at least 56 px (jobs, activity) and grows. Where a name has no underscore or space it is not broken (`overflow-wrap: normal`); the column's 280 px maximum then lets a very long word widen the cell rather than break it. This follows "never mid-word".
- Overflow: the existing `.table-wrap` scroll and the `jobs-table` media queries stay as they are.
- Relation: page layout and the content width (#855) set the container the tables sit in and are written separately; this change states the table inside the container only. #528 turns Access tokens into a table; this change lists it with no fill column and nothing more.
