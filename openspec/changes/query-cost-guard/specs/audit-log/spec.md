## ADDED Requirements

### Requirement: A refused run is recorded

A widget run that the cost guard refused SHALL write exactly one audit entry of kind `run` with `status` `refused`, `sql` and `params` the compiled query that was not executed (as for the other run statuses), and `text` a line of counts only, in the form "Estimated cost <C> (limit <L>), <R> rows held (limit <M>)" with integers (a limit that is off is written `off`). The entry SHALL NOT contain the plan, a node type, a table or index name beyond those already in `sql`, or any value other than the parameters of the run. `refused` is a status of runs next to `ok`, `rejected`, `timeout` and `unreachable`; `rejected` keeps its meaning (a query the compiler refused, a budget). A run that ends because the estimate timed out is `timeout`, and a refused extra aggregate writes no entry. `GET /api/v1/runs` lists the entry like any other and shows `text` for it.

#### Scenario: A refusal is recorded

- **GIVEN** the heavy widget of the cost guard scenarios with `QUERY_MAX_COST=1000`
- **WHEN** it is run once
- **THEN** `GET /api/v1/runs?kind=run` lists one entry with `status` `refused`, `sql` and `params` of the widget, and `text` "Estimated cost <C> (limit 1000), <R> rows held (limit 5000000)" where `C` and `R` are the integers of the refusal

#### Scenario: Nothing of the plan

- **WHEN** the entry is serialised
- **THEN** it contains no `Seq Scan`, `Sort`, index name or `Plan`, and no result row
