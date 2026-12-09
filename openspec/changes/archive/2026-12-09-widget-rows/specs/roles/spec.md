## ADDED Requirements

### Requirement: Saving a layout needs editor

The permission table SHALL have a row for `PUT /dashboards/{id}/layout` with the minimum role `editor`, beside `PUT /dashboards/{id}`; the guard refuses a `viewer` with `403` before the body is read. The test that enumerates the routes SHALL cover it. On the dashboard the route needs the level `edit` (`resource-access`), as `DELETE` and `/revert` do, and no `use` on the source.

#### Scenario: A viewer

- **WHEN** a `viewer` sends `PUT /dashboards/{id}/layout` with a body that is not JSON
- **THEN** the answer is `403` `forbidden`

#### Scenario: The table is complete

- **WHEN** the routes of the running application are listed
- **THEN** `PUT /dashboards/{id}/layout` has the row `editor`
