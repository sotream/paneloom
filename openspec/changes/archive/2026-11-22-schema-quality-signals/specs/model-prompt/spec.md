## ADDED Requirements

### Requirement: The prompt uses row counts, repeated identifiers and negative values

In the prompts that carry the data-check versions (`prompt-builder`), the shared rules (`sharedRules`, so one text for generate, edit and chat) SHALL add, after the Filter rule, two lines and one example from another domain, which say in plain words:

1. A table may list `rows` (with `rowsMore: true` when it has more than that many), and an identifier column may list `unique: true` or `duplicates: <n>`. When the request counts the things a table records ("how many bookings", "number of visits"), they are counted by the column that identifies them: a column named after the thing comes before a plain `id`, which counts rows. When that column lists `duplicates`, the measure is `count_distinct` of it, not `count`, and an assumption says that a repeated value is counted once. When it lists `unique: true`, rows are counted.
2. A number column may list `hasNegative` or `hasZero`. When a widget sums or averages a column that cannot be below 0 by its meaning (a duration, an age, a quantity, a price, an amount paid, a count) and the column lists `hasNegative`, the query adds the filter `{ "field": <column>, "op": "gte", "value": 0 }` and an assumption says that negative values are left out as placeholders or errors. A column that can be below 0 by its meaning (a balance, a profit, a change, a temperature) is kept whole, and an assumption says that negative values are included. When a widget averages a column that lists `hasZero`, an assumption says whether rows with 0 are included. Rows are never left out without an assumption that says so.

The example SHALL come from a library (a domain no case uses): loans counted with `count_distinct` of `loan_ref` when it lists `duplicates`, and "average days late" filtered `gte 0` when `days_late` lists `hasNegative`, each with its assumption. The text SHALL name no table or column of a seed, no database and no dialect. Apart from these lines, the system message SHALL equal that of the version it is built on, line for line.

#### Scenario: The lines are in all six kinds

- **WHEN** the six kinds are built for a schema with data checks, with relations and without
- **THEN** each system message holds the two lines and the example once, directly after the Filter rule (the last shared rule), and the rest of the text equals the version without data checks

#### Scenario: General, not tailored

- **WHEN** the system message is searched for `ticket`, `resolution`, `helpdesk`, `shop`, `crm` and `infra`
- **THEN** none is found

#### Scenario: No silent exclusion

- **WHEN** a scripted answer to the helpdesk "average resolution time" request carries the filter `resolution_minutes gte 0`
- **THEN** the eval check `assumptions_include` with `negative|below 0|less than 0` passes on its assumptions
