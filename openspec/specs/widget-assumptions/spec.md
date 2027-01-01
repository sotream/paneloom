# widget-assumptions Specification

## Purpose
TBD - created by archiving change add-query-details-and-copy-for-ai. Update Purpose after archive.

## Requirements

### Requirement: Assumptions

A widget SHALL accept an optional `assumptions`: at most 6 sentences of 1 to 160 characters that pass the catalog's safe-text rule. Only a model SHALL write it. It SHALL NOT be pinnable, and a dashboard saved without it SHALL stay valid at version 1.

#### Scenario: A valid list

- **WHEN** a widget has the assumptions "Latest month is Nov 2026" and "Higher is better"
- **THEN** the widget validates

#### Scenario: Too many or too long

- **WHEN** a widget has 7 assumptions, or one of 161 characters, or one with a control character
- **THEN** validation fails and names `/assumptions/<index>` or `/assumptions`

#### Scenario: An old dashboard

- **WHEN** a dashboard saved before this change is validated
- **THEN** it is valid at version 1

### Requirement: The direction line is generated from the field

The Query tab's Assumptions list SHALL show, after the model's assumptions, one generated line for a `KpiCard` from `props.polarity` and one line per `delta` column of a `DataTable` from that column's `polarity`. The texts SHALL be "Higher is better" (`higher_is_better`), "Lower is better" (`lower_is_better`) and "Direction unclear: a rise is not marked as good or bad" (`neutral` or unset); a `DataTable` line SHALL be "`<column label>`: `<text>`". No other component SHALL get a line. The lines SHALL come from one helper in `@paneloom/catalog` that the frontend and the backend both use, and SHALL be derived from the current props on every render. A generated line SHALL have no "Change" button; the Direction control SHALL remain the way to change a `KpiCard` direction, for editors only, and SHALL NOT repeat the text. An assumption equal to "Direction unclear: a rise is not marked as good or bad." (trimmed, final full stop ignored) on a `KpiCard` or `DataTable` SHALL NOT be shown; no other stored text SHALL be hidden and no stored document SHALL be changed.

#### Scenario: A KpiCard direction

- **WHEN** a `KpiCard` has `polarity` `lower_is_better`
- **THEN** the Assumptions list ends with "Lower is better", without a "Change" button

#### Scenario: Neutral or unset

- **WHEN** a `KpiCard` has `polarity` `neutral` or none
- **THEN** the list shows "Direction unclear: a rise is not marked as good or bad"

#### Scenario: A table with two delta columns

- **WHEN** a `DataTable` has delta columns "Total vs average" (higher) and "Rate" (neutral)
- **THEN** the list shows "Total vs average: Higher is better" and "Rate: Direction unclear: a rise is not marked as good or bad", in column order

#### Scenario: A manual change

- **WHEN** an editor changes the direction with the Direction control
- **THEN** the generated line shows the new direction at once, and a viewer of the dashboard sees the line and no control

#### Scenario: Only generated lines

- **WHEN** a widget has no model assumptions and one generated line
- **THEN** the list shows the line, not the "no assumptions" text

#### Scenario: Old direction sentence

- **WHEN** a stored `KpiCard` has the assumption "Direction unclear: a rise is not marked as good or bad." and `polarity` `higher_is_better`
- **THEN** the list shows "Higher is better" and not the old sentence; any other stored assumption is shown as written

#### Scenario: Components without a direction

- **WHEN** the widget is a `BarChart`, a `LineChart` or a `Filter`
- **THEN** no direction line is shown

#### Scenario: Pinned behaviour

- **WHEN** a dashboard filter is chosen, or a `Delta` has no previous value
- **THEN** the "Filters" row holds only the widget's own query filters, and the empty delta is labelled "No comparison", not "Neutral"

### Requirement: Spelling entries name the column of an assumption

A widget SHALL accept an optional `spellings`: at most 6 entries `{ "assumption": <integer>, "column": <string> }`, no other key, where `assumption` is the index of one of the widget's `assumptions` (0 or more, below their count), each index at most once, and `column` is 1 to 64 characters of the safe text of the catalog and names a column key of one of the widget's tables. Only a model SHALL write it, and only for an assumption that is about how the spellings of a column's values are counted or merged. It SHALL NOT be pinnable, and a widget saved without it, with every dashboard saved before this change, SHALL stay valid at version 1. An entry whose index is out of range, repeated, or whose column is not a string, SHALL fail validation at `/spellings/<index>` with the other validation issues; the repair prompt names it like any other issue. `spellings` does not change what the assumption says, only lets the code know its column (`widget-inspector`, “The Query tab lists Choices”).

#### Scenario: A valid entry

- **WHEN** a widget has two assumptions and `spellings` `[{"assumption":1,"column":"city"}]`
- **THEN** the widget validates

#### Scenario: An index out of range

- **WHEN** a widget has one assumption and `spellings` names `"assumption": 1`
- **THEN** validation fails and names `/spellings/0/assumption`

#### Scenario: Too many, or a repeated index

- **WHEN** `spellings` has 7 entries, or two entries with the same `assumption`
- **THEN** validation fails and names `/spellings` or `/spellings/1/assumption`

#### Scenario: An old widget

- **WHEN** a dashboard saved before this change is validated
- **THEN** it is valid at version 1, and its assumptions are all listed in Choices as before

#### Scenario: An entry for a column that is not hidden or merged

- **WHEN** an entry names a column that has no rule
- **THEN** the widget validates, and the assumption is listed in Choices (nothing is hidden without an active rule)

### Requirement: No line says all dates when the query filters rows

When a widget's query has a filter, a stored assumption that only says that no period was named and all dates are covered SHALL NOT be shown in Choices, in the chat or in Copy for AI. It is such a sentence when it starts with "No period", "No date" or "All dates" and says "all". A sentence that also says something else stays. The stored document SHALL NOT change.

#### Scenario: A filtered total

- **WHEN** a widget filters `vat_included` and has the assumption "No period is named, so all dates are covered."
- **THEN** Choices does not show it and shows the other assumptions

#### Scenario: No filter

- **WHEN** the query has no filter
- **THEN** the sentence shows as written

#### Scenario: A sentence with the measure in it

- **WHEN** the assumption is "Sales is the sum of amount over all dates."
- **THEN** it shows as written
