## MODIFIED Requirements

### Requirement: Source row menu

The source row SHALL have a ⋯ menu, shown to admins only. Its items, in order, SHALL be "View data", "Replace file" (only for a CSV source; a PostgreSQL source has no such item), a `MenuDivider` and Delete, which stays the last item. "Replace file" SHALL have no icon (like "View data"), SHALL open the dialog of `source-screens` ("Replace the file of a CSV source") and SHALL NOT be danger-toned.

#### Scenario: Editor

- **WHEN** an editor views the sources
- **THEN** no row has the ⋯ menu

#### Scenario: A CSV source

- **WHEN** an admin opens the ⋯ menu of a CSV source
- **THEN** the items are "View data", "Replace file", a divider and "Delete source", in that order

#### Scenario: A PostgreSQL source

- **WHEN** an admin opens the ⋯ menu of a PostgreSQL source
- **THEN** the items are "View data", a divider and "Delete source"
