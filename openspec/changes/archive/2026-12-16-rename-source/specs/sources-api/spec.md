## MODIFIED Requirements

### Requirement: A source has an optional currency

`sources` SHALL have a nullable `currency` (migration `0009_source_currency.sql`), `NULL` or three upper-case letters, and an upgrade fixture generation SHALL cover the migration. Every route that returns a source SHALL return `currency` (a code or `null`). `POST /api/v1/sources` and `POST /api/v1/sources/csv` SHALL accept an optional `currency` (a query parameter for the CSV route). `PATCH /api/v1/sources/:id` SHALL be admin only, accept `{ currency }` (a code or `null`) and `{ name }` (see "A source can be renamed"), alone or together, and no other key, answer the updated source and answer 404 `source_not_found` for an unknown id. A code SHALL be valid only when `Intl.supportedValuesOf("currency")` contains it; any other value or key SHALL be 400 `invalid_request` with its path. A change SHALL be written to the structured log with the source id, the code and the actor id.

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

### Requirement: The key of a source is derived from its name

`key` SHALL be optional on `POST /api/v1/sources` and `POST /api/v1/sources/csv`. When it is absent the service SHALL derive it from `name` with `deriveSourceKey` of `@paneloom/catalog`: the name is made lower case and Unicode-normalised (NFC), Ukrainian and Russian Cyrillic letters are transliterated with a fixed table (before any decomposition, so `й` and `ї` keep their letters), the text is then decomposed (NFKD), combining marks are removed, every run of characters outside `[a-z0-9]` becomes one `_`, leading and trailing `_` are removed, an empty result is `source`, a result that starts with a digit gets the prefix `s_`, the result is cut to 32 characters (without a trailing `_`), and when the result is the key of an existing source `_2`, `_3`, ... is added, the base being cut so that the whole is at most 32 characters, until it is free. The result SHALL match `^[a-z][a-z0-9_]{0,31}$`. A derived key that is refused by the unique index (another request took it first) SHALL be derived again, at most 5 times. When `key` is present it SHALL be validated as before (`400` when it does not match the pattern, `409` `source_key_taken` when it is in use, never changed to another key). The answer SHALL carry the key in the source view. The key SHALL NOT change after the source is created: `PATCH /api/v1/sources/:id` SHALL accept `name` and `currency` but never `key`, and no route SHALL change `key`. (Every stored dashboard has the key in `query.source`, and the model is told it as the `source` of the schema.)

#### Scenario: Slugs

- **WHEN** sources are registered without a key and the names `Shop orders`, `Production replica`, `Продажі 2024`, `2024 Sales`, `Café Münster` and `销售`
- **THEN** their keys are `shop_orders`, `production_replica`, `prodazhi_2024`, `s_2024_sales`, `cafe_munster` and `source`

#### Scenario: Collisions

- **WHEN** three sources are registered with the name `Shop orders`
- **THEN** their keys are `shop_orders`, `shop_orders_2` and `shop_orders_3`

#### Scenario: Truncation

- **GIVEN** a source named with 40 letters `a`, whose key is the 32 letters `a`
- **WHEN** a second source with the same name is registered
- **THEN** its key is 30 letters `a` followed by `_2`

#### Scenario: Two requests at once

- **WHEN** two sources with the same name are registered at the same time
- **THEN** both are `201` and their keys are different (`shop_orders` and `shop_orders_2`), and neither is `409`

#### Scenario: A key that was sent

- **WHEN** `key` `"sales"` is sent with the name `Shop orders`, and the same key is sent again
- **THEN** the first source has the key `sales`, and the second request is `409` `source_key_taken`; `key` `"Sales"` is `400` at `/key`

#### Scenario: The key never changes

- **WHEN** a source is patched with `{ key: "other" }`, with `{ name: "Other" }` and with `{ currency: "EUR" }`
- **THEN** the first is `400` `invalid_request` and the other two are `200`, and in every case the key is the one the source was created with

## ADDED Requirements

### Requirement: A source can be renamed

`PATCH /api/v1/sources/:id` SHALL accept `name` (issue #1080) with the rule of `name` on `POST /api/v1/sources`: a string of 1 to 80 characters without control characters. The name SHALL be stored as sent, as the create routes store it (the client trims what the person typed). A request with `name`, with `currency` or with both is valid; a body with neither is `400` `invalid_request`, an invalid `name` is `400` at `/name`, and the source is unchanged. The answer is the updated source view.

#### Scenario: A rename

- **GIVEN** a source "sales_Q3" with the key `sales_q3`
- **WHEN** an admin patches it with `{ name: "Sales Q4" }`
- **THEN** the answer is `200` with `name` "Sales Q4" and `key` `sales_q3`, `GET /sources` shows "Sales Q4", and the dashboards of the source still open with their old `query.source`

#### Scenario: Name and currency together

- **WHEN** an admin patches a source with `{ name: "Orders", currency: "EUR" }`
- **THEN** both change and the answer is `200`

#### Scenario: An invalid name

- **WHEN** the body has `name` "", 81 characters, a name with a newline, or a number
- **THEN** the answer is `400` `invalid_request` at `/name` and the stored name is unchanged

#### Scenario: Neither field

- **WHEN** the body is `{}`
- **THEN** the answer is `400` `invalid_request`

### Requirement: A rename touches the name only

Only `sources.name` SHALL change: the key, the dataset, the connection, the grants and every dashboard stay as they are, and no dashboard version is written. Nothing is written to a user data source; the rename is a write to the app's own store only. The route stays `admin` only and answers `404` `source_not_found` for an unknown id.

#### Scenario: Not an admin

- **WHEN** an editor patches `{ name: "Other" }`
- **THEN** the answer is `403` and the name is unchanged

#### Scenario: Unknown source

- **WHEN** an admin patches `{ name: "Other" }` on an unknown id
- **THEN** the answer is `404` `source_not_found`

### Requirement: Source names are not unique

A name that another source already has SHALL be accepted, with no `409`; the `key` tells sources apart. A `name` equal to the stored one SHALL answer `200` with the source, change nothing and write no audit entry.

#### Scenario: A name another source has

- **GIVEN** a source "Shop orders"
- **WHEN** an admin renames a second source to "Shop orders"
- **THEN** the answer is `200` and both sources are named "Shop orders" with different keys

#### Scenario: The same name

- **WHEN** an admin patches `{ name: "Shop orders" }` on a source already named "Shop orders"
- **THEN** the answer is `200`, no audit entry is written and nothing changes
