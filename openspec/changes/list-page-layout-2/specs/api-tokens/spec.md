## MODIFIED Requirements

### Requirement: Create token is the action of the Access tokens tab

For an `admin`, the Access tokens tab SHALL show "Create token" as the first item of the toolbar row, followed by the count "5 tokens · 3 active" (`app-navigation` "The toolbar row of a list page"); the tab bar holds the tabs only. It SHALL open the form of "The token form defaults to 90 days" in a `Dialog` titled "Create token" with "Cancel" and "Create token"; the fields, defaults, validation and request are unchanged, and the dialog of "The created dialog shows the role and the expiry" follows a success. With no token, the `EmptyState` holds the one action.

#### Scenario: Create token opens the form

- **WHEN** an admin presses "Create token" in the toolbar row of `#/settings/access-tokens`
- **THEN** a dialog "Create token" opens with Token name, Role and Expires ("90 days"), and "Create token" with an empty name shows the error under "Token name" and sends nothing

#### Scenario: Empty list

- **GIVEN** no token exists
- **WHEN** an admin opens the tab
- **THEN** the empty state holds "Create token" and there is no toolbar row

#### Scenario: The table is bordered

- **WHEN** the tab lists tokens
- **THEN** the table has the frame of "One table look", its border on the inset line, and the Revoke buttons are inside it

