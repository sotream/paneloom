## MODIFIED Requirements

### Requirement: The list rows

`AlertRow`, `ReportRow` and `WebhookRow` SHALL be the table rows of the three list pages. Each has a `header` variant 32 px high whose labels are in `label` / `text-subtle`. A body row is 56 px high, with `space-3` and `space-2` padding, a `space-4` gap, a 1 px `border-default` line below, `surface-hover` on hover, and a 28 px ⋯ at the right (the header keeps its space).
- `AlertRow` columns: State (`JobState`), Alert, Condition, Last value, Checks, Sends to.
- `ReportRow` columns: State, Report, Schedule, Last sent, Next, Sends to.
- `WebhookRow` columns: Destination, Used by, Secret; its `editor` variant has no ⋯ and keeps the space.
- Column widths SHALL follow `page-table-widths`: no column fills. The name column (Alert, Report, Destination) and the Schedule column size to their content up to 280 px, every other column to its content; the table is as wide as its columns and sits at the start of the content. The fixed widths above (104, 200, 168, 112, 152, 80) are no longer stated. A body row is 56 px high at least and grows when a cell wraps.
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

#### Scenario: Widths follow the content

- **GIVEN** an Alerts table whose longest alert name is "Daily ops" and a Reports table whose longest schedule is "Mon, Tue, Wed, Thu, Fri, Sat at 08:30"
- **THEN** each column is as wide as its longest value (header included) plus its padding, the Report column is not stretched to the page, the Schedule column fits that text on one line, and the table ends at its last column
