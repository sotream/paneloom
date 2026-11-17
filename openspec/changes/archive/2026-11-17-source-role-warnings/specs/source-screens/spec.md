## MODIFIED Requirements

### Requirement: The Connect form says when the role can change data, the list when it can create tables

When `POST /api/v1/sources` answers `422` `source_role_writable`, the Connect PostgreSQL form SHALL show the error Notice (`role="alert"`) "This database user can change data. Use a read-only role." instead of the sentence of `source_unreachable`. As for every failure, the entered values stay and the password field is cleared. When a source in the list has `warnings` with the code `role_can_create` (in the `201` that connected it, and in every later answer of the list, so also after the page is reloaded), the source's row SHALL show a warning `Notice` "This role can create tables in <schema>. Use a role that can only read." for as long as the list holds that source.

#### Scenario: A writable role

- **GIVEN** `API` answers `422` `{ "error": "source_role_writable" }`
- **WHEN** the form is submitted
- **THEN** the alert reads "This database user can change data. Use a read-only role." and the password field is empty

#### Scenario: A role that can create tables

- **GIVEN** `API` answers `201` with `warnings: [{ code: "role_can_create", schema: "crm" }]`
- **WHEN** the form is submitted
- **THEN** the row of the source shows "This role can create tables in crm. Use a role that can only read." in a warning Notice

#### Scenario: After a reload

- **GIVEN** `GET /api/v1/sources` answers a source with `warnings: [{ code: "role_can_create", schema: "crm" }]` and one without `warnings`, and no source was connected in this session
- **WHEN** the Sources screen is shown
- **THEN** the first row shows the warning Notice and the second does not
