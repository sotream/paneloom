## ADDED Requirements

### Requirement: A source has an optional currency

`sources` SHALL have a nullable `currency` (migration `0009_source_currency.sql`), `NULL` or three upper-case letters, and an upgrade fixture generation SHALL cover the migration. Every route that returns a source SHALL return `currency` (a code or `null`). `POST /api/v1/sources` and `POST /api/v1/sources/csv` SHALL accept an optional `currency` (a query parameter for the CSV route). `PATCH /api/v1/sources/:id` SHALL be admin only, accept only `{ currency }` (a code or `null`), answer the updated source and answer 404 `source_not_found` for an unknown id. A code SHALL be valid only when `Intl.supportedValuesOf("currency")` contains it; any other value or key SHALL be 400 `invalid_request` with its path. A change SHALL be written to the structured log with the source id, the code and the actor id.

#### Scenario: Set and clear

- **WHEN** an admin patches a source with `{ currency: "EUR" }` and then `{ currency: null }`
- **THEN** the source reads `EUR` and then `null`, and `GET /sources` shows the same

#### Scenario: An invalid code

- **WHEN** the body has `currency` "EURO", "eur" or "XXQ"
- **THEN** the answer is 400 `invalid_request` at `/currency` and the source is unchanged

#### Scenario: Not an admin

- **WHEN** an editor patches a source
- **THEN** the answer is 403

#### Scenario: Create with a currency

- **WHEN** an admin creates a source with `currency` "USD"
- **THEN** the created source has `currency` "USD"
