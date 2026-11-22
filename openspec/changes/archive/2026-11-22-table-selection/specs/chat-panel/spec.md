## ADDED Requirements

### Requirement: The panel says which tables were looked at

When a chat turn's result carries `selection` (`table-selection`), the chat route SHALL return it with the turn and store it in the assistant message's `detail`, and the panel SHALL show one line in the muted text style under that assistant answer, kept after a reload. The model's history SHALL NOT include the line. The texts are:

- `via` `model`: "Looked at {n} of {total} tables: {the first three names, comma separated}{ and {k} more}. To use another table, name it in your message."
- `via` `filter`: "Looked at {n} of {total} tables, matched by name: {…}{ and {k} more}. To use another table, name it in your message."
- `via` `order`: "Looked at the first {n} of {total} tables. Name the table you mean in your message."

Here `n` is the length of `tables`. A turn without `selection`, or with a `selection` whose `tables` is empty (a failed selection), shows no line and no hint. A turn that is a question from the selection step shows the question as any question, with no line. The texts are the Engineer's proposal: the Designer checks them in the built app after merge, and a change is a delta.

#### Scenario: A turn on a large source

- **GIVEN** a source of 184 tables and a turn whose result has `selection` `{ via: "model", tables: ["orders", "customers", "regions", "addresses", "cards", "products", "categories"], total: 184 }`
- **WHEN** the panel shows the turn
- **THEN** under the answer is the line "Looked at 7 of 184 tables: orders, customers, regions and 4 more. To use another table, name it in your message.", and after a reload it is still there

#### Scenario: A small source

- **WHEN** a turn on a source that fits is shown
- **THEN** there is no such line

#### Scenario: Not in the history

- **WHEN** the next turn is sent
- **THEN** the `<history>` block of the prompt holds the assistant's text without the line

### Requirement: Admins get a hint about views on a large source

When the line above is shown, `total` is at least 50, and the signed-in person is an `admin`, the panel SHALL show one more short sentence in the same muted style right after the line: "Tip for admins: on a database this size, create views for the main questions and give Paneloom's read-only user access to those views only. Fewer, clearer tables give better answers. See “Large databases” in the Paneloom docs." It SHALL carry no link until the docs have a public address. An editor or a viewer SHALL see only the line. The hint SHALL be shown wherever the line is shown, including the first message of a new dashboard (the build of a dashboard is a chat turn). The panel decides this from the stored `selection.total` and the role of the session, and the server sends nothing extra. The text is the Engineer's proposal: the Designer checks it in the built app after merge, and a change is a delta.

#### Scenario: An admin on a large source

- **GIVEN** a turn with `selection.total` `184`
- **WHEN** an admin views the panel
- **THEN** the "Looked at" line and the hint are shown, and the hint has no link

#### Scenario: Not for others

- **WHEN** an editor or a viewer views the same turn
- **THEN** only the "Looked at" line is shown

#### Scenario: A smaller source

- **WHEN** an admin views a turn with `selection.total` `49`
- **THEN** only the "Looked at" line is shown
