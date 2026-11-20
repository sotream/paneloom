## MODIFIED Requirements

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

### Requirement: The list rows

`AlertRow`, `ReportRow` and `WebhookRow` SHALL be the table rows of the three list pages. Each has a `header` variant 32 px high whose labels are in `label` / `text-subtle`. A body row is 56 px high, with `space-3` and `space-2` padding, a `space-4` gap, a 1 px `border-default` line below, `surface-sunken` on hover, and a 28 px ⋯ at the right (the header keeps its space).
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
