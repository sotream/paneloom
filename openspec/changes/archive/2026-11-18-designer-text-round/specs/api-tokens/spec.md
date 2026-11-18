## MODIFIED Requirements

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
