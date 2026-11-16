## ADDED Requirements

Scenarios use `SET` for `{ includeSamples: false, redactColumns: [], model: { provider: "ollama", location: "local", target: "127.0.0.1:11434", categories: { schema: true, request: true, samples: false }, allowRemote: false, model: "llama3.1:8b" } }` as the answer of `GET /api/v1/settings`.

### Requirement: Where data goes

`#/settings` SHALL load `GET /api/v1/settings` and show the heading "Settings" and a section "Where your data goes" that states, from the answer: "Model: <provider> <model>"; "Location: This machine (<target>)" for `local` or "Location: A remote service (<target>)" for `remote`; and one line per category: "Your request text: sent", "Table and column names: sent", "Sample values: sent" or "Sample values: not sent". When `location` is `remote` and `allowRemote` is false it SHALL show `role="alert"` "This server is set to use a remote model, which is not allowed. Set MODEL_ALLOW_REMOTE on the server to allow it." When `location` is `remote` and `allowRemote` is true it SHALL show a notice "Your request and schema are sent to <target>." Result rows of your data are never sent: the section SHALL say "Query results are never sent to the model." A failed load shows `role="alert"` "The settings could not be loaded." and "Try again".

#### Scenario: Local

- **GIVEN** `SET`
- **THEN** "Model: ollama llama3.1:8b", "Location: This machine (127.0.0.1:11434)", "Your request text: sent", "Table and column names: sent", "Sample values: not sent" and "Query results are never sent to the model." are shown, with no alert

#### Scenario: Remote, not allowed

- **GIVEN** `model.location` `remote`, `allowRemote` false
- **THEN** the alert about `MODEL_ALLOW_REMOTE` is shown and the location line says "A remote service"

#### Scenario: Remote, allowed

- **GIVEN** `allowRemote` true
- **THEN** the notice "Your request and schema are sent to <target>." is shown and no alert

### Requirement: Sample values and hidden columns

The screen SHALL have a checkbox "Send sample values to the model" (checked from `includeSamples`), with the help "Up to 5 example values per column help the model, and they leave this machine if the model is remote." and a textarea "Columns to hide" (one entry per line, from `redactColumns`; help "A column name hides it everywhere. Use table.column for one table. Hidden columns never send sample values."), and a button "Save settings". Saving SHALL call `PUT /api/v1/settings` with `{ includeSamples, redactColumns }` (lines trimmed, empty lines dropped, at most 100, each 1 to 128 characters; otherwise the field shows "Use up to 100 lines of 1 to 128 characters." and no call is made) and show `role="status"` "Settings saved." and update the "Where your data goes" lines from the answer. A `400` shows `role="alert"` "Some settings are not valid." and others the generic message; the form keeps its values.

#### Scenario: Save

- **WHEN** the user ticks the box, types `email` and `leads.name` on two lines and presses "Save settings"
- **THEN** the call body is `{ includeSamples: true, redactColumns: ["email", "leads.name"] }`, "Settings saved." shows, and the line reads "Sample values: sent" after the answer says so

#### Scenario: Validation

- **WHEN** a line of 129 characters is typed
- **THEN** the message "Use up to 100 lines of 1 to 128 characters." shows and no `PUT` was made

#### Scenario: Failure keeps the form

- **GIVEN** the `PUT` answers `400`
- **THEN** the alert "Some settings are not valid." shows and the entered values stay
