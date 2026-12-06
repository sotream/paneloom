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

### Requirement: The API default is no expiry

`POST /api/v1/tokens` without `expiresInDays` SHALL create a token that never expires (`expiresAt: null`), as before. `expiresInDays` SHALL stay an integer from 1 to 365; `null` SHALL stay invalid (`400`). The 90-day default belongs to the Access tokens form only.

#### Scenario: Omitted means never

- **WHEN** a script posts `{ name, role }` without `expiresInDays`
- **THEN** the answer is `201` with `expiresAt: null`

#### Scenario: An explicit lifetime is honoured

- **WHEN** a script posts `expiresInDays: 90`
- **THEN** `expiresAt` is 90 days after creation

### Requirement: The token form defaults to 90 days

The "Expires" select of Settings -> Access tokens SHALL offer, in this order, "30 days", "90 days", "1 year" (365 days) and "No expiration". It SHALL show "90 days" when the form opens and after a token is created. The request SHALL carry `expiresInDays` of 30, 90 or 365 for the first three, and no `expiresInDays` for "No expiration". When a deployment refuses a token with no expiry, the form SHALL show the server's refusal in its error Notice.

#### Scenario: Default and order

- **WHEN** an admin opens the tab
- **THEN** the options are "30 days", "90 days", "1 year", "No expiration" in that order and "90 days" is selected

#### Scenario: Create with the default

- **WHEN** the admin enters a name and presses "Create token"
- **THEN** the request has `expiresInDays: 90`

#### Scenario: No expiration is a choice

- **WHEN** the admin selects "No expiration" and creates a token
- **THEN** the request has no `expiresInDays`, and after the dialog closes the select shows "90 days" again

### Requirement: The created dialog shows the role and the expiry

After a token is created the app SHALL show a dialog titled "Access token created" with the text "Copy it now and keep it somewhere safe. You won’t see it again: if you lose it, revoke it and create a new one.", the token value with a Copy button, the line "Role: <role> · expires <date>" (<date> is day, short English month and year from `expiresAt`, no leading zero on the day: "expires 17 Nov 2027"), "Role: <role> · never expires" when `expiresAt` is `null`, and a Done button that closes it. The token value SHALL be shown only in this dialog.

#### Scenario: The designer's line

- **WHEN** an `editor` token is created with the default
- **THEN** the dialog shows "Role: editor · expires <date 90 days on>" in that style and the token value

#### Scenario: Never expires

- **WHEN** a token is created with "No expiration"
- **THEN** the line reads "Role: <role> · never expires"

#### Scenario: Shown once

- **WHEN** the dialog is closed and the list is read
- **THEN** no text on the page contains the token value

### Requirement: The list shows the role and the expiry

Each token in the list SHALL show "Role: <role>" and, for a token that has not expired, "Expires <date>" (day, short English month, 4-digit year, no leading zero on the day: "Expires 17 Nov 2027") or "Never expires" for no expiry. Every date in the tab uses that style. A token past its `expiresAt` SHALL show "Expired <date>" (same date style) instead, as words. A revoked token SHALL keep "Revoked <date>" and SHALL NOT be marked expired.

#### Scenario: Absolute date

- **GIVEN** a token that expires in 12 days
- **THEN** its row reads "Role: editor" and "Expires <that date>" in the style above, and no "expires in"

#### Scenario: Expired

- **GIVEN** a token whose `expiresAt` is in the past and which is not revoked
- **THEN** its row shows "Expired <date>" and no "expires in"

#### Scenario: Revoked wins

- **GIVEN** a revoked token past its expiry
- **THEN** its row shows "Revoked <date>" and no "Expired"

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

### Requirement: The token list is paged

`GET /api/v1/tokens` SHALL take `limit` (1 to 200, default 200) and `offset` (from 0, default 0) as `GET /api/v1/dashboards` does, keep its order, and answer `{ tokens, next }`.

#### Scenario: Pages

- **GIVEN** three tokens
- **WHEN** `GET /api/v1/tokens?limit=2` is sent, then `?limit=2&offset=2`
- **THEN** the pages have 2 and 1 tokens, `next` is `2` and then `null`

### Requirement: Create token is the action of the Access tokens tab

For an `admin`, the Access tokens tab SHALL show "Create token" in the tab bar (`app-navigation` "The tab bar"). It SHALL open the form of "The token form defaults to 90 days" in a `Dialog` titled "Create token" with "Cancel" and "Create token"; the fields, defaults, validation and request are unchanged, and the dialog of "The created dialog shows the role and the expiry" follows a success. With no token, the `EmptyState` holds the one action.

#### Scenario: Create token opens the form

- **WHEN** an admin presses "Create token" in the tab bar of `#/settings/access-tokens`
- **THEN** a dialog "Create token" opens with Token name, Role and Expires ("90 days"), and "Create token" with an empty name shows the error under "Token name" and sends nothing

#### Scenario: Empty list

- **GIVEN** no token exists
- **WHEN** an admin opens the tab
- **THEN** the empty state holds "Create token" and the tab bar holds no action

#### Scenario: The table is bordered

- **WHEN** the tab lists tokens
- **THEN** the table's border is on the text line of "All text sits on one line"
