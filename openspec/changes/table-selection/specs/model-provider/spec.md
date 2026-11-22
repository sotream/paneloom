## MODIFIED Requirements

### Requirement: Egress

`describeEgress(provider, options?)` SHALL return `{ provider: string, location: "local" | "remote", target: string, categories: { schema: true, request: true, samples: boolean, categoryValues: boolean, qualitySignals: boolean } }`, where `provider` is `provider.id`, `location` and `target` come from `provider.egress`, `categories.samples` is `options.includeSamples === true`, `categories.categoryValues` is `options.categoryValues === true` and `categories.qualitySignals` is `options.qualitySignals === true` (row counts and data checks, `quality-signals`). `schema` and `request` are always sent. The function SHALL NOT call the provider. The table selection call (`table-selection`, prompt `select@2`) is part of the `schema` and `request` categories and adds none: it SHALL carry only the request text, the source key, table names, the names of visible (not hidden) columns, the names of the tables a relation points to, and counts of tables and of unlisted visible columns. It SHALL never carry a type, a sample, a category value, a distinct count, a row count, a data check, a constraint name or a key column, whatever `includeSamples`, `categoryValues` and `qualitySignals` are. `describeEgress` SHALL return the same value whether or not a call uses selection.

#### Scenario: Defaults

- **WHEN** `describeEgress(scripted)` is called
- **THEN** the result is `{ provider: "scripted", location: "local", target: "scripted", categories: { schema: true, request: true, samples: false, categoryValues: false, qualitySignals: false } }`

#### Scenario: With samples

- **WHEN** `describeEgress(scripted, { includeSamples: true })` is called
- **THEN** `categories.samples` is `true`

#### Scenario: With category values and data checks

- **WHEN** `describeEgress(scripted, { categoryValues: true, qualitySignals: true })` is called
- **THEN** `categories.categoryValues` and `categories.qualitySignals` are `true` and `categories.samples` is `false`

#### Scenario: Remote

- **GIVEN** a provider whose `egress` is `{ location: "remote", target: "api.example.com:443" }`
- **WHEN** `describeEgress` is called
- **THEN** `location` is `"remote"` and `target` is `"api.example.com:443"`


#### Scenario: The selection call sends names only

- **GIVEN** a schema that does not fit the prompt budget, whose columns carry samples, category values and data checks, with a hidden column `ssn`, and a scripted provider that records its requests
- **WHEN** `generateDashboard` runs with `includeSamples` `true`
- **THEN** the selection request (the one with `maxOutputTokens` `256`) contains no sample, no category value, no row count, no data-check key and not `ssn`, and `describeEgress(provider, { includeSamples: true, categoryValues: true, qualitySignals: true })` equals its value for a schema that fits
