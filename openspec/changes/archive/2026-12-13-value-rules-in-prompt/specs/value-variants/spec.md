## MODIFIED Requirements

### Requirement: Variants never reach the model

The variants SHALL NOT be sent to a model, in any form. `SchemaInput` SHALL NOT accept `variants`, the prompt builder SHALL NOT read it, and `sourceSchemaOf` and `toSourceSchema` SHALL NOT carry it. No introspection that builds a prompt (generate, edit, chat) SHALL pass `variants`, and the cache SHALL NOT merge the variants part onto the schema of a prompt. No prompt of `generate`, `edit` or `chat` SHALL change by this capability, and no setting, egress category or Settings text is added. The variants (the groups read from the data) SHALL NOT be written to the logs, the audit log or the store. A value rule that a person accepted (`value-rules`) is the person's own decision and is stored with the source; it holds the spellings the person merged and the name, never the groups, counts or other values of the read. The spellings of a rule are sent to no model. Only its name, and only as `model-prompt` "The prompt tells the model about merged values" says, reaches the prompt of `generate`, `edit` and `chat`: for a column that already carries `values` in that prompt, or as the bare fact `"merged": true` for any other column.

#### Scenario: The prompt is byte-identical

- **GIVEN** two sources with the same schema and data checks, one whose text columns hold variants (`Kyiv`, `kyiv`) and one whose do not
- **WHEN** the generate, edit and chat prompts are built for each, after `variants=1` was read for the first
- **THEN** the prompt text of the two is byte-identical for each of the three, and no message contains `kyiv` or `KYIV`

#### Scenario: The schema of a prompt has no variants

- **WHEN** a schema that carries `variants` is given to the prompt builder
- **THEN** the data block has no `variants` and the same text as without them

#### Scenario: The egress description is unchanged

- **WHEN** `GET /api/v1/settings` is read before and after this change
- **THEN** `model.categories` has the same keys

#### Scenario: A stored rule is not a stored variant

- **GIVEN** a person merged four spellings of `city` in one group of fifty
- **WHEN** the store is dumped
- **THEN** it holds the rule of that one group, and no other group, count or value of the variants read

#### Scenario: A rule's spellings stay out of the prompt

- **GIVEN** a column `brand` with 40 distinct values (so no `values` in the prompt) and a rule that merges `Acme`, `ACME` and `Acme ` as `Acme`
- **WHEN** the prompts of `generate`, `edit` and `chat` are built
- **THEN** the column carries `"merged": true` and no message contains `Acme`, `ACME` or the name
