# alert-components Specification

## Purpose
TBD - created by archiving change alerts-ui. Update Purpose after archive.

## Requirements

### Requirement: Icons for jobs

`@paneloom/design-system` SHALL export the Lucide icons `bell`, `mail`, `webhook`, `play`, `send` and `pause` through the existing icon wrapper: 16 px, stroke on the 24 grid as the other icons, `currentColor`, `aria-hidden`. The bell SHALL also be drawable at 24 px for the `EmptyState` tile.

#### Scenario: Hidden from assistive technology

- **WHEN** a story renders each new icon
- **THEN** each is an `svg` with `aria-hidden="true"` and takes the colour of its parent

### Requirement: JobState

`JobState` SHALL show the state of an alert or a report as a 20 px high chip on `surface-sunken` with `radius-control`, `space-2` padding and a `space-1` gap: a mark and the word in `label`. The variants SHALL differ by the shape of the mark, not by its colour only: `ok`, a 6 px `icon-subtle` dot and "OK"; `triggered`, the `triangle-alert` icon at 12 px in `data-semantic-threshold` and "Triggered"; `error`, the `circle-alert` icon at 12 px in `status-error` and "Error"; `paused`, a hollow 6 px `text-muted` dot and "Paused" in `text-muted`. The icons are the design system's `TriangleAlertIcon` and `CircleAlertIcon` with `size` 12. The other words are in `text-default`. The word SHALL always be shown, and the mark (dot or icon) SHALL be `aria-hidden`. The chip stays 20 px high in every variant. A report SHALL use `ok`, `error` and `paused` only.

#### Scenario: The word carries the state

- **WHEN** `JobState` is rendered in each variant, in light and dark
- **THEN** the text is "OK", "Triggered", "Error" or "Paused", the mark is hidden from the accessibility tree, and the axe check passes

#### Scenario: Triggered and error differ by shape

- **WHEN** `JobState` is rendered as `triggered` and as `error`
- **THEN** the first holds a 12 px `triangle-alert` icon in `data-semantic-threshold`, the second a 12 px `circle-alert` icon in `status-error`, neither holds a dot, and both chips are 20 px high

#### Scenario: OK and paused keep their dots

- **WHEN** `JobState` is rendered as `ok` and as `paused`
- **THEN** the first holds a filled 6 px `icon-subtle` dot, the second a hollow 6 px `text-muted` dot, and neither holds an icon

### Requirement: AlertBell

`AlertBell` SHALL be a 28 px `IconButton` with the bell icon in `WidgetHeader`'s right group, before Show query, shown only when the widget has at least one alert (prop `showAlert` of the header). Its colour SHALL follow the state it is given: `ok` in `icon-muted` (`icon-default` when expanded), `triggered` in `data-semantic-threshold`, `error` in `status-error`. `expanded` SHALL set `aria-expanded` and the `accent-wash` fill while it is true (the bell opens the Alerts tab of the inspector, a disclosure, so it has no `aria-pressed`), and `controls` SHALL set `aria-controls`. Its `aria-label` and tooltip SHALL be the text it is given; the app passes "Alerts: 1 triggered", "Alerts: all OK" or "Alerts: 1 can't be checked", with the number counted.

#### Scenario: Not colour only

- **WHEN** a bell in the `triggered` state is rendered
- **THEN** its accessible name is "Alerts: 1 triggered" and its tooltip says the same

#### Scenario: Open Alerts tab

- **WHEN** `expanded` is true and `controls` is "pl-inspector"
- **THEN** the bell has `aria-expanded="true"`, `aria-controls="pl-inspector"`, the wash and no `aria-pressed`

### Requirement: RecipientsField and RecipientChip

`RecipientsField` SHALL hold up to 10 email addresses as chips. It looks like `TextField` (`surface-default`, 1 px `border-control`, `radius-control`; on focus `accent-fill` and `open-ring`; in error `status-error`) but grows: the chips wrap with a `space-1` gap and 3 px padding, so a 24 px chip sits in a 32 px row. Enter, comma, space, or a pasted list SHALL add chips. Backspace in an empty input SHALL select the last chip, and a second Backspace SHALL remove it. The field SHALL hold one visually hidden polite live region (`role="status"`, `aria-live="polite"`), always in the DOM: when the first Backspace selects a chip it SHALL say "Press Backspace again to remove <address>." with that chip's address, when the second Backspace removes that chip it SHALL say "<address> removed."; and it SHALL be emptied when the selection ends without a removal (another key is pressed, the input changes, or the field loses focus). The live region SHALL NOT be the `FormField` message line. A duplicate (case-insensitive) SHALL be merged silently. The placeholder SHALL be "Add email address". The field's messages SHALL be shown under it as a `FormField` message: "Enter one plain address, like name@example.com.", "Up to 10 addresses.", and "This server only sends to: <domains>." (the domains joined by ", "). `RecipientChip` SHALL be 24 px high on `surface-sunken`, with `space-2` padding on the left and 2 px on the right, the address in `label`, and a remove button (x 12 in `icon-muted`, a 20 px hit box, `aria-label` "Remove <address>"). The `invalid` variant SHALL have a 1 px `status-error` border inside; its reason is the field's message, not text on the chip.

