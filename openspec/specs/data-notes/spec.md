# data-notes Specification

## Purpose
TBD - created by archiving change empty-results-and-data-notes. Update Purpose after archive.

## Requirements

### Requirement: Notes for partial buckets and missing values

A `LineChart` whose run result has `partialBuckets` with `first` or `last` true SHALL show a `DataNote` with no action that says it in words with the data's dates: "Last <bucket> is partial · data until 25 Mar", "First <bucket> is partial · data from 12 Jan", or, when both ends are cut, "First and last <bucket>s are partial · data 12 Jan – 25 Mar" (an en dash between the dates, no "from" or "until"; dates as "12 Jan", the year added when the data crosses a calendar year). The chart marks the partial ends itself (a dashed segment and a hollow point, see `line-chart`); the note SHALL stay. A widget whose run result has `missing` entries SHALL show, for each of the first two, "<missing> of <total> rows have no <label>" with grouped digits: as the `note` of a `KpiCard` and as a `DataNote` under a `LineChart`, `BarChart` or `DataTable`, stacked with the widget's other notes. The noun SHALL be "rows" (no table has a human name for its records). The label SHALL be, on a `DataTable`, the `label` of the column that shows the first measure of the query with that field, as written; on a `LineChart` and a `BarChart` the same stored label where one exists; with no stored label, and always on a `KpiCard` (its `title` is free text and is never the label of a column), `humanColumn` of the field (`readable-names`: "MRR, $" for `mrr_usd`, "Amount" for `amount`), never the raw name. Nothing SHALL be shown when `missing` is empty or absent.

#### Scenario: A KPI names the column, not its title

- **WHEN** a `KpiCard` titled "Leads" sums `amount` over 3,436 rows and 9 have none
- **THEN** its note reads "9 of 3,436 rows have no Amount", not "9 of 3,436 rows have no Leads"

#### Scenario: A KPI with missing values

- **WHEN** a `KpiCard` titled "Monthly revenue" sums `mrr_usd` over 3,436 rows of `ariel_product_metrics` and 9 have none
- **THEN** its note reads "9 of 3,436 rows have no MRR, $", with no table name, no "mrr usd" and not the title

#### Scenario: A table column with a label

- **WHEN** a `DataTable` column `{ field: "total", label: "Amount, $" }` shows `sum` of `amount` as `total` and 1,100 of 1,500 rows have no amount
- **THEN** its note reads "1,100 of 1,500 rows have no Amount, $"

#### Scenario: No stored label

- **WHEN** a `BarChart` sums `amount` over 1,500 leads and 1,100 have none
- **THEN** its note reads "1,100 of 1,500 rows have no Amount"

#### Scenario: A line chart with no stored label

- **WHEN** a `LineChart` sums `mrr_usd` over 3,436 rows and 9 have none
- **THEN** its note reads "9 of 3,436 rows have no MRR, $" (`humanColumn`, see `readable-names`), with no underscores

#### Scenario: A weekly chart with a partial last week

- **WHEN** the result has `partialBuckets` `{ first: false, last: true, until: "2026-03-25" }` for a week bucket
- **THEN** a note reads "Last week is partial · data until 25 Mar"

#### Scenario: A monthly chart with a partial first month

- **WHEN** the result has `partialBuckets` `{ first: true, last: false, from: "2026-01-14" }` for a month bucket
- **THEN** a note reads "First month is partial · data from 14 Jan"

#### Scenario: Both ends partial

- **WHEN** the result has `partialBuckets` `{ first: true, last: true, from: "2026-01-03", until: "2026-03-25" }` for a week bucket
- **THEN** a note reads "First and last weeks are partial · data 3 Jan – 25 Mar"

#### Scenario: Nothing to say

- **WHEN** `missing` is empty and `partialBuckets` is false or absent
- **THEN** no note is added

### Requirement: The note for several partial periods

