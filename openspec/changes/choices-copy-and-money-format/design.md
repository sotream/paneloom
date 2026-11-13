## Context (verified in the repository)

- The badge fallback is `SET_BY_A_PERSON = "Set by a person"` in `packages/frontend/src/messages.ts`, used when the choices route returns `by: null` or the request failed (`query-tab.tsx`). `docs/ui.md` and the merged `query-choices` spec name it.
- `buildForAi` (`packages/backend/src/copy.ts`) prints `Choices:` and `- <text> (AI)` or `- <text> (set by a person)` for each `choiceRows(widget)` row. `choiceRows` returns assumptions, direction lines, and pinned Title and Sort rows, each with `who` (`ai` or `you`); the Period row only when asked for, and Copy for AI does not ask.
- `formatValue(v, "currency", { decimals, unit, currency, whole })` (`charts/format.ts`): the widget's `unit` first, else the source's currency through `Intl.NumberFormat` with the currency's own digits (or exactly `decimals`; `whole` drops them for a crowded axis), else the plain number. The KPI card, the bar chart (values and "Show all"), the table's `currency` columns and the line axis call it.
- The design-system `KpiCard` draws `value` in a `<p>` with no tooltip. `Tooltip` shows its text after 500 ms of hover and at once on keyboard focus, and gives the one child it wraps `aria-describedby` while shown.
- The Query tab's "Result" row reads `<rowCount> rows` (plus `· first N rows only` when truncated), so one row reads "1 rows".

## Decisions

### 1. The fallback badge text

1. `SET_BY_A_PERSON` becomes `SET_MANUALLY = "Set manually"`. The badge reads "You" for the caller's own pin, "Set by <name>" for another known person, and "Set manually" when no author is known or the request failed. Nothing else changes (the filled pin and the "You" styling stay). The merged `query-choices` spec is not edited; this change supersedes its fallback wording.

### 2. Copy for AI: two groups

2. `choiceGroups(widget)` in `@paneloom/catalog/reading` returns `{ user: ChoiceRow[], ai: ChoiceRow[] }` from `choiceRows(widget)` (no period): `user` holds the rows with `who` `you`, `ai` the others, each in the order of `choiceRows`. It is the one source for Copy for AI, so the groups cannot drift from the Choices rows.
3. The copied text, where "Choices:" was (after "What it shows:" and before the SQL note), is, for each non-empty group in this order:
   ```
   Set by the user (keep):
   - <row text>
   AI assumptions (check):
   - <row text>
   ```
   The headings are exactly "Set by the user (keep):" and "AI assumptions (check):". The row text is the Choices row text without a suffix (a pinned Title reads "Title: Won leads", a pinned Sort "Sort: Lead count, highest first"). There is no name anywhere. A group with no rows is left out with its heading, and with no rows at all there is no section. There is no blank line between the two groups.
4. Existing tests that pin "Choices:" or the suffixes are updated (`copy.test.ts`, `copy.integration.test.ts`), and `docs/ui.md` and `docs/api.md` say it.

### 3. Money formatting

5. **A KPI card and a bar label: digits by size.** For a value shown in the source's currency (no widget `unit`, no explicit `decimals`), the fraction digits are shown only when `|value| < 1000`: "€12.50" and "€999.99" keep them, "€1,344,500" and "€1,000" do not (the digits are dropped by rounding to a whole number, not truncated: 1000.60 reads "€1,001"). No K or M abbreviation is added. A widget's explicit `decimals` still wins (it sets exactly that many digits), and a `unit` keeps its own path (`<unit> <number>`). With no currency and no unit the plain number is unchanged. The rule is per value, in `formatValue` as the option `fraction: "auto"`.
6. **Bar labels: an assumption for the designer to confirm.** The same per-label rule applies to a bar chart's value labels, so one chart can read "€1,344,500" next to "€890.40". The alternative, one format for the whole chart (as for a table column), is listed as the open question; per label is what was asked for the KPI and the simplest to explain.
7. **A table currency column: one format per column.** If any value of the column (every fetched row, not only the shown ones) has a non-zero fraction in the currency's own digits, every value in the column shows the currency's fraction digits ("€1,200.00", "€890.40"); otherwise none ("€1,200", "€890"). The decision is made over the rows the table has, in `dataTableModel`, and passed as `fraction: "full"` or `"none"`; `decimals` does not exist for a column, a `unit` does not apply to a column (the formatter is unchanged for those). A row that has no value stays "–".
8. **The line axis keeps its current rule** (no fraction digits once the largest tick reaches 1,000).
9. **The exact value.** The exact text of a value is the currency format with the currency's own fraction digits (`fraction: "full"`): "€1,344,500.00".
   - **Tooltip on the KPI value.** The design-system `KpiCard` gets `valueTitle?: string`; when it is given and differs from `value`, the value is wrapped in `Tooltip` with that text. For the tooltip to be reachable from the keyboard, the value element then takes `tabIndex={0}` (the DS tooltip rule: shown at once on keyboard focus, dismissed with Esc, `aria-describedby` while shown); with no `valueTitle`, or a text equal to the value, nothing changes and there is no extra tab stop. The frontend passes `valueTitle` only for a currency KPI whose digits were cut.
   - **The inspector.** The Query tab's "Result" row for a widget that returns a single row of a currency KPI reads `1 row · €1,344,500.00` (the row count, a middle dot, the exact text), shown when it differs from the card's value. The singular "1 row" is fixed for every widget (it read "1 rows"); other widgets and other KPIs are unchanged. The row stays in "Query details", below Limit, where "Result" already is.
10. **Texts and constants** (the middle dot, "row", "rows", the heading words of the copy) are constants in `messages.ts` and `copy.ts`.

### 4. Tests

11. `choiceGroups` (both groups, one group, none, the period never); the copied text for a mixed widget (exact lines), for only AI rows, only user rows, none, no name; the badge text for an unknown author and a failed request; `formatValue` `fraction` (auto: 12.5, 999.99, 1000, 1000.6, 1344500, negative values, `decimals` wins, `unit` path unchanged, no currency unchanged; full and none); the table column rule (a fraction anywhere gives digits everywhere, none gives none, the dash for a missing value); the bar labels per value; `KpiCard` `valueTitle` (the tooltip on hover and on keyboard focus, the tab stop only when it differs); the Result row ("1 row", the exact text, a truncated result, a non-KPI widget).

## Risks / Trade-offs

- A per-label rule can mix formats inside one bar chart (decision 6).
- A KPI value with a tooltip is a tab stop; it exists only when the exact value differs from the shown one.
- Rounding to a whole number above 1,000 hides cents; the tooltip and the Result row give the exact value.
- Anyone who read the old "(AI)" and "(set by a person)" suffixes in pasted text sees different headings; the new wording is the designer's.

## Open questions

- For the designer: bar labels per label (as specced) or one format per chart.
- For the designer: whether the Result row's exact value should also be shown for a KPI that is not a currency (default: no).
