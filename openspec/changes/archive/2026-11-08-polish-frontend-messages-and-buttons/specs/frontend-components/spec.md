## ADDED Requirements

### Requirement: Provider-neutral failure text

The sentence shown when the model cannot be reached SHALL NOT name a model provider.

#### Scenario: A hosted model

- **WHEN** the model call fails with `provider_unreachable`
- **THEN** the sentence is "The model could not be reached. Check that the model server is running and its settings are correct." and contains no provider name

### Requirement: One primary button per layer

A screen SHALL show at most one `primary` button in each layer, the page and an open dialog being separate layers, and a button that opens a dialog SHALL be `secondary`. The sign-in screen SHALL show the identity-provider link as `primary` when that sign-in mode is on and then the token form's submit as `secondary`, and SHALL show the token form's submit as `primary` when it is the only mode.

#### Scenario: A dialog over a list

- **WHEN** the Sources screen shows its list and a dialog is open
- **THEN** the page has no `primary` button and the dialog has exactly one

#### Scenario: Sign-in with a provider

- **WHEN** the sign-in screen shows the identity-provider link and the token form
- **THEN** exactly one `primary` button is on screen, the link, and the token submit is `secondary`

### Requirement: Widget error codes

A widget that failed to run SHALL show a short code beside its sentence: `E_QUERY_TIMEOUT`, `E_SOURCE_UNREACHABLE` or `E_QUERY_REJECTED` for the backend codes `query_timeout`, `source_unreachable` and `query_rejected`, `E_RATE_LIMITED` for a rate limit, and `E_UNKNOWN` for anything else, including a missing code. Raw error text SHALL NOT be shown.

#### Scenario: A known code

- **WHEN** the run fails with the backend code `query_timeout`
- **THEN** the widget shows `E_QUERY_TIMEOUT` and the sentence "The query took too long."

#### Scenario: An unknown failure

- **WHEN** the run fails with a code the list does not have, or with raw text
- **THEN** the widget shows `E_UNKNOWN` and a generic sentence, and the raw text is not on the page
