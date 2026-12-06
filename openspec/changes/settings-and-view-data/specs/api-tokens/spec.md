## MODIFIED Requirements

### Requirement: The token form defaults to 90 days

The create form of Settings -> Access tokens SHALL be the dialog that "Create token is the action of the Access tokens tab" opens (the entry points are specced there; the fields are in "The create-token dialog" below), whose "Expires" `Select` SHALL offer, in this order, "30 days", "90 days", "1 year" (365 days) and "No expiration". It SHALL show "90 days" when the dialog opens and each time it is opened again. The request SHALL carry `expiresInDays` of 30, 90 or 365 for the first three, and no `expiresInDays` for "No expiration". Under the select the dialog SHALL show the exact date of the choice, "Expires on 4 Mar 2027." (day, short English month, 4-digit year, no leading zero on the day), and "Never expires. Revoke it when it's no longer needed." for "No expiration". When a deployment refuses a token with no expiry, the dialog SHALL show the server's refusal in its error Notice.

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
- **THEN** the request has no `expiresInDays`, and when the dialog is opened again the select shows "90 days"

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

## ADDED Requirements

### Requirement: The create-token dialog

The `Dialog` titled "Create token" (opened as "Create token is the action of the Access tokens tab" says) SHALL hold, in order: a text field "Token name" (required, at most 80 characters) with the help "So you can tell tokens apart later, e.g. "Nightly export"."; "Role" as a `fieldset` of three `RadioOption`s with these descriptions (from `roles.ts`; the Share dialog has none to copy): Viewer "Opens dashboards and runs their widgets, exports included. Changes nothing.", Editor "Also creates, changes and shares dashboards, and manages alerts and reports.", Admin "Everything, including sources, settings, Activity and access tokens."; and "Expires" as a `Select` with the exact date under it. The footer has "Cancel" and the primary "Create token". After a successful create the dialog "Access token created" follows as today.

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
