## MODIFIED Requirements

### Requirement: The route table is complete

Every registered route that has an `:id` SHALL have a row in a table of needs (the level on the dashboard, on the source, or on the job's dashboard, and whether `use` is also needed), and a test SHALL fail when one is missing, in the way the permission table's test does. The row of `POST /dashboards/{id}/source` SHALL be: `edit` on the dashboard, and `use` on the source the dashboard leaves and on the source it goes to (`dashboards-api`, "A source change keeps the conversation"). The access lookups SHALL take the actor and the need as required arguments.

#### Scenario: A new route

- **WHEN** a route with `:id` is registered without a row in the table of needs
- **THEN** the completeness test fails

#### Scenario: The source route has its row

- **WHEN** the table of needs is read
- **THEN** `POST /dashboards/{id}/source` is in it with `edit` on the dashboard and `use` on both sources, and a person with `view` only on the dashboard, or without `use` on either source, is refused
