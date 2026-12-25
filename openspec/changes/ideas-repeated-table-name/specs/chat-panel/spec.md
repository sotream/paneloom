## MODIFIED Requirements

### Requirement: Ideas come from the source, with no model call (1 of 7)

The rows of the menu SHALL be built in code from the column names and types of the source and the catalog by the same generator as the start-screen idea cards (`suggestPrompts` of `@paneloom/model`: same readable names, same rules for ids, redacted columns and categories, same text for the same idea, apart from the table name of "Ideas come from the source, with no model call" 5 of 7), with no model call, no prompt, no value from the data and nothing billed.

#### Scenario: The same texts as the cards

- **GIVEN** a source whose cards are "Total amount", "Amount per month", "Amount by status" and "Latest orders"
- **WHEN** the menu opens
- **THEN** each of these four texts is the first row of its section

### Requirement: Ideas come from the source, with no model call (5 of 7)

Repeated texts are ruled by "Repeated idea texts carry the table name". The ideas of the four start-screen cards SHALL be the first of each type in the result, with the same text before any table name. Without `all`, the result is as before (at most four, one per type). The API's default answer, `GET /sources/{id}/suggestions`, SHALL NOT change; `all=true` needs the same `use` on the source and answers the same errors.

#### Scenario: Loading

- **WHEN** the person types "/" while the request of the ideas still runs
- **THEN** the menu shows "Loading ideas…" and Enter sends the text as typed

### Requirement: Ideas come from the source, with no model call (6 of 7)

The panel SHALL request the list when the menu opens for the first time, keep it for the source while the page stays on that source, and request it again after the source changes.

While the request runs the menu SHALL show the `MenuMessage` `loading` "Loading ideas…" (and Enter sends as typed).

#### Scenario: Repeated texts carry the table name

- **GIVEN** the tables `orders` and `refunds` that both yield "Total amount", and only `orders` yields "Total quantity"
- **WHEN** the menu opens
- **THEN** "Numbers" holds "Total amount, orders", "Total quantity" and "Total amount, refunds", and no plain "Total amount"

#### Scenario: Duplicate texts are one

- **GIVEN** two tables whose readable names are both "orders", each yielding "Total amount"
- **WHEN** the menu opens
- **THEN** "Total amount" shows once, with no table name

#### Scenario: The default answer is unchanged

- **WHEN** `GET /sources/{id}/suggestions` is called without `all`
- **THEN** it answers at most four suggestions, as before

## ADDED Requirements

### Requirement: Repeated idea texts carry the table name

With `all`, ideas of different tables with the same text (case-insensitive) SHALL all stay, each with ", <table>" added: "Total amount, orders". <table> is the table's whole readable name, written as inside a sentence, never the raw name. Other ideas SHALL NOT change. Ideas equal in text and table name SHALL be one (the first stays). The limit of 500 ideas SHALL NOT change.

#### Scenario: Only repeats are named

- **GIVEN** `orders` and `refunds` both yield "Total amount", and only `orders` yields "Total quantity"
- **WHEN** the menu opens
- **THEN** "Numbers" holds "Total amount, orders", "Total quantity" and "Total amount, refunds"
