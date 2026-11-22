## MODIFIED Requirements

### Requirement: Egress

`describeEgress(provider, options?)` SHALL return `{ provider: string, location: "local" | "remote", target: string, categories: { schema: true, request: true, samples: boolean, categoryValues: boolean, qualitySignals: boolean } }`, where `provider` is `provider.id`, `location` and `target` come from `provider.egress`, `categories.samples` is `options.includeSamples === true`, `categories.categoryValues` is `options.categoryValues === true` and `categories.qualitySignals` is `options.qualitySignals === true` (row counts and data checks, `quality-signals`). `schema` and `request` are always sent. The function SHALL NOT call the provider.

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
