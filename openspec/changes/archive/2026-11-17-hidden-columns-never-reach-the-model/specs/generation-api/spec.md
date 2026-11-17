## ADDED Requirements

### Requirement: A hidden column never reaches the model and cannot come back in its answer

The generate, edit and chat routes SHALL introspect with the Settings list of hidden columns and the default redaction pattern, and SHALL give the model and the validator a schema without any hidden (`redacted`) column. The prompt SHALL hold no name of a hidden column (see `prompt-builder`), and a model answer whose query reads one (a measure, a dimension or a filter field, in a DataTable or any other widget) SHALL fail the schema check as `unknown_column`, in the first answer and in the repair, so that it is never kept, saved or shown. This holds whatever the answer says, including a `limit` of 10000. A `partial` generation keeps only the widgets that validate. The text of the prompt (and so the prompt versions) is unchanged: only the data block shrinks.

#### Scenario: The scripted answer of the audit

- **GIVEN** `email` hidden by Settings and `ssn` hidden by the default pattern
- **WHEN** a scripted model answers a generate, an edit and a chat turn with a DataTable over `email` and `ssn` and `limit` 10000
- **THEN** none of the three results holds that widget, no version is saved by the edit and the chat, and no request to the model contains the column names

#### Scenario: The flag is the only difference

- **WHEN** the same schema has no `redacted` flag and the same scripted answer comes
- **THEN** the generation is `ok` (the schema the validator gets decides, so the flag must always be set: see `schema-introspection`)
