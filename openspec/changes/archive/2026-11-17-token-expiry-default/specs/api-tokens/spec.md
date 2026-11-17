## ADDED Requirements

### Requirement: The API default is no expiry

`POST /api/v1/tokens` without `expiresInDays` SHALL create a token that never expires (`expiresAt: null`), as before. `expiresInDays` SHALL stay an integer from 1 to 365; `null` SHALL stay invalid (`400`). The 90-day default belongs to the Access tokens form only.

#### Scenario: Omitted means never

- **WHEN** a script posts `{ name, role }` without `expiresInDays`
- **THEN** the answer is `201` with `expiresAt: null`

#### Scenario: An explicit lifetime is honoured

- **WHEN** a script posts `expiresInDays: 90`
- **THEN** `expiresAt` is 90 days after creation

### Requirement: The token form defaults to 90 days

The "Expires" select of Settings -> Access tokens SHALL offer, in this order, "In 30 days", "In 90 days", "In a year" (365 days) and "Never". It SHALL show "In 90 days" when the form opens and after a token is created. The request SHALL carry `expiresInDays` of 30, 90 or 365 for the first three, and no `expiresInDays` for Never.

#### Scenario: Default and order

- **WHEN** an admin opens the tab
- **THEN** the options are "In 30 days", "In 90 days", "In a year", "Never" in that order and "In 90 days" is selected

#### Scenario: Create with the default

- **WHEN** the admin enters a name and presses "Create token"
- **THEN** the request has `expiresInDays: 90`

#### Scenario: Never is a choice

- **WHEN** the admin selects "Never" and creates a token
- **THEN** the request has no `expiresInDays`, and after the dialog closes the select shows "In 90 days" again

### Requirement: The created dialog shows the role and the expiry

After a token is created the app SHALL show a dialog titled "Access token created" with the text "Copy it now and keep it somewhere safe. You won’t see it again: if you lose it, revoke it and create a new one.", the token value with a Copy button, the line "Role: <role> · expires in <N> days" (N from `expiresAt`, rounded up; "1 day" for one), "Role: <role> · never expires" when `expiresAt` is `null`, and a Done button that closes it. The token value SHALL be shown only in this dialog.

#### Scenario: The designer's line

- **WHEN** an `editor` token is created with the default
- **THEN** the dialog shows "Role: editor · expires in 90 days" and the token value

#### Scenario: Never expires

- **WHEN** a token is created with "Never"
- **THEN** the line reads "Role: <role> · never expires"

#### Scenario: Shown once

- **WHEN** the dialog is closed and the list is read
- **THEN** no text on the page contains the token value

### Requirement: The list shows the role and the expiry

Each token in the list SHALL show "Role: <role> · expires in <N> days" ("expires today" under one day, "never expires" for no expiry) and "Expires <date>" (`en-US`, month, day, year). A token past its `expiresAt` SHALL show "Expired <date>" instead, as words. A revoked token SHALL keep "Revoked <date>" and SHALL NOT be marked expired.

#### Scenario: Relative and absolute

- **GIVEN** a token that expires in 12 days
- **THEN** its row reads "Role: editor · expires in 12 days" and "Expires <that date>"

#### Scenario: Expired

- **GIVEN** a token whose `expiresAt` is in the past and which is not revoked
- **THEN** its row shows "Expired <date>" and no "expires in"

#### Scenario: Revoked wins

- **GIVEN** a revoked token past its expiry
- **THEN** its row shows "Revoked <date>" and no "Expired"
