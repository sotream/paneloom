## ADDED Requirements

### Requirement: Join variables

For `serve`, the configuration SHALL read `QUERY_MAX_JOINS` (an integer from 0 to 4, default `4`; `0` turns joins off: no relation is read, offered to the model or accepted, and a query with `joins` is `join_disabled`) and `QUERY_INDEX_HINT_ROWS` (an integer from 0 to 1000000000000, default `100000`; `0` turns the index hint off, and the guard then asks for no plan nodes). A value that is not a plain integer in range is a configuration error that names the variable and the range ("QUERY_MAX_JOINS: must be an integer from 0 to 4 (0 is off)") and never the value of another variable. Both are per replica, read at start, and SHALL be listed in `docs/configuration.md` (the existing test keeps the file equal to the code's list). They follow the names and the style of `QUERY_MAX_COST` and `QUERY_MAX_ESTIMATED_ROWS`.

#### Scenario: Defaults

- **WHEN** `serve` starts with neither set
- **THEN** the configuration has `maxJoins` 4 and `indexHintRows` 100000

#### Scenario: Off

- **WHEN** `serve` starts with `QUERY_MAX_JOINS=0` and `QUERY_INDEX_HINT_ROWS=0`
- **THEN** it starts, introspection for runs asks for no relations and the guard asks for no nodes

#### Scenario: Invalid

- **WHEN** `QUERY_MAX_JOINS=5` or `QUERY_INDEX_HINT_ROWS=-1` or `QUERY_MAX_JOINS=two`
- **THEN** `serve` exits with a message that names the variable and its range, and never prints another variable's value

#### Scenario: The reference

- **WHEN** `docs/configuration.md` is compared with `ENV_VARS`
- **THEN** both variables are in each, with the same default and range
