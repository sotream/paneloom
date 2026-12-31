## ADDED Requirements

### Requirement: The time of a replacement is stored

A replacement SHALL store its time as `replaced_at` of the source, in the transaction of the swap. The source view SHALL carry it as `replacedAt` (ISO 8601) in every answer that returns a source, and leave the key out when the file was never replaced. A refused or failed replacement, a rename and a settings change SHALL NOT touch it. `createdAt` and the order of the list stay.

#### Scenario: Replaced

- **WHEN** an admin replaces the file of a CSV source
- **THEN** the `200` and the next `GET /api/v1/sources` carry `replacedAt`, and `createdAt` is unchanged

#### Scenario: Refused

- **WHEN** a replacement answers `409` `widgets_affected`
- **THEN** `replacedAt` is as before

### Requirement: Migration for the time of a replacement

Migration `0035_source_replaced_at.sql` SHALL add the nullable `sources.replaced_at timestamptz` and fill it for CSV sources from the newest `audit` row of kind `replace` with status `ok` of that source; with none it stays null. It SHALL change nothing else. The upgrade fixture `store-0034-v2.sql` and its test SHALL be added as for earlier migrations.

#### Scenario: Upgrade

- **GIVEN** a store at 0034 with one CSV replaced twice and one never replaced
- **WHEN** `migrate` runs
- **THEN** the first has the time of its second replacement and the second has null
