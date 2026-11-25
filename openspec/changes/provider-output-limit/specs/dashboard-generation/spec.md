## MODIFIED Requirements

### Requirement: A failed result carries the HTTP status

This requirement extends "Provider errors, cancel and time limits". `FailureError` SHALL gain the optional `status` (an integer) and the optional `providerCode` (a string). When a flow ends with a `provider_http_error` (in a generate, chat or edit attempt, or in the selection call), `error.status` SHALL be the error's `details.status`, and `error.providerCode` SHALL be its `details.providerCode` when that is a string matching `^[a-z0-9_.-]{1,64}$`; otherwise the field SHALL be absent. For any other code both fields SHALL be absent. A `provider_http_error` ends the flow without a repair, whatever its `providerCode`.

#### Scenario: A 429

- **GIVEN** a scripted provider with `[new ModelError("provider_http_error", "x", { status: 429 })]`
- **WHEN** `generateDashboard` is called
- **THEN** the result is `status` `"failed"` with `error` `{ code: "provider_http_error", message: "x", status: 429 }`

#### Scenario: A provider code

- **GIVEN** a scripted provider with `[new ModelError("provider_http_error", "x", { status: 400, providerCode: "json_validate_failed" })]`
- **WHEN** `generateDashboard` is called
- **THEN** the provider was called once and the result is `status` `"failed"` with `error` `{ code: "provider_http_error", message: "x", status: 400, providerCode: "json_validate_failed" }`

#### Scenario: The selection call

- **GIVEN** table selection runs and its call rejects with `provider_http_error` and status 401
- **WHEN** `generateDashboard` is called
- **THEN** `error.status` is `401` and `error` has no `providerCode` key

#### Scenario: Other codes

- **WHEN** a flow fails with `provider_unreachable` or `invalid_json`
- **THEN** `error` has neither a `status` nor a `providerCode` key

#### Scenario: Nothing else leaks

- **WHEN** a failed result of a `provider_http_error` with a provider code is serialized
- **THEN** its `error` has exactly the keys `code`, `message`, `status`, `providerCode`; without a provider code exactly `code`, `message`, `status`
