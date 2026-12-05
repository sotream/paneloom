## MODIFIED Requirements

### Requirement: DayPicker and DayToggle

`DayPicker` SHALL be seven `DayToggle`s (Mon to Sun) in one frame with a 1 px `border-control` and `radius-control`, with no gap and no divider, labelled "Days". `DayToggle` SHALL be 30 px high and take an equal share of the row, with its label in `control`. Unselected: no fill and `text-muted`; on hover `surface-hover` and `text-default`. Selected: `accent-wash` and `text-default`. Focus: `focus-ring-surface` with `radius-control`. Each toggle SHALL be a button with `aria-pressed` whose accessible name is the full day name ("Monday"). The last selected day SHALL ignore a press that would turn it off. "Pick at least one day" SHALL be shown only when the data arrives with no day.

#### Scenario: The last day stays

- **GIVEN** only Monday is selected
- **WHEN** Monday is pressed
- **THEN** Monday stays selected and no message is shown

### Requirement: The list rows

`AlertRow`, `ReportRow` and `WebhookRow` SHALL be the table rows of the three list pages. Each has a `header` variant 32 px high whose labels are in `label` / `text-subtle`. A body row is 56 px high, with `space-3` and `space-2` padding, a `space-4` gap, a 1 px `border-default` line below, `surface-hover` on hover, and a 28 px ⋯ at the right (the header keeps its space).
- `AlertRow` columns: State (`JobState`, 104), Alert (fills), Condition (200), Last value (168), Checks (112), Sends to (80).
- `ReportRow` columns: State (104), Report (fills), Schedule (200), Last sent (200), Next (152), Sends to (80).
- `WebhookRow` columns: Destination (fills), Used by (200), Secret (200); its `editor` variant has no ⋯ and keeps the space.
- Sends to SHALL be the mail icon with the number of addresses and the webhook icon with the number of destinations; a channel with none is left out. Its accessible name SHALL be the "Sends to in words" text.
- A cell of two lines has its first line in `label` / `text-default` and its second in `label` / `text-subtle`; the app MAY mark the second line `muted`, which draws it in `text-muted` (`JobCellLines` `{ primary, secondary?, muted? }`).
- The text of a paused row is `text-muted`.
- The header labels SHALL be "State", "Alert", "Condition", "Last value", "Checks", "Sends to"; "State", "Report", "Schedule", "Last sent", "Next", "Sends to"; and "Destination", "Used by", "Secret".

#### Scenario: Table semantics

- **WHEN** an `AlertRow` header and two body rows are rendered in a story
- **THEN** they form a `table` with column headers, the name cell holds the row's link, the ⋯ button is outside the link, and the axe check passes

#### Scenario: Sends to for a screen reader

- **WHEN** a row with two addresses and one destination is rendered
- **THEN** its Sends to cell shows the mail icon with 2 and the webhook icon with 1, and its accessible name is "2 addresses and 1 webhook"

#### Scenario: A muted second line

- **WHEN** an `AlertRow` is rendered with the Last value `{ primary: "4.2%", secondary: "Not sent: quiet time", muted: true }`
- **THEN** "4.2%" is in `text-default` and "Not sent: quiet time" below it in `text-muted`
