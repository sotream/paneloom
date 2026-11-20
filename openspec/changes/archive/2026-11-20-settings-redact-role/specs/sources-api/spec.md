## ADDED Requirements

### Requirement: Settings show the hidden columns to an admin only

This requirement extends "Settings". `GET /api/v1/settings` and the answer of `PUT /api/v1/settings` SHALL hold `redactColumns` only when the caller's role is `admin`. For an `editor` or a `viewer`, whether a person, a group-mapped user or an API token with that role, the key SHALL be absent (not an empty list); the rest of the body (`includeSamples`, `categoryValues`, `model`, and `jobs` by its own rule) SHALL be as for an admin. `PUT /api/v1/settings` stays `admin` only with the same body. The columns in `redactColumns` SHALL stay hidden for every role exactly as before: this changes what `/settings` reveals, not what is hidden.

#### Scenario: An admin reads the list

- **GIVEN** `redactColumns` is `["name"]`
- **WHEN** an admin calls `GET /api/v1/settings`
- **THEN** the body has `redactColumns` `["name"]`

#### Scenario: An editor and a viewer token

- **GIVEN** `redactColumns` is `["name"]`
- **WHEN** an API token with the role `editor`, and one with the role `viewer`, call `GET /api/v1/settings`
- **THEN** each answer is `200` without the key `redactColumns` and without the text `name`, and the other keys are those of the admin's answer (the editor's with `jobs`, the viewer's without)

#### Scenario: The PUT answer

- **WHEN** an admin sends `PUT /api/v1/settings` with `{ includeSamples: false, redactColumns: ["name", "leads.stage"] }`, and an editor and a viewer send a valid `PUT`
- **THEN** the admin's `200` answer has `redactColumns` `["name", "leads.stage"]`; the editor's and the viewer's answers are `403` `forbidden` and the settings are unchanged

#### Scenario: Still hidden

- **GIVEN** `name` is in `redactColumns`
- **WHEN** a viewer reads the schema of a source with `leads.name`
- **THEN** `leads.name` is not shown as a plain column, as before
