## ADDED Requirements

### Requirement: Query cost guard variables

For `serve`, the configuration SHALL read `QUERY_MAX_COST` (an integer from 0 to 1000000000000, default `1000000`; `0` turns the cost limit off), `QUERY_MAX_ESTIMATED_ROWS` (an integer from 0 to 1000000000000, default `5000000`; `0` turns the rows limit off) and `EXPLAIN_TIMEOUT` (an integer number of seconds from 1 to 10, default `3`). A value that is not a plain integer in range is a configuration error that names the variable and the range ("QUERY_MAX_COST: must be an integer from 0 to 1000000000000 (0 is off)") and never the value of another variable. The three SHALL be listed in `docs/configuration.md` with their defaults and meaning, and in `ENV_VARS`. They are per replica and read at start. `migrate` and `healthcheck` do not read them.

#### Scenario: Defaults

- **WHEN** `serve` starts with none of the three set
- **THEN** the configuration has `maxCost` 1000000, `maxEstimatedRows` 5000000 and `explainTimeoutMs` 3000

#### Scenario: Off

- **WHEN** `serve` starts with `QUERY_MAX_COST=0` and `QUERY_MAX_ESTIMATED_ROWS=0`
- **THEN** it starts and the guard is off

#### Scenario: Invalid

- **WHEN** `serve` starts with `QUERY_MAX_COST=-1`, `QUERY_MAX_ESTIMATED_ROWS=1e6` or `EXPLAIN_TIMEOUT=11`
- **THEN** it exits `1` and stderr names that variable and its range
