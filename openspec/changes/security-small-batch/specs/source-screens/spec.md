## ADDED Requirements

### Requirement: The Connect form says when the role can change data

When `POST /api/v1/sources` answers `422` `source_role_writable`, the Connect PostgreSQL form SHALL show the error Notice (`role="alert"`) "This database user can change data. Use a read-only role." instead of the sentence of `source_unreachable`. As for every failure, the entered values stay and the URL field is cleared.

#### Scenario: A writable role

- **GIVEN** `API` answers `422` `{ "error": "source_role_writable" }`
- **WHEN** the form is submitted
- **THEN** the alert reads "This database user can change data. Use a read-only role." and the Connection URL field is empty
