# api-tokens Specification

## Purpose
TBD - created by archiving change add-access-control. Update Purpose after archive.

## Requirements

### Requirement: Token lifecycle

An `admin` SHALL create a token with `POST /api/v1/tokens` `{ name, role, expiresInDays? }` (`name` 1 to 80 characters, `role` not higher than the creator's, `expiresInDays` 1 to 365, absent means 90 days, `neverExpires: true` means no expiry). The answer SHALL be `201` with `{ id, name, role, createdAt, expiresAt, token }` where `token` is `pnl_` followed by 43 base64url characters (32 random bytes); this is the only time the plaintext is returned. The store SHALL keep only the SHA-256 of the token. `GET /api/v1/tokens` SHALL list `{ id, name, role, createdBy, createdAt, expiresAt, lastUsedAt, revokedAt }` and never any secret. `DELETE /api/v1/tokens/{id}` SHALL revoke it at once (`204`; it stays in the list with `revokedAt`); revoking twice is `204`; an unknown id is `404`. A token that is expired or revoked SHALL be `401` with the usual body. `lastUsedAt` SHALL be updated at most once a minute per token and SHALL NOT make a request fail if the write fails. A token SHALL NOT be accepted for `/api/v1/tokens` management unless its role is `admin`.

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

### Requirement: The token form defaults to 90 days

The create form of Settings -> Access tokens SHALL be the dialog that "Create token is the first item of the Access tokens toolbar row" opens (the entry points are specced there; the fields are in "The create-token dialog" below), whose "Expires" `Select` SHALL offer, in this order, "30 days", "90 days", "1 year" (365 days) and "No expiration". It SHALL show "90 days" when the dialog opens and each time it is opened again. The request SHALL carry `expiresInDays` of 30, 90 or 365 for the first three, and `neverExpires: true` with no `expiresInDays` for "No expiration". Under the select the dialog SHALL show the exact date of the choice, "Expires on 4 Mar 2027." (day, short English month, 4-digit year, no leading zero on the day), and "Never expires. Revoke it when it's no longer needed." for "No expiration". When a deployment refuses a token with no expiry, the dialog SHALL show the server's refusal in its error Notice.

#### Scenario: Default and order

- **WHEN** an admin opens the dialog
- **THEN** the options are "30 days", "90 days", "1 year", "No expiration" in that order, "90 days" is selected and the date of day today + 90 shows under it as "Expires on <date>."

#### Scenario: Never expires

- **WHEN** the admin selects "No expiration"
- **THEN** "Never expires. Revoke it when it's no longer needed." shows under the select

#### Scenario: Create with the default

- **WHEN** the admin enters a name and presses "Create token"
- **THEN** the request has `expiresInDays: 90`

#### Scenario: No expiration is a choice

- **WHEN** the admin selects "No expiration" and creates a token
- **THEN** the request has `neverExpires: true` and no `expiresInDays`, and when the dialog is opened again the select shows "90 days"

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

The token list SHALL be a table like the Webhooks list (column widths follow #854; the place of its action follows #855), one `TokenRow` (`settings-components`) per token, with the columns:

- **Name**: the name, and under it "Created <date>".
- **Role**: the role.
- **Expires**: for a token that has not expired the date ("17 Nov 2027", day, short English month, 4-digit year, no leading zero on the day) or "Never" for no expiry; for an expired token "Expired <date>"; for a revoked one "Revoked <date>" (the revocation date). Every date in the tab uses that style.
- **Last used**: the time of `lastUsedAt` as "Relative time" of `app-navigation` says, or "Not used yet" when it is `null` (not "Never": the Expires cell of the same row can read "Never", and two "Never"s with different meanings side by side read badly).
- **Action**: a quiet "Revoke" button (`ghost`, size `s`, with the Lucide `ban` icon), always visible, accessible name "Revoke <name>", which opens the revoke dialog as before. There is no ⋯ menu: Revoke is the only action.

A revoked or an expired token SHALL show every cell in `text-subtle`, the end state with its date in the Expires cell, no Revoke button, and SHALL be sorted after the live ones (the order of the list is otherwise that of the API). A revoked token SHALL NOT be marked expired.

#### Scenario: Absolute date

- **GIVEN** a token that expires in 12 days
- **THEN** its row reads the name over "Created <date>", "editor", "<that date>" in the style above, and no "expires in"

#### Scenario: Expired

- **GIVEN** a token whose `expiresAt` is in the past and which is not revoked
- **THEN** its Expires cell reads "Expired <date>", every cell is `text-subtle`, it has no Revoke button and it is listed after the live tokens

#### Scenario: Revoked wins

- **GIVEN** a revoked token past its expiry
- **THEN** its Expires cell reads "Revoked <date>" and no "Expired"

#### Scenario: Revoke is always visible

- **GIVEN** a live token
- **THEN** its row shows the ghost button "Revoke" with the `ban` icon without hover or focus, and no ⋯ menu

#### Scenario: Never used

- **GIVEN** a live token with `lastUsedAt` `null` and no expiry
- **THEN** its Last used cell reads "Not used yet" and its Expires cell reads "Never"

### Requirement: Minting limits

A token minted with a bearer API token SHALL NOT have a role higher than that token's (`403` `forbidden`, as in "No escalation") and SHALL NOT expire later than that token. When the minting token has an expiry, a requested expiry later than it SHALL be `400` `expires_after_parent` with `maxExpiresAt`, an omitted `expiresInDays` SHALL give the earlier of 90 days and the minting token's own expiry, and `neverExpires: true` SHALL be `400` `expires_after_parent`. A minting token without an expiry SHALL impose no cap. A session, an OIDC bearer JWT and the static `AUTH_TOKEN` SHALL have no parent and no cap (the static token is an admin credential that does not expire). Revoking a token SHALL NOT revoke the tokens it minted.

#### Scenario: Child cannot outlive its parent

- **GIVEN** an admin API token that expires in 30 days
- **WHEN** it creates a token with `expiresInDays` 31, or 365
- **THEN** each is `400` `expires_after_parent`

#### Scenario: Omitted expiry follows the parent

- **WHEN** the same token creates a token without `expiresInDays`
- **THEN** it is `201` and `expiresAt` equals the parent's

#### Scenario: No cap without a parent expiry

- **WHEN** an admin API token without an expiry, or a session, creates a token with `neverExpires: true` or 365 days
- **THEN** it is `201`

### Requirement: Minting limits for a bearer JWT

An OIDC bearer JWT SHALL carry its `exp` as the expiry of its actor, and a token minted with it SHALL NOT expire later than that `exp`. A requested expiry later than it SHALL be `400` `expires_after_parent` with `maxExpiresAt`, and an omitted `expiresInDays` SHALL give the earlier of 90 days and the JWT's own expiry. A cookie session and the static `AUTH_TOKEN` SHALL stay uncapped by design, as the way to create long-lived machine tokens. This extends "Minting limits" (added by `token-minting-limits`) from bearer API tokens to every actor that has an expiry.

#### Scenario: A short-lived JWT cannot mint a longer token

- **GIVEN** an admin bearer JWT that expires in 5 minutes
- **WHEN** it creates a token without `expiresInDays`, or with 30 days
- **THEN** the 30 days (and any later than `exp`) is `400` `expires_after_parent` with `maxExpiresAt` equal to the JWT's `exp`
- **AND** omitting `expiresInDays` is `201` with `expiresAt` equal to the JWT's `exp`

#### Scenario: A session is not capped

- **WHEN** a signed-in admin (cookie session) creates a token with `neverExpires: true` or 365 days
- **THEN** it is `201`

### Requirement: The token list is paged

`GET /api/v1/tokens` SHALL take `limit` (1 to 200, default 200) and `offset` (from 0, default 0) as `GET /api/v1/dashboards` does, keep its order, and answer `{ tokens, next }`.

#### Scenario: Pages

- **GIVEN** three tokens
- **WHEN** `GET /api/v1/tokens?limit=2` is sent, then `?limit=2&offset=2`
- **THEN** the pages have 2 and 1 tokens, `next` is `2` and then `null`

### Requirement: The create-token dialog

The `Dialog` titled "Create token" (opened as "Create token is the first item of the Access tokens toolbar row" says) SHALL hold, in order: a text field "Token name" (required, at most 80 characters) with the help "So you can tell tokens apart later, e.g. "Nightly export"."; "Role" as a `fieldset` of three `RadioOption`s with these descriptions (from `roles.ts`; the Share dialog has none to copy): Viewer "Opens dashboards and runs their widgets, exports included. Changes nothing.", Editor "Also creates, changes and shares dashboards, and manages alerts and reports.", Admin "Everything, including sources, settings, Activity and access tokens."; and "Expires" as a `Select` with the exact date under it. The footer has "Cancel" and the primary "Create token". After a successful create the dialog "Access token created" follows as today.

#### Scenario: The fields

- **WHEN** an admin presses "Create token"
- **THEN** a dialog opens with "Token name" and its help, the three role options with the descriptions above, "Expires" on "90 days" and "Expires on <date>." under it

### Requirement: Expiry options limited by the signed-in credential

When `expiresAt` of `GET /api/v1/session` is not `null`, the options of "Expires" dated after it, and "No expiration", SHALL be disabled with the hint "Longer than your own token, which expires on <date>." (`<date>` is `expiresAt` of the session in the date style of the tab, "4 Mar 2027"; the reason shows in the menu, before Create), instead of the `expires_after_parent` error after Create. If 90 days is disabled the dialog opens on the longest enabled option. The server's `400` stays as the fallback.

#### Scenario: A limited credential

- **GIVEN** the admin is signed in with a token that expires in 45 days
- **WHEN** the dialog opens
- **THEN** "30 days" is enabled, "90 days", "1 year" and "No expiration" are disabled with the hint "Longer than your own token, which expires on <that date>.", and "30 days" is selected

#### Scenario: A credential that does not expire

- **GIVEN** `expiresAt` of the session is `null`
- **THEN** all four options are enabled

### Requirement: The Access tokens empty state

With no token the tab SHALL show an `EmptyState` without illustration, as Webhooks does, with the heading "No access tokens yet", the description "Access tokens let a script or another service use this server, with a role you choose.", and the primary button "Create token"; no other create button is on the page while the list is empty (with tokens the action is the tab's, as #855 places it).

#### Scenario: Empty

- **GIVEN** no tokens
- **WHEN** an admin opens `#/settings/access-tokens`
- **THEN** "No access tokens yet" and its description show with exactly one "Create token" button

### Requirement: Access tokens copy

The tab SHALL say "access tokens" wherever it names them: the intro line reads "Access tokens let a script or another service use this server. Each has a role and can expire." and no text says "API tokens".

#### Scenario: No "API tokens"

- **WHEN** an admin opens the tab with and without tokens
- **THEN** no text on the page contains "API tokens"

### Requirement: Create token is the first item of the Access tokens toolbar row (1 of 2)

For an `admin`, the Access tokens tab SHALL show "Create token" as the first item of the toolbar row, followed by the count "5 tokens · 3 active" (`app-navigation` "The toolbar row of a list page"); the tab bar holds the tabs only.

#### Scenario: Create token opens the form

- **WHEN** an admin presses "Create token" in the toolbar row of `#/settings/access-tokens`
- **THEN** a dialog "Create token" opens with Token name, Role and Expires ("90 days"), and "Create token" with an empty name shows the error under "Token name" and sends nothing

#### Scenario: Empty list

- **GIVEN** no token exists
- **WHEN** an admin opens the tab
- **THEN** the empty state holds "Create token" and there is no toolbar row

### Requirement: Create token is the first item of the Access tokens toolbar row (2 of 2)

It SHALL open the form of "The token form defaults to 90 days" in a `Dialog` titled "Create token" with "Cancel" and "Create token"; the fields, defaults, validation and request are unchanged, and the dialog of "The created dialog shows the role and the expiry" follows a success.

With no token, the `EmptyState` holds the one action.

#### Scenario: The table is framed

- **WHEN** the tab lists tokens
- **THEN** the table has the frame of "One table look", its border on the inset line, and the Revoke buttons are inside it

### Requirement: The API default is 90 days

`POST /api/v1/tokens` without `expiresInDays` SHALL create a token that expires in 90 days. A token without expiry SHALL need `neverExpires: true` (`expiresAt: null`). `neverExpires` with `expiresInDays`, or with any value but `true`, SHALL be `400` `invalid_request`. `expiresInDays` SHALL stay an integer from 1 to 365; `null` SHALL stay `400`. Existing tokens SHALL keep their expiry. This replaces "absent means no expiry" in "Token lifecycle".

#### Scenario: Omitted means 90 days

- **WHEN** a script posts `{ name, role }`
- **THEN** the answer is `201` with `expiresAt` 90 days after creation

#### Scenario: Never is explicit

- **WHEN** a script posts `{ name, role, neverExpires: true }`
- **THEN** the answer is `201` with `expiresAt: null`

#### Scenario: Refused shapes

- **WHEN** a script posts `neverExpires: true` with `expiresInDays: 30`, `neverExpires: false`, and `expiresInDays: null`
- **THEN** each is `400` `invalid_request`

### Requirement: The default and never under a parent with an expiry

A token minted by a bearer API token or JWT that expires SHALL, without `expiresInDays`, expire at the earlier of 90 days and the minting credential's own expiry. `neverExpires: true` SHALL then be `400` `expires_after_parent` with `maxExpiresAt`. A session or the static `AUTH_TOKEN` has no parent. This replaces "an omitted `expiresInDays` SHALL give the minting token's own expiry" in "Minting limits".

#### Scenario: Short parent

- **GIVEN** an admin token that expires in 30 days
- **WHEN** it creates a token with no expiry field, and another with `neverExpires: true`
- **THEN** the first expires with its parent; the second is `400` `expires_after_parent`

### Requirement: The form sends never as neverExpires

"No expiration" of the create dialog SHALL send `neverExpires: true` and no `expiresInDays`; the other options keep `expiresInDays` 30, 90 or 365. The default option stays "90 days".

#### Scenario: No expiration

- **WHEN** an admin selects "No expiration" and creates a token
- **THEN** the request body has `neverExpires: true` and no `expiresInDays`

### Requirement: Create access token dialog

The dialog SHALL be titled "Create access token". The role descriptions SHALL be "Reads dashboards and their data.", "Also builds and edits dashboards, alerts and reports." and "Everything, including settings, tokens and webhooks." (Figma 773:8682).

#### Scenario: Opening

- **WHEN** an admin presses "Create token"
- **THEN** the dialog is titled "Create access token"
