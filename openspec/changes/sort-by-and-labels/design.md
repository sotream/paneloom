## Context (verified in the repository)

- `BarChart` props: `categoryOrder` (`value_desc`, the default, or `natural`), `top`, `summable`. `barChartModel` sorts by value descending and folds the rest into "Other" unless `categoryOrder` is `natural`, in which case it shows the rows in the order the query returned them (so `query.orderBy` decides). The query's `orderBy` also decides which rows survive the `limit`.
- `DataTable` props: `columns[]` (with `label`), `sort` (`{ field, direction }`, the view's initial order over the fetched rows). Its query has `orderBy`.
- `edit-tab-settings-and-pins`: Sort is one select; a bar chart edits `categoryOrder`, a table the first `orderBy` entry and `props.sort`; the pins are `/props/categoryOrder` (bar) and `/query/orderBy` + `/props/sort` (table). `query-choices` shows "Sort: <text>" for a pinned sort.
- `label-empty-category` (#102, #104): `EMPTY_CATEGORY = "(empty)"` and `categoryText` for the bar category, text cells, line chart x label and filter option.
- Design-system pins and icons use Lucide through `icons.tsx`.

## Decisions

### 1. Sort by

1. **Controls.** The Sort field of the Settings section is a select labelled "Sort by" and, after it, an icon toggle (an `IconButton`). The toggle shows `arrow-down-wide-narrow` when the direction is descending and `arrow-up-narrow-wide` when ascending; pressing it flips the direction (one save). Its accessible name is `Sort direction: <text>` and its tooltip is `<text>`, the present direction: "Highest first" / "Lowest first" for a measure, "Descending" / "Ascending" for a category (the wording of `describeQuery`). The toggle is hidden when "Natural order" is chosen. The pin toggle after the "Sort by" label covers the field as before.
2. **Options.**
   - **BarChart:** the measure (its label: the alias as a person reads it, underscores as spaces), the category (the dimension, alphabetical) and "Natural order".
   - **DataTable:** every measure and dimension alias, by the column label where there is one, else the alias; no "Natural order".
   The option text is the name only; the direction is the toggle.
3. **The contract: use `query.orderBy`, keep `categoryOrder` as it is.** Extending `categoryOrder` (`value_asc`, `alpha_asc`, ...) was rejected: it is a display-only order over the fetched rows, so a sort by a measure would not decide which rows the `limit` keeps (the bar chart's "top N" must be the real top N), and it would add enum values the model and the JSON schema must learn. `query.orderBy` already is the contract for "sorted by", is validated against the aliases, and is what the SQL does. So Sort by writes the query, and for a bar chart also `categoryOrder` so the chart shows that order:
   | choice | `query.orderBy` | `categoryOrder` |
   | --- | --- | --- |
   | measure, descending | `[{ by: measure, dir: desc }]` | `value_desc` (the chart's default: top N and "Other") |
   | measure, ascending | `[{ by: measure, dir: asc }]` | `natural` |
   | category, either direction | `[{ by: dimension, dir }]` | `natural` |
   | Natural order | `[]` | `natural` |
   For a bar chart the control owns the whole `orderBy` (one entry or none). For a table it replaces the first entry and keeps the later ones that do not name the same alias, as before, and sets `props.sort` in step when the alias is a column field.
4. **What the control shows.** Bar chart: `categoryOrder` `value_desc` reads as "the measure, descending" whatever `orderBy` says (it is what the chart does); `natural` reads `orderBy[0]` (the measure or the category and its direction), or "Natural order" when there is none. Table: `orderBy[0]`, or "Sort by" with no choice when there is none. This keeps every stored dashboard readable by the control with no migration.
5. **Pins.** Bar: `/query/orderBy` and `/props/categoryOrder` (the toggle is pressed only when both are pinned); table: `/query/orderBy` and `/props/sort`, as before. `restorePinned` already restores both kinds of path. Existing pins on a bar chart's `/props/categoryOrder` alone read as not pinned for Sort by until the person pins again (the Choices row for a bar sort needs both).
6. **Text elsewhere.** History: `Set "<name>, <direction text>"` for a Sort by change ("Set "Lead count, highest first""), `Set "Natural order"`. Choices row: `Sort: <name>, <direction text>` or `Sort: Natural order`. `currentSortText` in the catalog follows decision 4.
7. **Icons.** The design system exports `SortDescIcon` (`arrow-down-wide-narrow`) and `SortAscIcon` (`arrow-up-narrow-wide`), decorative, 16 px, shown in the `IconButton` story.

### 2. The empty category label

8. **Text:** `(No <label>)`. The label is the name of the field the category comes from, as a person reads it: a table column's `label`; for a bar or line chart the dimension's alias with underscores as spaces; for a `Filter` widget its `label`. It is put in lower case when it is a single capitalised word ("Owner" gives "(No owner)"), and left as written otherwise ("SKU", "Lead source" gives "(No lead source)"). When no label can be found (no dimension in the result) the text is `(No value)`. The words "No" and "value" and the parentheses are constants in `messages.ts` (`noCategory(label?)`). It replaces `EMPTY_CATEGORY`; every place that used it (`label-empty-category`) uses the new text, and "no value" still means `null`, `undefined`, an empty string or whitespace.
9. **Colour.** The label is drawn in the `text-subtle` token: the bar chart's category label (`BarChartRow` gets `empty?: boolean`, `BarRow` adds a class that sets the label colour) and a text cell of a table (`CellValue` gets `{ text, muted: true }`, the cell adds a class). The bar itself stays series-1. The line chart's x label and a `<select>` option keep their normal colour (the axis label is drawn by the chart, the option by the browser). The contrast of `text-subtle` on the widget surface is already tested at 4.5:1 in both themes.
10. **Accessible name.** A bar row's name stays `<category>, <value>`: "(No owner), 11". Tooltips show the same text.

### 3. The history text

11. An AI refine entry reads `Refined: "<request>"` (it was `Changed from "<request>"`); the generation entry keeps `Created from "<request>"`. One constant in `messages.ts`.

### 4. The focus ring after "Change"

12. When "Change" on the direction line, a Title row or a Sort row focuses a Settings control, that control SHALL show the focus ring even though the focus is programmatic and a mouse click preceded it. The code that moves focus marks the element with `data-focus-ring` and removes the mark on its blur; the design system styles it like `:focus-visible` (`box-shadow: var(--pl-ring)`, which equals the `focus-ring-surface` effect token and is tied to it by a test) for `SegmentedControl` segments, `IconButton`, `Button` and the text and select fields of the Edit tab. A keyboard user's own focus ring is unchanged, and a plain mouse click on a segment still shows none.

## Risks / Trade-offs

- A stored bar chart with `value_desc` and an `orderBy` by the category shows the measure as the selected sort (what it draws), while the SQL sorts by the category; saving once makes them agree.
- Sorting a bar chart by a measure ascending turns off "Other" folding (`natural` shows every fetched row); the toggle is how a person sees the smallest first.
- The label of a bar chart's field is the model-written alias; a bad alias gives a bad label.

## Open questions

- For the designer: the tooltip words for a category ("Ascending" / "Descending" or "A to Z" / "Z to A").
- For the designer: whether a time category should say "Oldest first" / "Newest first" (out of scope here).
