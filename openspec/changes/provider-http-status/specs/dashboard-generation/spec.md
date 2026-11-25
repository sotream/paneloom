## ADDED Requirements

### Requirement: A failed result carries the HTTP status

This requirement extends "Provider errors, cancel and time limits". `FailureError` SHALL gain the optional `status` (an integer). When a flow ends with a `provider_http_error` (in a generate, chat or edit attempt, or in the selection call), `error.status` SHALL be the error's `details.status`. For any other code the field SHALL be absent.

#### Scenario: A 429

- **GIVEN** a scripted provider with `[new ModelError("provider_http_error", "x", { status: 429 })]`
- **WHEN** `generateDashboard` is called
- **THEN** the result is `status` `"failed"` with `error` `{ code: "provider_http_error", message: "x", status: 429 }`

#### Scenario: The selection call

- **GIVEN** table selection runs and its call rejects with `provider_http_error` and status 401
- **WHEN** `generateDashboard` is called
- **THEN** `error.status` is `401`

#### Scenario: Other codes

- **WHEN** a flow fails with `provider_unreachable` or `invalid_json`
- **THEN** `error` has no `status` key

#### Scenario: Nothing else leaks

- **WHEN** a failed result of a `provider_http_error` is serialized
- **THEN** its `error` has exactly the keys `code`, `message`, `status`
