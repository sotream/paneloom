## MODIFIED Requirements

### Requirement: The schema route does not return relations

`GET /api/v1/sources/:id/schema` (a viewer may call it) SHALL introspect without `relations: true` and SHALL return exactly the keys it returned before this change; the answer SHALL NOT contain `relations`, a constraint name, a key column, or an index fact, for any role and any query parameter. The relation graph SHALL NOT be returned by any other route; it is used inside the service by the validator, the compiler and the prompt builder only.

#### Scenario: A viewer's schema answer

- **GIVEN** a source with foreign keys and a viewer's credential
- **WHEN** the schema route is called without `samples` (a viewer with `samples` above 0 is `403`, as `sources-api` says)
- **THEN** the body's keys are `namespace`, `tables`, `truncated`, and no string in it is a constraint name

#### Scenario: An editor and an admin

- **WHEN** the same call is made as an editor and as an admin
- **THEN** the answer has the same keys

#### Scenario: Cost

- **WHEN** the route is called
- **THEN** no `pg_constraint` or `pg_index` statement reaches the source