#### Scenario: Typing and removing

- **WHEN** a person types "ops@example.test," and then "OPS@example.test" followed by Enter, and then presses Backspace twice in the empty input
- **THEN** one chip "ops@example.test" was shown, the second entry was merged, the first Backspace selected the chip and the second removed it

#### Scenario: Eleven addresses

- **WHEN** a list of 11 addresses is pasted
- **THEN** ten chips are kept and "Up to 10 addresses." is shown under the field

#### Scenario: A screen reader hears the selection

- **GIVEN** the chips "anna@shop.example" and "ops@shop.example" and an empty input with focus
- **WHEN** Backspace is pressed once
- **THEN** the live region of the field says "Press Backspace again to remove ops@shop.example." and no chip is removed

#### Scenario: A screen reader hears the removal

- **GIVEN** the chip "ops@shop.example" was selected by a first Backspace
- **WHEN** Backspace is pressed again
- **THEN** the chip is removed and the live region says "ops@shop.example removed."

#### Scenario: The selection ends without removing

- **GIVEN** the last chip is selected by a Backspace
- **WHEN** a letter is typed
- **THEN** the chip is no longer selected and the live region is empty

### Requirement: DayPicker and DayToggle

`DayPicker` SHALL be seven `DayToggle`s (Mon to Sun) in one frame with a 1 px `border-control` and `radius-control`, with no gap and no divider, labelled "Days". `DayToggle` SHALL be 30 px high and take an equal share of the row, with its label in `control`. Unselected: no fill and `text-muted`; on hover `surface-hover` and `text-default`. Selected: `accent-wash` and `text-default`. Focus: `focus-ring-surface` with `radius-control`. Each toggle SHALL be a button with `aria-pressed` whose accessible name is the full day name ("Monday"). The last selected day SHALL ignore a press that would turn it off. "Pick at least one day" SHALL be shown only when the data arrives with no day.

#### Scenario: The last day stays

- **GIVEN** only Monday is selected
- **WHEN** Monday is pressed
- **THEN** Monday stays selected and no message is shown

### Requirement: Disclosure

`Disclosure` SHALL be a 28 px row that is one button with `aria-expanded`: a 16 px chevron in `icon-muted` (right when collapsed, down when open), the label in `body-strong`, and an optional summary in `label` / `text-subtle` that names what is inside. When open, the fields follow `space-4` below the row, with no frame or indent. The app SHALL open a Disclosure when the form opens if a field inside it holds a value that is not the default, or when a server error points at a field inside it.

#### Scenario: Keyboard

- **WHEN** focus is on a collapsed Disclosure and Space is pressed
- **THEN** it is expanded, `aria-expanded` is `true` and the fields are in the tab order

### Requirement: AlertItem and AlertsPanel

`AlertItem` SHALL be one alert of the selected widget: `space-3` padding (`space-1` on the right for ⋯), a `space-2` gap, and a 1 px `border-default` line below. Line 1 is `JobState` and the name in `body-strong`. Line 2 is the rule in words in `label` / `text-muted`: the condition, how often, where it goes ("Above 3% · every 15 min · 1 address, 1 webhook"). Line 3, in `label` / `text-subtle`, is the value read and when ("4.2% now · triggered at 09:12", "1,240 now · checked 4 min ago"); for an error "Couldn't check: <short text of the class>", with " (<n>×)" when more than one check in a row failed; for a paused alert, the row text of its pause reason, and no line 3 for a `manual` pause. The texts are the ones `alerts-screens` "The words of the job screens" gives; the app passes them. The item SHALL open the alert form, and its ⋯ SHALL hold Run now, Send test, Pause or Resume, and Delete alert (the app leaves Resume out where `alerts-screens` "Who may resume a paused job" says). `AlertsPanel` SHALL be the body of the inspector's Alerts tab, 367 px wide in the 400 panel, with the views `list`, `empty`, `form-new` and `form-edit` that the `alerts-screens` requirement "The Alerts tab" describes.

