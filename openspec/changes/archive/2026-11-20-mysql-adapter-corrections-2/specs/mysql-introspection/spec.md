## MODIFIED Requirements

### Requirement: Sample values and category values

With `samples: n` (0 to 10) the adapter SHALL read, for each column that is not `other` and not hidden, at most `n` distinct non-null values from the first 1000 non-null rows, as ``SELECT DISTINCT `c` AS v FROM (SELECT `c` FROM `db`.`t` WHERE `c` IS NOT NULL LIMIT 1000) AS s LIMIT n`` (the integers are validated and written into the text), cut to 100 characters. With `values: true` it SHALL read, for each text column that qualifies, ``SELECT DISTINCT CAST(`c` AS CHAR) AS v FROM (SELECT `c` FROM `db`.`t` WHERE `c` IS NOT NULL LIMIT 10000) AS s LIMIT 21``, and set `values` only when there are 1 to 20 of them, none longer than 64 characters, and drop `samples` for that column. Because of the `CAST` the profile folds case variants into one value on every collation, binary ones included, which is the intended behaviour for a reader of a dashboard. A read that fails or times out SHALL skip that column and SHALL NOT fail the introspection (a failing statement does not abort a MySQL transaction, so there is no savepoint). Each read SHALL have its own statement time. These statements are fixed text written by the adapter; they SHALL NOT take a name from anywhere but the introspected catalog, quoted with backticks.

#### Scenario: Samples

- **WHEN** `introspect(conn, { samples: 3 })` is called
- **THEN** `events.kind` has 3 distinct samples from `signup`, `purchase`, `refund`, no sample is `null`, and `events.note` with `redactColumns: ["events.note"]` has `redacted: true` and no samples

#### Scenario: Category values

- **WHEN** `introspect(conn, { values: true })` is called on the fixture
- **THEN** `events.kind` has `values` `["purchase", "refund", "signup"]` (in any order), `events.note` has none (`note` is on the exclusion list of free-text names), and no `samples` appear on a column that has `values`

#### Scenario: Case variants are one value on every collation

- **GIVEN** a text column with the values `Paid`, `paid`, `PAID`, once under `utf8mb4_0900_ai_ci` or `utf8mb4_general_ci` and once under `utf8mb4_bin`
- **WHEN** `values: true` is read
- **THEN** each column has one value, because `CAST(c AS CHAR)` leaves the column's collation and the `DISTINCT` compares in the connection's case-insensitive collation; the docs say that the profile folds case on every collation, while text matching, `eq`, `in` and the distinct counts follow the column's collation
