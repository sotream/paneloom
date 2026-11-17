## ADDED Requirements

### Requirement: One CSV upload at a time

A replica SHALL load at most one CSV file at a time (a file is held in memory while it is parsed and loaded). `POST /api/v1/sources/csv` SHALL take the single slot of the process after its query is validated and before it reads the body or touches the database; when the slot is taken it SHALL answer `429` `csv_busy` at once, without reading the body and without creating anything. The slot SHALL be released when the request ends, whatever the outcome. Every route that loads a CSV file SHALL use the same slot. `429` SHALL be listed for the route in the OpenAPI document.

#### Scenario: A second upload while one runs

- **GIVEN** an upload whose body has been started and not finished
- **WHEN** a second `POST /api/v1/sources/csv` is sent
- **THEN** it answers `429` `csv_busy` and no source or dataset is created for it; when the first upload ends, a third upload succeeds

#### Scenario: A rejected file frees the slot

- **WHEN** an upload is rejected (`422`) and another is sent after it
- **THEN** the other is not `429`

#### Scenario: A padded file is refused

- **WHEN** a file of a 200-column header and a million rows of one cell is uploaded
- **THEN** the answer is `422` `csv_invalid` with `reason` `csv_too_many_cells` and the service keeps answering
