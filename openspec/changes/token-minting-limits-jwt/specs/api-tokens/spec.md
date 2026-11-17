## ADDED Requirements

### Requirement: Minting limits for a bearer JWT

An OIDC bearer JWT SHALL carry its `exp` as the expiry of its actor, and a token minted with it SHALL NOT expire later than that `exp`. A requested expiry later than it SHALL be `400` `expires_after_parent` with `maxExpiresAt`, and an omitted `expiresInDays` SHALL give the JWT's own expiry. A cookie session and the static `AUTH_TOKEN` SHALL stay uncapped by design, as the way to create long-lived machine tokens. This extends "Minting limits" (added by `token-minting-limits`) from bearer API tokens to every actor that has an expiry.

#### Scenario: A short-lived JWT cannot mint a longer token

- **GIVEN** an admin bearer JWT that expires in 5 minutes
- **WHEN** it creates a token without `expiresInDays`, or with 30 days
- **THEN** the 30 days (and any later than `exp`) is `400` `expires_after_parent` with `maxExpiresAt` equal to the JWT's `exp`
- **AND** omitting `expiresInDays` is `201` with `expiresAt` equal to the JWT's `exp`

#### Scenario: A session is not capped

- **WHEN** a signed-in admin (cookie session) creates a token with no expiry or 365 days
- **THEN** it is `201`
