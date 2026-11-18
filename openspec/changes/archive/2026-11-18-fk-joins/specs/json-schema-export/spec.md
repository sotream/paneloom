## ADDED Requirements

### Requirement: The generated schemas carry the join keys

The generated JSON Schema files of the dashboard description (`json-schema-export`) SHALL be regenerated so that a query has the optional `joins` (an array of at most 4 objects with `table`, `as`, `via`, no other property, `additionalProperties: false`) and so that a measure with a `field`, a dimension and every condition have the optional `table`. The files SHALL still agree with the zod schemas on every case of "Structural agreement with the zod schemas", with the new cases added: a valid join, a join with `on`, and five joins (a `table` on a `count` of rows is a semantic refusal, not a structural one, so it is not a case here). The committed files SHALL equal the generated ones (the existing "No drift" scenario, `pnpm --filter @paneloom/catalog build:schemas`).

#### Scenario: Agreement

- **WHEN** the new cases are validated by the zod schema and by the JSON Schema
- **THEN** the answers agree on every one

#### Scenario: A document without the keys

- **WHEN** `EXAMPLE_DASHBOARD` is validated by the regenerated JSON Schema
- **THEN** it is valid

#### Scenario: Drift

- **WHEN** the generator runs and the output is compared with the committed files
- **THEN** they are equal
