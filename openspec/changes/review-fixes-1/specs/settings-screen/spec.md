## MODIFIED Requirements

### Requirement: Where data goes

`#/settings` SHALL load `GET /api/v1/settings` and show the heading "Settings" and a section "Where your data goes" that states, from the answer: "Location: This machine (<target>)" for `local` or "Location: A remote service (<target>)" for `remote`; and one line per category: "Your request text: sent", "Table and column names: sent", "Sample values: sent" or "Sample values: not sent". When `location` is `remote` and `allowRemote` is false it SHALL show `role="alert"` "This server is set to use a remote model, which is not allowed. Set MODEL_ALLOW_REMOTE on the server to allow it." When `location` is `remote` and `allowRemote` is true it SHALL show a notice "Your request and schema are sent to <target>." Result rows of your data are never sent: the section SHALL say "Query results are never sent to the model." A failed load shows `role="alert"` "The settings could not be loaded." and "Try again".

#### Scenario: Local

- **GIVEN** `SET`
- **THEN** "Location: This machine (127.0.0.1:11434)", "Your request text: sent", "Table and column names: sent", "Sample values: not sent" and "Query results are never sent to the model." are shown, with no alert

#### Scenario: Remote, not allowed

- **GIVEN** `model.location` `remote`, `allowRemote` false
- **THEN** the alert about `MODEL_ALLOW_REMOTE` is shown and the location line says "A remote service"

#### Scenario: Remote, allowed

- **GIVEN** `allowRemote` true
- **THEN** the notice "Your request and schema are sent to <target>." is shown and no alert

## ADDED Requirements

### Requirement: The General tab

Settings -> General SHALL show the theme as a `SegmentedControl` labelled "Theme" with the options System, Light and Dark (a choice kept in this browser only, with the help line "System follows your device. The choice is kept in this browser only."), and a section "Model" that names the model that builds dashboards from what `GET /api/v1/settings` reports, as `<model name> · <provider>`: a model id of the form `claude-<family>-<major>-<minor>` is shown as "Claude <Family> <major>.<minor>" and a provider id with its usual name (`anthropic` is "Anthropic"), so `anthropic` and `claude-sonnet-5-5` read "Claude Sonnet 5.5 · Anthropic"; any other id is shown as the server gives it (`llama3.1:8b · Ollama`). The section SHALL link to the Data & privacy tab. Nothing in the name is fixed in the app: it follows the server.

#### Scenario: Theme

- **WHEN** the person selects Dark in the control
- **THEN** the theme is dark and "dark" is stored; selecting System clears the stored choice

#### Scenario: The model

- **GIVEN** the settings answer has `provider` `anthropic` and `model` `claude-sonnet-5-5`
- **THEN** the Model section reads "Claude Sonnet 5.5 · Anthropic" and holds a link to "Data & privacy"
