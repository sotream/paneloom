## MODIFIED Requirements

### Requirement: Source row menu

The source row SHALL have a ⋯ menu, shown to admins only. Its items, in order, SHALL be "Replace file" (only for a CSV source; a PostgreSQL source has no such item), a `MenuDivider` (only when "Replace file" is there) and Delete, which stays the last item. "View data" is a link in the row only and SHALL NOT be an item of the menu (the row has one "View data", as `review-fixes-1` decided). "Replace file" SHALL have no icon, SHALL open the dialog of `source-screens` ("Replace the file of a CSV source") and SHALL NOT be danger-toned.

#### Scenario: Editor

- **WHEN** an editor views the sources
- **THEN** no row has the ⋯ menu

#### Scenario: A CSV source

- **WHEN** an admin opens the ⋯ menu of a CSV source
- **THEN** the items are "Replace file", a divider and "Delete source", in that order, and the row's "View data" is a link, not an item

#### Scenario: A PostgreSQL source

- **WHEN** an admin opens the ⋯ menu of a PostgreSQL source
- **THEN** the only item is "Delete source" (no divider)
