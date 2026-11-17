## ADDED Requirements

### Requirement: Minting limits

A token minted with a bearer API token SHALL NOT have a role higher than that token's (`403` `forbidden`, as in "No escalation") and SHALL NOT expire later than that token. When the minting token has an expiry, a requested expiry later than it SHALL be `400` `expires_after_parent` with `maxExpiresAt`, and an omitted `expiresInDays` SHALL give the minting token's own expiry instead of no expiry. A minting token without an expiry SHALL impose no cap. A session, an OIDC bearer JWT and the static `AUTH_TOKEN` SHALL have no parent and no cap (the static token is an admin credential that does not expire). Revoking a token SHALL NOT revoke the tokens it minted.

#### Scenario: Child cannot outlive its parent

- **GIVEN** an admin API token that expires in 30 days
- **WHEN** it creates a token with `expiresInDays` 31, or 365
- **THEN** each is `400` `expires_after_parent`

#### Scenario: Omitted expiry follows the parent

- **WHEN** the same token creates a token without `expiresInDays`
- **THEN** it is `201` and `expiresAt` equals the parent's

#### Scenario: No cap without a parent expiry

- **WHEN** an admin API token without an expiry, or a session, creates a token with no expiry or 365 days
- **THEN** it is `201`
