## ADDED Requirements

### Requirement: Single choice, value order and a cancelled filtered re-run

A `Filter` with `control: "select"` SHALL be drawn with the `FilterTrigger` and a `FilterMenu` (see `filter-controls`) and SHALL send the chosen string as soon as it is chosen, or `null` for the "(No <label>)" row and no filter for "All"; a `multiselect` SHALL keep the popover with "Apply". The values of both SHALL be in the order `filter-controls` gives. A widget re-run because a filter changed and then cancelled SHALL show "Query cancelled" and SHALL NOT show the rows of its earlier result. "Applies to N of M widgets" and "Reset" SHALL stay on the right of the bar.

#### Scenario: A select applies at once

- **WHEN** the person chooses "ann" in the Owner menu
- **THEN** the targets re-run with "ann" and no Apply is needed

#### Scenario: Cancelled under a new filter

- **WHEN** a widget re-runs because a filter changed and the person cancels its query
- **THEN** its body reads "Query cancelled" and no old rows are shown

#### Scenario: Alphabetical

- **WHEN** the Filter query returns "Pro", "Free", "Enterprise" in that order
- **THEN** the menu lists All, Enterprise, Free, Pro
