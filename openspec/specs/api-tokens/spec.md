# api-tokens Specification

## Purpose
TBD - created by archiving change add-access-control. Update Purpose after archive.

## Requirements

### Requirement: Token lifecycle

An `admin` SHALL create a token with `POST /api/v1/tokens` `{ name, role, expiresInDays? }` (`name` 1 to 80 characters, `role` not higher than the creator's, `expiresInDays` 1 to 365, absent means no expiry). The answer SHALL be `201` with `{ id, name, role, createdAt, expiresAt, token }` where `token` is `pnl_` followed by 43 base64url characters (32 random bytes); this is the only time the plaintext is returned. The store SHALL keep only the SHA-256 of the token. `GET /api/v1/tokens` SHALL list `{ id, name, role, createdBy, createdAt, expiresAt, lastUsedAt, revokedAt }` and never any secret. `DELETE /api/v1/tokens/{id}` SHALL revoke it at once (`204`; it stays in the list with `revokedAt`); revoking twice is `204`; an unknown id is `404`. A token that is expired or revoked SHALL be `401` with the usual body. `lastUsedAt` SHALL be updated at most once a minute per token and SHALL NOT make a request fail if the write fails. A token SHALL NOT be accepted for `/api/v1/tokens` management unless its role is `admin`.

#### Scenario: Create, use, revoke

- **WHEN** an admin creates an `editor` token, a request with it generates a dashboard, and the admin revokes the token
- **THEN** the first request succeeds and the same request after revocation is `401`

#### Scenario: Only the hash is stored

- **WHEN** the `api_tokens` table is read after creating a token
- **THEN** no column contains the plaintext or any substring of it longer than the `pnl_` prefix

#### Scenario: No escalation

- **WHEN** an `editor` calls `POST /api/v1/tokens`, and an `admin` asks for a role that does not exist
- **THEN** the first is `403` `{"error":"forbidden"}`, the second `400` `invalid_request`

#### Scenario: Expiry

- **GIVEN** a token created with `expiresInDays: 1` and a clock one day and a second later
- **WHEN** it is used
- **THEN** the answer is `401`

#### Scenario: Audit

- **WHEN** a token is created and revoked
- **THEN** the log line for each names the token id and the actor, never the token
