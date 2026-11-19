## ADDED Requirements

### Requirement: Data & privacy for a non-admin

Settings -> Data & privacy SHALL show an `editor` or a `viewer` only the section "Where your data goes" of "Where data goes", with its lines and notices from `GET /api/v1/settings`. It SHALL NOT show the hidden columns, the privacy switches, the "Columns to hide" textarea or any other section. The admin's screen ("Sample values and hidden columns") is unchanged.

#### Scenario: A viewer

- **GIVEN** a `viewer` session and a settings answer without `redactColumns`
- **WHEN** `go("#/settings/data-privacy")`
- **THEN** the only section heading is "Where your data goes", "Sample values: not sent" and "Category values: sent" show, and there is no text "Hidden columns", no switch, no textarea and no "Save hidden columns"

#### Scenario: An editor

- **GIVEN** an `editor` session
- **THEN** the screen is as for a viewer

#### Scenario: An admin

- **GIVEN** an `admin` session and `redactColumns` `["email", "leads.name"]`
- **THEN** the two switches show and "Columns to hide" holds `email` and `leads.name` on two lines
