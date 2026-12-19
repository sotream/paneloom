## ADDED Requirements

### Requirement: Words without a target

When `model.target` is absent (a viewer or editor), the intro line of "What goes to the model" SHALL be "<model name> by <provider>, a remote service. Everything marked Sent goes there." for a remote model and "<model name> through <provider>, on this server. Everything marked Sent stays on this server." for a local one, without "at <target>". The consent dialog is for an admin, who has the target.

#### Scenario: Viewer, remote model

- **GIVEN** `location` `remote`, `provider` `anthropic`, `model` `claude-sonnet-5-5` and no `target`
- **WHEN** the Data & privacy tab opens
- **THEN** the intro reads "Claude Sonnet 5.5 by Anthropic, a remote service. Everything marked Sent goes there."
