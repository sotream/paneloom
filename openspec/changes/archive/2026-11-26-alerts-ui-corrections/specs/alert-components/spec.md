## MODIFIED Requirements

### Requirement: AlertItem and AlertsPanel

`AlertItem` SHALL be one alert of the selected widget: `space-3` padding (`space-1` on the right for ⋯), a `space-2` gap, and a 1 px `border-default` line below. Line 1 is `JobState` and the name in `body-strong`. Line 2 is the rule in words in `label` / `text-muted`: the condition, how often, where it goes ("Above 3% · every 15 min · 1 address, 1 webhook"). Line 3, in `label` / `text-subtle`, is the value read and when ("4.2% now · triggered at 09:12", "1,240 now · checked 4 min ago"); for an error "Couldn't check: <short text of the class>", with " (<n>×)" when more than one check in a row failed; for a paused alert, the row text of its pause reason, and no line 3 for a `manual` pause. The texts are the ones `alerts-screens` "The words of the job screens" gives; the app passes them. The item SHALL open the alert form, and its ⋯ SHALL hold Run now, Send test, Pause or Resume, and Delete alert (the app leaves Resume out where `alerts-screens` "Who may resume a paused job" says). `AlertsPanel` SHALL be the body of the inspector's Alerts tab, 367 px wide in the 400 panel, with the views `list`, `empty`, `form-new` and `form-edit` that the `alerts-screens` requirement "The Alerts tab" describes.

#### Scenario: An item in error

- **WHEN** an `AlertItem` is rendered for an alert in `error` whose reason is "Source unreachable"
- **THEN** it shows the word "Error", the name, the rule line and "Couldn't check: Source unreachable"

#### Scenario: A paused item

- **WHEN** an `AlertItem` is rendered paused with the reason text "Creator's token revoked", and another paused with no reason text
- **THEN** the first shows "Paused", the name, the rule line and "Creator's token revoked"; the second has no line 3

### Requirement: The list rows

`AlertRow`, `ReportRow` and `WebhookRow` SHALL be the table rows of the three list pages. Each has a `header` variant 32 px high whose labels are in `label` / `text-subtle`. A body row is 56 px high, with `space-3` and `space-2` padding, a `space-4` gap, a 1 px `border-default` line below, `surface-sunken` on hover, and a 28 px ⋯ at the right (the header keeps its space).
- `AlertRow` columns: State (`JobState`, 104), Alert (fills), Condition (200), Last value (168), Checks (112), Sends to (80).
- `ReportRow` columns: State (104), Report (fills), Schedule (200), Last sent (200), Next (152), Sends to (80).
- `WebhookRow` columns: Destination (fills), Used by (200), Secret (200); its `editor` variant has no ⋯ and keeps the space.
- Sends to SHALL be the mail icon with the number of addresses and the webhook icon with the number of destinations; a channel with none is left out. Its accessible name SHALL be the "Sends to in words" text.
- The text of a paused row is `text-muted`.
- The header labels SHALL be "State", "Alert", "Condition", "Last value", "Checks", "Sends to"; "State", "Report", "Schedule", "Last sent", "Next", "Sends to"; and "Destination", "Used by", "Secret".

#### Scenario: Table semantics

- **WHEN** an `AlertRow` header and two body rows are rendered in a story
- **THEN** they form a `table` with column headers, the name cell holds the row's link, the ⋯ button is outside the link, and the axe check passes

#### Scenario: Sends to for a screen reader

- **WHEN** a row with two addresses and one destination is rendered
- **THEN** its Sends to cell shows the mail icon with 2 and the webhook icon with 1, and its accessible name is "2 addresses and 1 webhook"

## ADDED Requirements

### Requirement: Sends to in words

The words for where a job sends SHALL be "1 address" or "<n> addresses", and "1 webhook" or "<n> webhooks". With both channels they SHALL be joined by " and ", the addresses first ("2 addresses and 1 webhook"). A job always has at least one channel, so the text is never empty. The same words SHALL be used by the Send test result ("Test sent to 2 addresses and 1 webhook.").

#### Scenario: The forms

- **WHEN** the words are built for (1, 0), (2, 0), (0, 1), (0, 2) and (2, 1) addresses and webhooks
- **THEN** they are "1 address", "2 addresses", "1 webhook", "2 webhooks" and "2 addresses and 1 webhook"
