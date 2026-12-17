## ADDED Requirements

### Requirement: The sign-out switch

In `oidc` mode an admin SHALL see in Settings -> General a `SettingsRow` with `control=switch` labelled "Sign out at <provider> too" (`providerName`), help "Signing out of Paneloom also signs you out at your identity provider.", saving at once as the privacy switches do. When `rpLogoutAvailable` is false it SHALL also show "Your provider does not support this. Signing out ends the Paneloom session only." Others and token mode SHALL NOT see the row.

#### Scenario: Admin, supported

- **WHEN** an admin opens General with `rpLogoutAvailable` true
- **THEN** the switch shows off, and turning it on calls `PUT /api/v1/settings` with `rpLogout: true`

#### Scenario: Not supported

- **WHEN** `rpLogoutAvailable` is false
- **THEN** the note shows under the row

#### Scenario: An editor

- **WHEN** an editor opens General
- **THEN** there is no such row
