## ADDED Requirements

### Requirement: Value rules in the compiled query

The `Schema` given to `compile` MAY carry `valueRules`: `{ table, column, name, values }[]` (the active rules of the source; `values` the exact raw strings). For a rule whose table is the query's table and whose column is a text column of it, the compiler SHALL write the reference to that column, wherever the query uses it as a value (a dimension and its `GROUP BY`, an `ORDER BY` on it, a filter on it, and `count_distinct` of it (`min`/`max` of a text column is refused by the compiler with or without a rule), the options of the distinct option), as a `CASE` over the exact raw values: `CASE WHEN <col> = ANY($n) THEN $m ... ELSE <col> END` for PostgreSQL (the values as one text-array parameter, the name as a text parameter), and `CASE WHEN CAST(<col> AS BINARY) IN (CAST(? AS BINARY), ...) THEN ? ... ELSE <col> END` for MySQL and MariaDB, so that a case-insensitive or pad-space collation never merges what the rule does not list. The values and names SHALL be parameters, never in the SQL text. A `NULL` stays `NULL`. A value that is no rule's value is unchanged. A filter on the column compares the `CASE` with the filter's value, so that a filter `Kyiv` matches every spelling of the rule named `Kyiv`. A join key (`ON`) SHALL use the column as it is stored, never the `CASE`. A query on a table or column no rule names compiles to the same SQL and parameters as before. `compile` stays pure and deterministic; the result is still checked by the SQL check, which accepts `CASE`.

#### Scenario: A grouped dimension

- **GIVEN** a rule on `orders.city` that merges `Kyiv`, `kyiv` and `Kyiv ` as `Kyiv`, and a query that counts orders by `city`
- **WHEN** it is compiled for PostgreSQL
- **THEN** the SQL selects and groups by one `CASE WHEN "orders"."city" = ANY($1) THEN $2 ELSE "orders"."city" END`, `params` hold `["Kyiv","kyiv","Kyiv "]` and `"Kyiv"`, and no spelling is in the SQL text

#### Scenario: MySQL compares bytes

- **WHEN** the same query is compiled for MySQL
- **THEN** the `CASE` tests the column cast `AS BINARY` against the values, so `kyiv` and `KYIV` on a case-insensitive column are merged only when they are listed

#### Scenario: A filter

- **WHEN** a query filters `city` equal to `Kyiv` with the rule
- **THEN** the filter is on the `CASE` and matches the rows of all three spellings

#### Scenario: No rule, no change

- **WHEN** a query is compiled without `valueRules`, or with a rule for another column
- **THEN** the SQL and `params` are equal to those compiled before this change

#### Scenario: A join key

- **WHEN** the rule's column is the key of a join
- **THEN** the `ON` condition uses the stored column

#### Scenario: A null

- **WHEN** a row has `NULL` in `city`
- **THEN** it stays `NULL` in the result and is not merged into any rule
