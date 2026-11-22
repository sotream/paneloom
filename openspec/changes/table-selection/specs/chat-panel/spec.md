## ADDED Requirements

### Requirement: The panel says which tables were looked at

When a chat turn's result carries `selection` (`table-selection`), the chat route SHALL return it with the turn and store it in the assistant message's `detail`, and the panel SHALL show one line in the muted text style under that assistant answer, kept after a reload. The model's history SHALL NOT include the line. The texts are:

- `via` `model`: "Looked at {n} of {total} tables: {the first three names, comma separated}{ and {k} more}. To use another table, name it in your message."
- `via` `filter`: "Looked at {n} of {total} tables, matched by name: {…}{ and {k} more}. To use another table, name it in your message."
- `via` `order`: "Looked at the first {n} of {total} tables. Name the table you mean in your message."

Here `n` is the length of `tables`. A turn without `selection` shows no line. A turn that is a question from the selection step shows the question as any question, with no line. The texts are the Engineer's proposal: the Designer checks them in the built app after merge, and a change is a delta.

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
