# widget-states Specification

## Purpose
TBD - created by archiving change add-theme-tokens-and-widget-states. Update Purpose after archive.

## Requirements

### Requirement: A frozen vocabulary of widget states

`@paneloom/catalog` SHALL export `widgetStates`, a frozen record with exactly the keys `ready`, `loading` and `error`, each with a one-line `meaning` and the list of shell props that state needs, and a `WidgetState` type. Every state SHALL need a `title`; `error` SHALL also need an `errorCode`, a short machine-readable code of lowercase letters, digits and underscores that the shell shows next to the message.

#### Scenario: The set is pinned

- **WHEN** the keys of `widgetStates` are read
- **THEN** they are `ready`, `loading`, `error` in that order, and the record and its entries are frozen

#### Scenario: Not part of the dashboard description

- **WHEN** the generated JSON Schema of the dashboard is compared with the previous version
- **THEN** it is unchanged and `DASHBOARD_VERSION` is still 1

### Requirement: The vocabulary is documented

`docs/catalog.md` SHALL describe the three states, say that the shell is a frame the renderer adds and that the model never emits it, and `docs/spec.md` section 7 SHALL point to it.

#### Scenario: Docs match the code

- **WHEN** the documented state names are compared with `widgetStates`
- **THEN** they are the same set

### Requirement: The empty state names what was asked and what the data holds

When a widget's run returns no rows, the shell SHALL be in the existing `empty` state, with a title that names the condition: `No <noun>` (the table name with underscores as spaces), then ` from <a> to <b>` (or ` on <date>`) for the query's period in the short date wording, then ` where <condition>` and ` and <condition>` for the other conditions in readable words (`readable-names`), at most two and then ` and more`. Its subline SHALL read `Data covers <range>` at month granularity when the run result has `dataBounds` with a minimum and a maximum, and SHALL be absent otherwise. Its action SHALL read "Change period" and SHALL be offered only when the query has a period. A result narrowed to no rows by a dashboard filter SHALL NOT use this state.

#### Scenario: A period with nothing in it

- **WHEN** a query on `leads` has the period 2025-02-01 to 2025-02-28 and returns no rows, and the table's data runs from January to March 2026
- **THEN** the title is "No leads from 1 to 28 Feb 2025", the subline is "Data covers Jan–Mar 2026" and the action is "Change period"

#### Scenario: A filter and no period

- **WHEN** the query has only the filter stage is won and returns no rows
- **THEN** the title is "No leads where stage is won", there is no subline and no action

#### Scenario: Date wording

- **WHEN** the period is 1 January 2025 to 28 February 2026, or 1 to 28 February 2025
- **THEN** the title reads "from 1 Jan 2025 to 28 Feb 2026" or "from 1 to 28 Feb 2025"

#### Scenario: A key with underscores in the condition

- **WHEN** the query on `leads` has only the filter `lead_source` is `Web`, and then only the filter `customer_id` is `42`, and returns no rows
- **THEN** the title is "No leads where lead source is Web", and then "No leads where Customer ID is 42"

#### Scenario: A joined field in the condition

- **WHEN** the query on `orders` joins `customers` and has only the filter `region` of `customers` is `EU`, and returns no rows
- **THEN** the title is "No orders where region (customers) is EU", never "customers.region"

### Requirement: The period outside the data

When a widget's run returns no rows, its query has a period and the run result has `dataBounds` with a minimum and a maximum, and the period's last day is before the minimum or its first day is after the maximum, the `empty` state SHALL show, centred in the widget, the title "This period is outside the data" and a subline "Data covers <min> – <max>." at day granularity ("3 Jan – 25 Mar 2026": the year once when both dates are in one year, on each otherwise). The action SHALL stay "Change period" in the footer. When `dataBounds` is missing, or the period overlaps the data, the state SHALL be the one of `empty-results-and-data-notes`. A result narrowed to no rows by a dashboard filter SHALL NOT use this state.

#### Scenario: February 2025 on data from 2026

- **WHEN** a query has the period 1 to 28 Feb 2025, returns no rows, and the table's dates run from 3 Jan to 25 Mar 2026
- **THEN** the widget shows "This period is outside the data" centred, the subline "Data covers 3 Jan – 25 Mar 2026." and "Change period" in the footer

#### Scenario: Data across a year

- **WHEN** the data runs from 28 Dec 2025 to 25 Mar 2026
- **THEN** the subline reads "Data covers 28 Dec 2025 – 25 Mar 2026."

#### Scenario: A period inside the data with nothing in it

- **WHEN** the period is within the data bounds and returns no rows
- **THEN** the state is today's: "No leads from 1 to 28 Feb 2026" and "Data covers Jan–Mar 2026"

#### Scenario: No bounds

- **WHEN** the run result has no `dataBounds`
- **THEN** the state is today's

### Requirement: The reason for the period

When the empty state is "This period is outside the data" and the widget has a `periodReading`, the subline SHALL continue after the bounds with " AI read “<said>” as <chose>." Without a `periodReading` the subline SHALL be the bounds only.

#### Scenario: February read as 2025

- **WHEN** a widget has the period 1 to 28 Feb 2025, returns no rows, the data runs from 3 Jan to 25 Mar 2026 and `periodReading` is `{ said: "February", chose: "2025" }`
- **THEN** the subline reads "Data covers 3 Jan – 25 Mar 2026. AI read “February” as 2025."

#### Scenario: A person chose the period

- **WHEN** the widget has no `periodReading`
- **THEN** the subline is "Data covers 3 Jan – 25 Mar 2026." only
