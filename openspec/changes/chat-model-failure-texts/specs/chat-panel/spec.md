## MODIFIED Requirements

### Requirement: Retry only where trying again can help

A failed turn SHALL show the Retry `IconButton` (as in "Stop ends the turn") for an invalid answer, `provider_unreachable`, `provider_timeout`, a provider limit (429), a provider outage (5xx), `provider_bad_response`, a network failure (the request did not reach the server or the connection dropped), a server error (5xx, except `source_error`) and `source_unreachable`. It SHALL NOT show it for `answer_cut_off`, `widget_not_found`, `remote_not_allowed`, a refused key (401, 403), `model_not_found`, `invalid_config`, any other provider status, `source_error` and the other source errors (a hidden column, a rejected query, a query that is too expensive): their message says what to change or who can.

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

#### Scenario: A provider limit or outage

- **WHEN** a failed answer has `provider_http_error` with `error.status` 429, another 500 and another 529
- **THEN** each shows its text of "Model failure texts by cause" with the red icon and a Retry icon button

#### Scenario: Setup and account causes

- **WHEN** a failed answer has `provider_http_error` with `error.status` 401, another 403, another 402, and others have `model_not_found` and `invalid_config`
- **THEN** each shows its text of "Model failure texts by cause" with the red icon and no Retry, and the request is back in the field

## ADDED Requirements

### Requirement: Model failure texts by cause (1 of 2)

A failed answer SHALL show the text of its cause, each ending "Nothing was changed.". `provider_http_error` SHALL be told by `error.status` of the answer (`generation-api`; no new field): 401 or 403; 429; 500 to 599 (529 too); any other status. `provider_bad_response` SHALL use the 500 to 599 text. The texts SHALL be those of the scenarios, character for character.

#### Scenario: A refused key

- **WHEN** a failed answer has `provider_http_error` with `error.status` 401, and another 403
- **THEN** each shows "The model refused its API key. It may have expired or been revoked. An admin needs to set a new key on the server. Nothing was changed." and no text with "say it another way"

#### Scenario: A provider limit

- **WHEN** a failed answer has `provider_http_error` with `error.status` 429
- **THEN** it shows "The model provider is limiting requests right now. Wait a minute and try again. Nothing was changed."

#### Scenario: A provider outage

- **WHEN** a failed answer has `provider_http_error` with `error.status` 500, another 529, and another has `provider_bad_response`
- **THEN** each shows "The model provider is having trouble. Try again in a few minutes. Nothing was changed."

### Requirement: Model failure texts by cause (2 of 2)

`model_not_found`, `invalid_config` and a `provider_http_error` of any other status SHALL show the texts of the scenarios, the last with the status number in place of `<status>`. `CHAT_FAILED` SHALL stay only for an answer that came back and was not valid, and for a code without a text of its own. No text SHALL name an environment variable, and no prompt text SHALL change.

#### Scenario: A model that is not available

- **WHEN** a failed answer has `model_not_found`
- **THEN** it shows "The model set on the server isn't available. An admin needs to check the model name. Nothing was changed."

#### Scenario: A model that is not set up

- **WHEN** a failed answer has `invalid_config`
- **THEN** it shows "The model isn't set up correctly on the server. An admin needs to check its settings. Nothing was changed."

#### Scenario: Another provider status

- **WHEN** a failed answer has `provider_http_error` with `error.status` 402
- **THEN** it shows "The model provider refused the request (HTTP 402). An admin can check the provider account and key. Nothing was changed."

#### Scenario: An invalid answer keeps its text

- **WHEN** a turn fails with an answer that came back and was not valid
- **THEN** it shows the text of `CHAT_FAILED` ("The model could not give a valid answer. Nothing was changed. Try again, or say it another way.") with a Retry icon button
