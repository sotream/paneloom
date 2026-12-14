## MODIFIED Requirements

### Requirement: Widget error codes

A widget that failed to run SHALL show a short code beside its sentence: `E_QUERY_TIMEOUT`, `E_SOURCE_UNREACHABLE`, `E_SOURCE_ERROR` or `E_QUERY_REJECTED` for the backend codes `query_timeout`, `source_unreachable`, `source_error` and `query_rejected`, `E_RATE_LIMITED` for a rate limit, and `E_UNKNOWN` for anything else, including a missing code. Raw error text SHALL NOT be shown.

#### Scenario: A known code

- **WHEN** the run fails with the backend code `query_timeout`
- **THEN** the widget shows `E_QUERY_TIMEOUT` and the sentence "The query took too long."

#### Scenario: A source error

- **WHEN** the run fails with the backend code `source_error`
- **THEN** the widget shows `E_SOURCE_ERROR` and the sentence "The data source returned an error. Ask an admin to check that its database user can read the tables.", and not "The data source could not be reached."

#### Scenario: An unknown failure

- **WHEN** the run fails with a code the list does not have, or with raw text
- **THEN** the widget shows `E_UNKNOWN` and a generic sentence, and the raw text is not on the page

## ADDED Requirements

### Requirement: Source read failure texts

The shared source messages (`sourceErrors` of the frontend) SHALL have a sentence for `source_error` and for `query_timeout`, used wherever a failed read of a source shows a message (the sources screen, the Ask AI panel, the build screen): `source_error`: "The data source returned an error. Ask an admin to check that its database user can read the tables."; `query_timeout`: "The data source took too long to answer. Try again." The sentence of `source_unreachable` ("The data source could not be reached.") SHALL be shown only for that code. A code that has no sentence still shows the generic one.

#### Scenario: Permission error on the schema

- **WHEN** the schema read answers `502` `source_error`
- **THEN** the message is the `source_error` sentence, and nowhere does it say that the source could not be reached

#### Scenario: Timeout on the schema

- **WHEN** a read of the source answers `504` `query_timeout`
- **THEN** the message is "The data source took too long to answer. Try again."
