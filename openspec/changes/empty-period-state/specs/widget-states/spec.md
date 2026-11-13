## ADDED Requirements

### Requirement: The period outside the data

When a widget's run returns no rows, its query has a period and the run result has `dataBounds` with a minimum and a maximum, and the period's last day is before the minimum or its first day is after the maximum, the `empty` state SHALL show, centred in the widget, the title "This period is outside the data" and a subline "Data covers <min> – <max>." at day granularity ("3 Jan – 25 Mar 2026": the year once when both dates are in one year, on each otherwise). When the widget has a `periodReading` the subline SHALL continue " AI read “<said>” as <chose>.". The action SHALL stay "Change period" in the footer. When `dataBounds` is missing, or the period overlaps the data, the state SHALL be the one of `empty-results-and-data-notes`. A result narrowed to no rows by a dashboard filter SHALL NOT use this state.

#### Scenario: February read as 2025

- **WHEN** a query has the period 1 to 28 Feb 2025, returns no rows, and the table's dates run from 3 Jan to 25 Mar 2026, and the widget has `periodReading` `{ said: "February", chose: "2025" }`
- **THEN** the widget shows "This period is outside the data" centred, the subline "Data covers 3 Jan – 25 Mar 2026. AI read “February” as 2025." and "Change period" in the footer

#### Scenario: A person chose the period

- **WHEN** the same query has no `periodReading`
- **THEN** the subline is "Data covers 3 Jan – 25 Mar 2026." only

#### Scenario: Data across a year

- **WHEN** the data runs from 28 Dec 2025 to 25 Mar 2026
- **THEN** the subline reads "Data covers 28 Dec 2025 – 25 Mar 2026."

#### Scenario: A period inside the data with nothing in it

- **WHEN** the period is within the data bounds and returns no rows
- **THEN** the state is today's: "No leads from 1 to 28 Feb 2026" and "Data covers Jan–Mar 2026"

#### Scenario: No bounds

- **WHEN** the run result has no `dataBounds`
- **THEN** the state is today's