#### Scenario: An item in error

- **WHEN** an `AlertItem` is rendered for an alert in `error` whose reason is "Source unreachable"
- **THEN** it shows the word "Error", the name, the rule line and "Couldn't check: Source unreachable"

#### Scenario: A paused item

- **WHEN** an `AlertItem` is rendered paused with the reason text "Creator's token revoked", and another paused with no reason text
- **THEN** the first shows "Paused", the name, the rule line and "Creator's token revoked"; the second has no line 3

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

### Requirement: Dialog types report, webhook and webhook-secret

`Dialog` SHALL get three types.
- `report` is 480 wide, with a body that scrolls between the header and the footer when the window is short.
- `webhook` is 440 wide.
- `webhook-secret` is 440 wide and built like `token`: the secret in `code` on `surface-sunken` with a Copy button, no Close button, no closing by Esc or the scrim, and only "Done".

Their fields and texts are the ones `alerts-screens` and `settings-screen` require.

#### Scenario: The secret cannot be dismissed by accident

- **WHEN** a `webhook-secret` dialog is open and Esc is pressed or the scrim is clicked
- **THEN** it stays open, and only Done closes it

### Requirement: EmptyState for alerts

`EmptyState` SHALL get `page=alerts`: the illustration `paneloom-05` (no tile), the heading "No alerts yet", the body "Alerts work on KPI cards and line charts. Open a dashboard, select one, and add an alert in its Alerts tab.", and the action "Open dashboards" (secondary). It follows the anatomy of `app-navigation` "Empty pages" (centred, 24 px from the illustration to the heading).

#### Scenario: The texts

- **WHEN** the story of `EmptyState` `page=alerts` is rendered
- **THEN** it shows exactly the heading, the body and the button above

### Requirement: Sends to in words

The words for where a job sends SHALL be "1 address" or "<n> addresses", and "1 webhook" or "<n> webhooks". With both channels they SHALL be joined by " and ", the addresses first ("2 addresses and 1 webhook"). A job always has at least one channel, so the text is never empty. The same words SHALL be used by the Send test result ("Test sent to 2 addresses and 1 webhook.").

#### Scenario: The forms

- **WHEN** the words are built for (1, 0), (2, 0), (0, 1), (0, 2) and (2, 1) addresses and webhooks
- **THEN** they are "1 address", "2 addresses", "1 webhook", "2 webhooks" and "2 addresses and 1 webhook"

### Requirement: RunRow, RunTag and RunGroup

`@paneloom/design-system` SHALL export `RunRow`, `RunTag`, `RunGroup` and `RunHistoryPanel` (Figma "Run history & Activity — screens"). `RunTag` is a chip with the shape of `JobState` with no mark, and the words "Run now", "Skipped", "No data" or "Partial". `RunRow` takes the time, the status (a `JobState` or a `RunTag`), an optional change ("OK → Triggered"), the value line, the note line, the channels with a failed flag each (`mail`, `webhook`), whether it is open, and the details. The time is in tabular figures, the value line in `label` / `text-default`, the note in `label` / `text-subtle`, the icons 16 px `icon-muted` or `status-error`, and the chevron a 28 px `IconButton` whose `aria-expanded` follows the details. `RunGroup` takes the time, the line and its rows, and is a disclosure button with `aria-expanded`. `RunHistoryPanel` takes the title, the subtitle, the summary, the list, the caption, the "Load older runs" action and `onClose`. The app passes every text; the components hold no copy except "Close".

#### Scenario: Not colour only

- **WHEN** a `RunRow` with a failed webhook delivery is rendered in light and dark
- **THEN** the failure is also said in the note text, the icon is `aria-hidden`, and the axe check passes

#### Scenario: Disclosure

- **WHEN** a `RunGroup` and a `RunRow` chevron are activated by keyboard
- **THEN** each toggles its content and its `aria-expanded`

### Requirement: List row type

In `AlertRow`, `ReportRow` and `WebhookRow` the name SHALL be in `body-strong` and the other cell lines in `body`. The header row stays `label`.

#### Scenario: A row

- **WHEN** a body row is rendered
- **THEN** its name is `body-strong` and its condition `body`

### Requirement: The empty Alerts text

The body of `EmptyState` `page=alerts` SHALL read "Alerts start from a widget: open a dashboard, select a KPI card or a line chart, and add an alert in its Alerts tab.".

#### Scenario: No alerts

- **WHEN** the Alerts tab has no row
- **THEN** the body reads as above
