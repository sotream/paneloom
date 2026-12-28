## MODIFIED Requirements

### Requirement: Options with a description line

A `ComboboxOption` SHALL take an optional `description` (Figma MenuItem). The row then shows the label (`body`, `text-default`, at most two lines) over the description (`caption`, `text-subtle`, one line, cut at the end), the check slot centred at the right, at least `size-control-m` high; the list keeps its maximum height and scrolls. A row without `description` is unchanged. `description` and `trailing` SHALL NOT be used together in one list.

#### Scenario: Two lines

- **WHEN** a menu shows the rows "orders.csv" with the description "CSV · 30,534 rows" (chosen) and "CRM" with "PostgreSQL"
- **THEN** each row shows its label in `body` / `text-default` and under it the description in `caption` / `text-subtle`, only "orders.csv" shows the check at the right, and the accessible name of the first is "orders.csv CSV · 30,534 rows"

#### Scenario: Wrapping and the middle cut

- **GIVEN** a 280 px menu
- **WHEN** it shows a row whose label is "monthly_sales_by_region-2024.final.csv", and one whose label is "quarterly_revenue_export_all_regions_final_reviewed_by_finance_2024-Q3_v12.csv"
- **THEN** the first wraps onto two lines at one of `_`, `-` or `.` with no word broken; the second shows two lines with an "…" inside them and ends with "v12.csv", and its `title` is the whole label

#### Scenario: Time zone and currency keep one line

- **WHEN** the Time zone and the currency menus are opened
- **THEN** their rows have one line, the trailing text at the right and no description

#### Scenario: Contrast and checks

- **WHEN** the Storybook stories of a menu with description rows (closed, open, a long label, chosen) are checked in the light and the dark theme
- **THEN** `text-subtle` on `surface-popover` and on `surface-hover` is at least 4.5:1, the a11y check (axe) passes with no new allowlist entry, and the layout check passes

## ADDED Requirements

### Requirement: Where a two-line label breaks

The label SHALL break at a space first. It SHALL break after `_`, `-` or `.` only inside a part without spaces that is longer than the line, and elsewhere only when a piece between those is. A label that does not fit two lines SHALL be cut in the middle with "…", again when the width changes. The row's `title` is the option's whole text and its accessible name the whole label and the description.

#### Scenario: A date in a name

- **WHEN** a row's label is "Importer sales net gross 27-12-2026" and does not fit on one line
- **THEN** it breaks at a space and "27-12-2026" stays whole
