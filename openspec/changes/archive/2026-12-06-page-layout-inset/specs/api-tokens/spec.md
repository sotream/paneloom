## ADDED Requirements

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
