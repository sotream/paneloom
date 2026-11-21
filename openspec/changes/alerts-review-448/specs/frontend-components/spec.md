## MODIFIED Requirements

### Requirement: Bar chart is the design-system component

A `BarChart` widget SHALL render the design-system `BarChart`, and SHALL show only the rows that fit the height of its body: no row reaches into the widget's padding, and nothing is cut by the frame. The widget SHALL measure its body as a `DataTable` widget does (a box that takes the body's height, out of the flow, read with a `ResizeObserver`), and SHALL count the rows with `visibleBarCount` of the design system ("Bars that fit"). The value text SHALL be formatted with `yFormat`. The frontend SHALL NOT draw its own bar chart.

With `n` categories, `limit` the widget's `top` (no limit when unset) and `height` the measured body height:

- **`categoryOrder` `value_desc`** (the default), sorted largest first. When `n` ≤ `limit` and `visibleBarCount(height, n)` is `n`, every category SHALL be shown with no note. Otherwise the rows are `visibleBarCount(height, n)` when `n` ≤ `limit`, or the rows that fit above a note (`visibleBarCount(height, Infinity)`) when `n` > `limit`; the kept categories are those rows less one for a `summable` widget (its "Other · M categories" row takes the last row), at most `limit`, never below 0, cut by `foldOther`. The note SHALL say "Top <kept> of <n> categories; the rest summed as Other" for a summable widget and "Top <kept> of <n> categories" otherwise, with the action "Show all".
- **`categoryOrder` `natural`**: the rows keep the order the query returned, `top` is not applied and nothing is folded. When `visibleBarCount(height, n)` is below `n`, the first that many rows SHALL be shown with the note "<shown> of <n> categories" and the action "Show all"; otherwise every row and no note.
- **Before the height is known** (the first render, or no `ResizeObserver`): `value_desc` is cut to `top` (7 when unset, `DEFAULT_TOP`) with the notes above, and `natural` shows every row with no note, as before this change.

"Show all" switches the widget to the table of every fetched row ("Show all switches a bar chart to a table").

#### Scenario: A 6×4 widget with more categories than fit

- **GIVEN** a summable `BarChart` widget 6 columns wide and 4 rows high, `top` unset, whose body measures 250 px
- **WHEN** its query returns 12 categories
- **THEN** 6 rows and one "Other · 6 categories" row are shown, the note says "Top 6 of 12 categories; the rest summed as Other" with "Show all", and the last row ends above the widget's 20 px bottom padding

#### Scenario: Everything fits

- **GIVEN** the same widget
- **WHEN** its query returns 8 categories
- **THEN** 8 rows are shown and there is no note

#### Scenario: Summable

- **WHEN** a summable widget has more categories than the rows that fit its body
- **THEN** the last row is "Other · M categories" with the rest summed, the kept categories are the rows that fit less one (at most `top`), and the note says "Top <kept> of <n> categories; the rest summed as Other" with the action "Show all"

#### Scenario: Not summable

- **GIVEN** the same widget, not summable
- **WHEN** its query returns 12 categories
- **THEN** 7 rows are shown, nothing is summed, and the note says "Top 7 of 12 categories" with "Show all"

#### Scenario: `top` is a maximum

- **GIVEN** the summable 6×4 widget with `top` 3
- **WHEN** its query returns 12 categories
- **THEN** 3 rows and "Other · 9 categories" are shown, and the note says "Top 3 of 12 categories; the rest summed as Other"

#### Scenario: A 6×3 widget

- **GIVEN** a summable widget 6 columns wide and 3 rows high, whose body measures 162 px
- **WHEN** its query returns 6 categories
- **THEN** 3 rows and "Other · 3 categories" are shown with the note, and no row is cut by the frame

#### Scenario: Natural order

- **GIVEN** a `natural` widget whose body measures 250 px
- **WHEN** its query returns 12 categories
- **THEN** the first 7 rows in the order returned are shown, with the note "7 of 12 categories" and "Show all"

#### Scenario: The height is not known yet

- **WHEN** a summable widget with 16 categories and `top` unset renders before its body is measured
- **THEN** 7 rows and one "Other · 9 categories" row are shown with the note "Top 7 of 16 categories; the rest summed as Other"

#### Scenario: Show all

- **WHEN** the user chooses "Show all"
- **THEN** the widget switches to the table of every fetched row ("Show all switches a bar chart to a table")
