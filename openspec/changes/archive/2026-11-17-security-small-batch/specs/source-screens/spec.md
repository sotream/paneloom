## ADDED Requirements

### Requirement: The Connect form says when the role can change data, the list when it can create tables

When `POST /api/v1/sources` answers `422` `source_role_writable`, the Connect PostgreSQL form SHALL show the error Notice (`role="alert"`) "This database user can change data. Use a read-only role." instead of the sentence of `source_unreachable`. As for every failure, the entered values stay and the URL field is cleared. When the `201` answer has `warnings` with the code `role_can_create`, the new source's row in the list SHALL show a warning `Notice` "This role can create tables in <schema>. Use a role that can only read." for as long as the screen holds that source (the warning is not part of the list answer, so it is not shown after the list is loaded again).

#### Scenario: A writable role

- **GIVEN** `API` answers `422` `{ "error": "source_role_writable" }`
- **WHEN** the form is submitted
- **THEN** the alert reads "This database user can change data. Use a read-only role." and the Connection URL field is empty

#### Scenario: A role that can create tables

- **GIVEN** `API` answers `201` with `warnings: [{ code: "role_can_create", schema: "crm" }]`
- **WHEN** the form is submitted
- **THEN** the row of the source shows "This role can create tables in crm. Use a role that can only read." in a warning Notice
