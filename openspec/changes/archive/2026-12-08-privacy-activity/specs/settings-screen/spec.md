## MODIFIED Requirements

### Requirement: Where data goes

`#/settings` (the Data & privacy tab) SHALL load `GET /api/v1/settings` and show a section whose visible `h2` is "What goes to the model" (text style `heading`; it replaces the heading "Where your data goes", the separate Model row, the "Location:" line, the bullet list of categories, the sentence "Query results are never sent to the model." and the warning Notice of an allowed remote model). Under the heading is one intro line: for a remote model "<model name> by <provider>, a remote service at <target>. Everything marked Sent goes there." ("Claude Sonnet 5.5 by Anthropic, a remote service at api.anthropic.com. Everything marked Sent goes there."), for a local model "<model name> through <provider>, on this server at <target>. Everything marked Sent stays on this server." (not "by": the provider of a local model does not make it). `<model name>` and `<provider>` are written as before: a model id of the form `claude-<family>-<major>-<minor>` is "Claude <Family> <major>.<minor>", any other id as the server gives it, and a provider id with its usual name (`anthropic` is "Anthropic", `ollama` "Ollama"); `<target>` is `model.target`. Below the intro is one list of `SettingsRow`s (`settings-components`), in this order, each with its help inside the row:

| Label | Control | Help |
| --- | --- | --- |
| Request text | `control=status` "Always sent" | "What you type in Ask AI." |
| Table and column names | `control=status` "Always sent" | "With column types, so the model can write queries." |
| Sample values | `control=switch` (for an admin, on from `includeSamples`) | "Up to 5 example values per column help the model, and they leave this server if the model is remote." |
| Category values | `control=switch` (`categoryValues`) | "The distinct values of columns that hold at most 20 short values, such as a status. Never from hidden columns or columns that look personal." |
| Row counts and data checks | `control=switch` (`qualitySignals`) | "How many rows each table has, whether an id column repeats, and whether a number column has negative or zero values. Counts and yes or no only, never a value. Never from hidden columns or columns that look personal." |
| Query results | `control=status` "Never sent" | "The model never sees the rows a query returns." |
| Hidden columns | `control=value` "<N> columns" ("1 column"), for every role | "Their values are never sent. Hide a column in View data of its source. Columns whose names look like passwords, tokens or card numbers are always hidden too." |

`<N>` is `redactColumnsCount` of `GET /api/v1/settings` (`sources-api`): the number of entries of the hidden-columns list (`*.email` is one), not the columns they hide; the names hidden by the built-in pattern are not counted. When `location` is `remote` and `allowRemote` is false it SHALL show `role="alert"` "This server is set to use a remote model, which is not allowed. Set MODEL_ALLOW_REMOTE on the server to allow it." (an error Notice; unchanged). A remote model that is allowed shows no warning colour and no Notice: the intro line says it. A failed load shows `role="alert"` "The settings could not be loaded." and "Try again".

#### Scenario: Local

- **GIVEN** `SET`
- **THEN** the heading "What goes to the model", the intro "llama3.1:8b through Ollama, on this server at 127.0.0.1:11434. Everything marked Sent stays on this server.", the rows "Request text" and "Table and column names" with "Always sent", "Sample values" with its switch off, and "Query results" with "Never sent" are shown, with no alert

#### Scenario: Remote, not allowed

- **GIVEN** `model.location` `remote`, `allowRemote` false
- **THEN** the alert about `MODEL_ALLOW_REMOTE` is shown and the intro says "a remote service at <target>"

#### Scenario: Remote, allowed

- **GIVEN** `allowRemote` true, `provider` `anthropic`, `model` `claude-sonnet-5-5` and target `api.anthropic.com`
- **THEN** the intro reads "Claude Sonnet 5.5 by Anthropic, a remote service at api.anthropic.com. Everything marked Sent goes there.", and there is no alert and no Notice

#### Scenario: One list

- **WHEN** an admin opens the tab
- **THEN** the seven rows are in the order of the table, each help paragraph is in its row, and the page has no bullet list, no separate Model row and no visible "Where your data goes"
