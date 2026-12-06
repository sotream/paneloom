# auth Specification

## Purpose
TBD - created by archiving change add-app-backend. Update Purpose after archive.

## Requirements

### Requirement: Bearer token

Every route under `/api/v1` except `GET /api/v1/openapi.json` SHALL require the header `Authorization: Bearer <AUTH_TOKEN>`. The scheme name is case-insensitive; the token is compared in constant time. A missing, malformed or wrong credential SHALL give status `401`, the header `www-authenticate: Bearer`, and the body `{"error":"unauthorized"}`, with the same body for every cause. The check SHALL run before body parsing, routing parameters and any store or source access. The token SHALL never appear in a log line, a response or an error. The probes `/livez`, `/readyz`, `/startupz` SHALL need no credential. Any other path under `/api/` SHALL answer `404` `{"error":"not_found"}` with or without a credential. A request to an existing route with an unsupported method SHALL answer `405` with an `allow` header after authentication.

#### Scenario: Accepted

- **WHEN** `GET /api/v1/session` is sent with `Authorization: Bearer T`
- **THEN** the status is `200` and the body is `{"ok":true,"version":"<package version>"}`

#### Scenario: Rejected

- **WHEN** `GET /api/v1/session` is sent with no header, with `Bearer wrong`, with `Basic <T base64>`, with `Bearer` and nothing else, with `Bearer T extra`, and with the token in the query string
- **THEN** every response is `401` with `www-authenticate: Bearer` and the body `{"error":"unauthorized"}`

#### Scenario: Auth before everything

- **WHEN** `POST /api/v1/sources` is sent with no credential and a body that is not JSON, and `GET /api/v1/dashboards/not-a-uuid` is sent with no credential
- **THEN** both are `401`, not `400` or `404`

#### Scenario: Probes and OpenAPI stay open

- **WHEN** `GET /livez`, `GET /readyz`, `GET /startupz` and `GET /api/v1/openapi.json` are sent with no credential
- **THEN** the statuses are those of group 1 for the probes (`200` when ready) and `200` for the document

#### Scenario: Unknown API path

- **WHEN** `GET /api/v1/nope` and `GET /api/other` are sent, with and without the credential
- **THEN** all four responses are `404` with `{"error":"not_found"}`

#### Scenario: Token not logged

- **WHEN** requests with the correct and with a wrong token have been sent and the process output is read
- **THEN** neither `T` nor the wrong token appears in it

#### Scenario: Method

- **WHEN** `DELETE /api/v1/session` is sent with the credential
- **THEN** the status is `405` with `allow: GET`

### Requirement: The session answer carries the credential's expiry

`GET /api/v1/session` SHALL add `expiresAt` to its body: the expiry that limits a token minted with the calling credential, as an ISO 8601 string (an API token's `expiresAt`, an OIDC bearer JWT's `exp`), or `null` when no limit applies (the static `AUTH_TOKEN`, a token without expiry, and a cookie session, which "Minting limits" leaves uncapped). The existing keys stay. The app uses it so the create-token dialog can disable the expiry options that a token minted with this credential could not have ("Minting limits" in `api-tokens`).

#### Scenario: A token with an expiry

- **GIVEN** an admin API token that expires on 2027-01-10T00:00:00Z
- **WHEN** `GET /api/v1/session` is sent with it
- **THEN** the body has `expiresAt` `"2027-01-10T00:00:00.000Z"`

#### Scenario: The static token

- **WHEN** `GET /api/v1/session` is sent with the static `AUTH_TOKEN`
- **THEN** the body has `expiresAt` `null`

#### Scenario: A cookie session

- **WHEN** `GET /api/v1/session` is sent with a cookie session
- **THEN** the body has `expiresAt` `null`