When `lastCount` is N, 2 or more, the partial note of a `LineChart` SHALL read "Last N <bucket>s are partial · data until <date>". With a partial first bucket too it SHALL read "First <bucket> and last N <bucket>s are partial · data <from> – <until>". A date that is absent is left out with its words. One partial end reads as before.

#### Scenario: Two partial months

- **WHEN** `lastCount` is 2 for a month bucket and `until` is 2026-12-02, with data crossing a year
- **THEN** the note reads "Last 2 months are partial · data until 2 Dec 2026"

### Requirement: The left-out note

For each `leftOut` entry a widget SHALL show "<count> rows with a negative <label> excluded", or with `zeroToo` "<count> rows with <label> of 0 or less excluded". The label is the stored one, else `humanColumn` of the field in sentence case (`inSentence`). One row reads "1 row". It is shown as the other data notes are.

#### Scenario: Returns

- **WHEN** 54 rows of `amount` were left out
- **THEN** the note reads "54 rows with a negative amount excluded"

### Requirement: Repeat and non-positive notes

A widget SHALL show for each `repeats` entry "<Column> repeats: <rows> rows, <distinct> distinct", and for `nonPositive` "<count> rows have <label> of 0 or less" (`avg`) or "<count> rows have a negative <label>" (`sum`), the label as in 'The left-out note', never the table name. One row reads "1 row has". Nothing is shown for an absent fact.

#### Scenario: A sum with one negative row

- **WHEN** `nonPositive` has count 1 for a `sum` of `amount`
- **THEN** the note reads "1 row has a negative amount"

#### Scenario: A table with a long name

- **WHEN** 54 rows of table `importer_sales_net_gross` have a negative `amount_net`
- **THEN** the note reads "54 rows have a negative amount net"

### Requirement: Order and cap of the data-quality notes

On a chart or a table at most 2 data-quality notes SHALL show. Left-out notes come first. Then: non-positive, missing, repeats when `nonPositive` is for an `avg`; otherwise missing, repeats, non-positive. The partial note does not count and stays first. A `KpiCard` has no such limit: it lists all of them, in "The order of a KPI's notes".

#### Scenario: Left out and missing

- **WHEN** an average on a chart has a left-out fact, a missing fact and a non-positive fact
- **THEN** the left-out note and the non-positive note show

#### Scenario: The same facts on a KPI

- **WHEN** a `KpiCard` has the same three facts
- **THEN** the left-out note shows, the button is "+2 notes", and the popover lists all three

### Requirement: Missing notes for one row and for days

A missing note for one row SHALL read "1 of <total> rows has no <label>". An entry with `days` SHALL read "<missing> rows on <date> have no <label>" for one day, or "<missing> rows on <N> days have no <label>" for several; one row reads "1 row on <date> has no <label>".

#### Scenario: Month end

- **WHEN** `missing` is 2 with `days` `["2026-10-31"]` for `mrr_usd`
- **THEN** the note reads "2 rows on 31 Oct have no MRR, $"

### Requirement: Notes for unusual rows

For each `unusual` entry a widget SHALL show a note: "<count> <noun> are dated after today", or "<count> values of <value> raise the averages" (`agg` `avg`) or "… raise the total" (`sum`), digits grouped, singular for 1. The noun is the table name. It SHALL NOT call the rows errors or change the widget's confidence. These notes follow the partial-buckets note and are outside the limit of two data-quality notes. On a KPI card they are notes like the others (`kpi-card`).

#### Scenario: Future tickets

- **WHEN** the result reports 3 rows of `tickets` after today
- **THEN** a note reads "3 tickets are dated after today"

#### Scenario: Nines in an average

- **WHEN** the result reports 4 rows of 99999 for an `avg`
- **THEN** a note reads "4 values of 99,999 raise the averages"

#### Scenario: A KPI before a decision

