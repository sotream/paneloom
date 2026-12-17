## ADDED Requirements

### Requirement: The sign-out setting

This requirement extends "Settings". In `oidc` mode, `GET /api/v1/settings` and the answer of `PUT` SHALL hold `rpLogout` (boolean, `false` by default, also after an upgrade) and `rpLogoutAvailable` (true when discovery has an `end_session_endpoint`) for an `admin` only. `PUT` SHALL accept `rpLogout` as an optional boolean from an admin only: absent leaves it unchanged, another type is `400` `invalid_request`. In token mode neither key exists.

#### Scenario: Default

- **WHEN** an admin reads the settings of a fresh install in `oidc` mode
- **THEN** `rpLogout` is `false`

#### Scenario: Not an admin

- **WHEN** an editor reads the settings, or sends `rpLogout` in a `PUT`
- **THEN** the keys are absent, and the `PUT` is `403`

#### Scenario: Wrong type

- **WHEN** an admin sends `rpLogout: "yes"`
- **THEN** the answer is `400` `invalid_request` and nothing changes
