## MODIFIED Requirements

### Requirement: Retry only where trying again can help

A failed turn SHALL show the Retry `IconButton` (as in "Stop ends the turn") for an invalid answer, `provider_unreachable`, `provider_timeout`, a network failure (the request did not reach the server or the connection dropped), a server error (5xx, except `source_error`) and `source_unreachable`. It SHALL NOT show it for `answer_cut_off`, `widget_not_found`, `remote_not_allowed` `source_error` and the other source errors (a hidden column, a rejected query, a query that is too expensive): their message says what to change.

#### Scenario: Provider errors that can be retried

- **WHEN** a turn fails with `provider_unreachable`, and another with `provider_timeout`
- **THEN** each shows its text with the red icon and a Retry icon button

#### Scenario: A network failure or a server error

- **WHEN** a turn fails because the connection dropped, and another because the server answered 500
- **THEN** each shows its message with the red icon and a Retry icon button, and the request is back in the field

#### Scenario: Source errors

- **WHEN** a turn fails with `source_unreachable`, another with `source_error`, and another with a hidden column, a rejected query or a query that is too expensive
- **THEN** the first shows a Retry icon button; the others (the `source_error` sentence of “Source read failure texts” among them) show their message with the red icon and no Retry

#### Scenario: Answer cut off

- **WHEN** the turn fails with `answer_cut_off`
- **THEN** "The answer was too long for the model and was cut off. Ask for less, or one thing at a time." shows with the red icon and no Retry, and the request is back in the field

#### Scenario: A widget that is gone

- **WHEN** the server answers `widget_not_found`
- **THEN** "That widget no longer exists." shows with the red icon and no Retry