- **GIVEN** a KPI card 3 columns wide whose only note is about 3 future tickets with no decision
- **THEN** "3 tickets are dated after today" is whole under the change, with no button

### Requirement: Repeated ids are noted on totals too

The "<Column> repeats" note SHALL also be produced for a widget with a `sum` or `count_distinct` measure, for the same id-like columns and by the same rule as for a widget that counts rows. It SHALL only state the fact: no row is removed and nothing is offered in the chat.

#### Scenario: A total with a duplicated order

- **GIVEN** 117 order rows with 116 distinct `order_id`
- **WHEN** a KPI sums `amount` and another counts distinct `order_id`
- **THEN** both show "Order id repeats: 117 rows, 116 distinct"

### Requirement: Notes for left-out rows

A widget whose query had rows left out SHALL show "<n> <noun> dated after today excluded" or "<n> values of <value> excluded", with `n` counted under the widget's own filters, in place of that finding's unusual-row note. With `n` 0 there is no note. It does not count toward the limit of two data-quality notes. On a KPI card it is one of the notes about rows left out, which come first.

#### Scenario: After Exclude

- **WHEN** 3 future tickets are excluded from a count
- **THEN** its note reads "3 tickets dated after today excluded"

#### Scenario: A range without them

- **WHEN** a date filter already drops those tickets
- **THEN** no note shows

#### Scenario: After Keep

- **WHEN** an editor presses `Keep`
- **THEN** the note "3 tickets are dated after today" stays

### Requirement: The order of a KPI's notes

A `KpiCard` SHALL order its notes: rows left out (the left-out notes and the excluded unusual rows), low confidence, partial period, unusual rows, missing values, repeated records. The note of rows that are 0 or less SHALL come before missing for an `avg` and last otherwise. Notes about rows left out SHALL show together, joined with " · ", and count as shown. Each SHALL start with its number of rows or values. Other widgets keep their order.

#### Scenario: Rows left out first

- **GIVEN** a KPI with low confidence, 52 missing values and 3 future tickets excluded
- **THEN** the order is "3 tickets dated after today excluded", low confidence, missing values

#### Scenario: Two notes about rows left out

- **GIVEN** a KPI with "54 rows with a negative amount excluded", "4 values of 99,999 excluded" and a partial period
- **THEN** the card shows the first two joined with " · ", and the button is "+1 note"

#### Scenario: Unusual rows before a decision

- **GIVEN** a KPI with a partial period and 3 future tickets with no decision
- **THEN** the partial note comes before "3 tickets are dated after today"

### Requirement: The note for rows that are not counted

A widget whose result has `notCounted` SHALL show one note: "<rows> of <total> rows are not counted", then " · data until <until>", " · data from <from>" or " · data <from> – <until>" when those dates are there, then " · only rows where <condition>", the conditions joined with " and " in the words of the empty widget's title. Digits are grouped and dates are written as in the partial note. For one row it reads "is not counted".

#### Scenario: Without VAT

- **WHEN** 948 of 3,044 rows are left out by `vat_included` `eq` false and the rest end on 31 August
- **THEN** the note reads "948 of 3,044 rows are not counted · data until 31 Aug · only rows where vat included is false"

#### Scenario: All dates stay

- **WHEN** the rows that stay have the dates of the whole table
- **THEN** the note has no date part

### Requirement: The place of the not-counted note

The not-counted note SHALL stand before every other note of a chart or table, the partial note included, and outside the limit of two data-quality notes. On a `KpiCard` it belongs to the notes about rows left out. When the partial note of the same widget gives the same date, the not-counted note SHALL leave its date part out. Everyone who can open the dashboard sees it.

#### Scenario: With two other notes

- **WHEN** a bar chart has a not-counted fact, a missing fact and a repeats fact
- **THEN** all three notes show, the not-counted one first

#### Scenario: A viewer

- **WHEN** a viewer opens the dashboard a week later
- **THEN** the note is on the widget
