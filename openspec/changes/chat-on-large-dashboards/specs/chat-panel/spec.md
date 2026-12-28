## ADDED Requirements

### Requirement: Valid new widgets are kept

When a turn ends without a valid answer (not by Stop) but an answer of it held changes whose only faults are in new widgets, the turn SHALL store the valid changes. Its text SHALL be "Added {m} of {n} widgets. {k} could not be built.", where `n` is the most new widgets any answer of the turn listed, `m` those stored and `k` those that failed validation. Such a message SHALL NOT be marked `repaired`.

#### Scenario: Three broken of twelve

- **WHEN** the answer and its repair both add 12 widgets of which 3 are not valid
- **THEN** 9 are stored and the answer says "Added 9 of 12 widgets. 3 could not be built."

#### Scenario: A broken replacement

- **WHEN** a widget already on the dashboard is replaced by an invalid one, also in the repair
- **THEN** nothing is stored and the turn fails as before

#### Scenario: Every new widget broken

- **WHEN** an answer only adds widgets and none is valid, also in the repair
- **THEN** nothing is stored and the turn fails as before

### Requirement: New widgets past the limit are left out

New widgets that would take the dashboard past 24 SHALL be left out, in the order of the answer, before validation; replacements SHALL still apply. The text SHALL be "Added {m} of {n} widgets. A dashboard can hold up to 24." When some also failed validation, "{k} could not be built." SHALL stand between the two sentences.

#### Scenario: More than fits

- **GIVEN** a dashboard of 20 widgets
- **WHEN** an answer adds 12 valid widgets
- **THEN** the first 4 are stored and the answer says "Added 4 of 12 widgets. A dashboard can hold up to 24."

#### Scenario: A full dashboard

- **GIVEN** a dashboard of 24 widgets
- **WHEN** an answer only adds widgets
- **THEN** nothing changes, the answer is "A dashboard can hold up to 24 widgets. Remove one to add another." and no Retry is shown

### Requirement: The answer says how much room is left

When a stored answer added a widget and the dashboard then has room for 4 or fewer, the message SHALL carry `detail.room` and the panel SHALL show, among the notes of the answer, "You can add {room} more widgets to this dashboard." ("1 more widget" for one), or "This dashboard is full: 24 widgets." when `room` is 0. The line SHALL stay after a reload.

#### Scenario: Four left

- **WHEN** an answer takes a dashboard from 18 to 20 widgets
- **THEN** the answer shows "You can add 4 more widgets to this dashboard."

#### Scenario: Full

- **WHEN** an answer takes a dashboard to 24 widgets
- **THEN** the answer shows "This dashboard is full: 24 widgets."

#### Scenario: Plenty of room

- **WHEN** an answer takes a dashboard to 19 widgets, or only replaces a widget
- **THEN** there is no such line

### Requirement: A request that is too big says so

A turn that fails with `prompt_too_large` SHALL show "This dashboard is too big for that request. Select one widget and ask again, or add fewer widgets at a time." with no Retry button, and the request SHALL be back in the field.

#### Scenario: Too big

- **WHEN** a turn fails with `prompt_too_large`
- **THEN** that text shows with the red icon, there is no Retry and the request is in the field

### Requirement: The words of the looked-at line

With `n` the length of `tables`, the line SHALL be, for `via` `model`: "Looked at {n} of {total} tables: {the first three names}{ and {k} more}. To use another table, name it in your message."; for `filter` the same with ", matched by name" after "tables"; for `order`: "Looked at the first {n} of {total} tables. Name the table you mean in your message."

#### Scenario: Matched by name

- **WHEN** `selection` is `{ via: "filter", tables: ["orders"], total: 90 }`
- **THEN** the line is "Looked at 1 of 90 tables, matched by name: orders. To use another table, name it in your message."

## MODIFIED Requirements

### Requirement: The panel says which tables were looked at

When a chat turn's result carries `selection`, the chat route SHALL return and store it in `detail`, and the panel SHALL show under the answer the muted line of "The words of the looked-at line", kept after a reload. No line SHALL show without `selection`, with empty `tables`, or when `total` is 1. The model's history SHALL NOT include the line.

#### Scenario: A turn on a large source

- **GIVEN** a source of 184 tables and a turn whose result has `selection` `{ via: "model", tables: ["orders", "customers", "regions", "addresses", "cards", "products", "categories"], total: 184 }`
- **WHEN** the panel shows the turn
- **THEN** under the answer is the line "Looked at 7 of 184 tables: orders, customers, regions and 4 more. To use another table, name it in your message.", and after a reload it is still there

#### Scenario: A small source

- **WHEN** a turn on a source that fits is shown, or one whose `selection` has `total` 1
- **THEN** there is no such line

#### Scenario: Not in the history

- **WHEN** the next turn is sent
- **THEN** the `<history>` block of the prompt holds the assistant's text without the line
