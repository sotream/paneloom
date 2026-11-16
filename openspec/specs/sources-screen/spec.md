# sources-screen Specification

## Purpose
TBD - created by archiving change source-currency. Update Purpose after archive.

## Requirements

### Requirement: An admin sets a source's currency

The add-source form (PostgreSQL and CSV) SHALL have an optional "Currency" select, and each source SHALL show its currency: as a "Currency" select for an admin, which saves at once with `PATCH /sources/:id`, and as text for everyone else. The options SHALL be "None" and every code of `Intl.supportedValuesOf("currency")` as `<code> · <name>` with the name from `Intl.DisplayNames` in English, and the help line SHALL read "Used to format money values in this source's widgets. A widget's own unit wins." A failed save SHALL keep the old value and show the generic error.

#### Scenario: Add with a currency

- **WHEN** an admin adds a source and chooses "USD · US Dollar"
- **THEN** the create request carries `currency` "USD"

#### Scenario: Change at once

- **WHEN** an admin changes a source's select from "None" to "EUR · Euro"
- **THEN** one `PATCH` carries `{ currency: "EUR" }` and the select shows EUR

#### Scenario: A viewer

- **WHEN** a person who is not an admin opens Sources
- **THEN** the currency is text and there is no select
