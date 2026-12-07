## ADDED Requirements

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
