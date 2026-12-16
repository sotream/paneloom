## MODIFIED Requirements

### Requirement: The token form defaults to 90 days

The create form of Settings -> Access tokens SHALL be the dialog that "Create token is the first item of the Access tokens toolbar row" opens (the entry points are specced there; the fields are in "The create-token dialog" below), whose "Expires" `Select` SHALL offer, in this order, "30 days", "90 days", "1 year" (365 days) and "No expiration". It SHALL show "90 days" when the dialog opens and each time it is opened again. The request SHALL carry `expiresInDays` of 30, 90 or 365 for the first three, and no `expiresInDays` for "No expiration". Under the select the dialog SHALL show the exact date of the choice, "Expires on 4 Mar 2027." (day, short English month, 4-digit year, no leading zero on the day), and "Never expires. Revoke it when it's no longer needed." for "No expiration". When a deployment refuses a token with no expiry, the dialog SHALL show the server's refusal in its error Notice.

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

### Requirement: The create-token dialog

The `Dialog` titled "Create token" (opened as "Create token is the first item of the Access tokens toolbar row" says) SHALL hold, in order: a text field "Token name" (required, at most 80 characters) with the help "So you can tell tokens apart later, e.g. "Nightly export"."; "Role" as a `fieldset` of three `RadioOption`s with these descriptions (from `roles.ts`; the Share dialog has none to copy): Viewer "Opens dashboards and runs their widgets, exports included. Changes nothing.", Editor "Also creates, changes and shares dashboards, and manages alerts and reports.", Admin "Everything, including sources, settings, Activity and access tokens."; and "Expires" as a `Select` with the exact date under it. The footer has "Cancel" and the primary "Create token". After a successful create the dialog "Access token created" follows as today.

#### Scenario: The fields

- **WHEN** an admin presses "Create token"
- **THEN** a dialog opens with "Token name" and its help, the three role options with the descriptions above, "Expires" on "90 days" and "Expires on <date>." under it

## REMOVED Requirements

### Requirement: Create token is the action of the Access tokens tab

**Reason**: Its scenario names no longer describe it after #1081; it is restated under an accurate title, in parts that are each short.

**Migration**: "Create token is the first item of the Access tokens toolbar row".

## ADDED Requirements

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

