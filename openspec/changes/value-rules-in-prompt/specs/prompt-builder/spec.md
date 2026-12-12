## ADDED Requirements

### Requirement: The data block carries merged names

`SchemaColumnInput` SHALL accept `merged?: string[] | true` and `mergedMore?: true` (a malformed value, a non-string in the array, more than 20 names or a name over 64 characters is `invalid_input`, as for `values`), and the data block SHALL write them right after `values` (the data checks come before `values` in the block, so a schema with no rule stays byte for byte as before), only for a column that is not redacted. `buildPrompt` reads them from its `input.schema`; `sourceSchemaOf` and `toSourceSchema` (the catalog's `SourceSchema` for validation) do not carry them, as nothing there reads them. The backend puts them on the schema for the prompt (`withPromptRules` of `@paneloom/data`, which also drops the rules' spellings) and SHALL set the array only for a column that carries `values` in that prompt, `true` for any other column with an active rule, and nothing for a hidden or inactive one. A schema without them builds the same text as before.

#### Scenario: Written after values

- **WHEN** a column has `values` and `merged: ["Open"]`
- **THEN** the data block of the column lists `"values"` and then `"merged": ["Open"]`

#### Scenario: A redacted column

- **WHEN** a redacted column has `merged`
- **THEN** the column is not in the block and its `merged` is in no message

#### Scenario: Bad input

- **WHEN** `merged` is `[1]` or holds 21 names or a name of 65 characters
- **THEN** the prompt builder throws `invalid_input`

### Requirement: Prompt versions of value-rules-in-prompt

The two new lines are in every system message, so every kind of all eight tables SHALL move to the next free numbers after `dashboard-name-once` and `widget-rows`, in the family order of “Prompt versions of the shortened text”: `generate` 131 to 138 and chat 133 to 140 for the first placement and, after the A/B that measured a Haiku regression on polarity (the lines moved after every other widget rule), `generate` 139 to 146 and chat 141 to 148 and, after the second A/B (the merged lines between the table rules and the signal rules, and the words "a key of the widget that carries the assumption" in the key line), `generate` 147 to 154 and chat 149 to 156 and, after the third measurement (the data line says no assumption mentions the merge, with an example; the key line says one entry for every such assumption), `generate` 155 to 162 and chat 157 to 164 and, after the fourth measurement (the data line's words no longer say "counted as one"), `generate` 163 to 170 and chat 165 to 172. `PromptId` SHALL gain the new ids and keep every earlier id. `select@3` is unchanged, and so is `synonyms@1` if `value-synonyms-ai` is built (that change adds an id of its own and no table here). `docs/model.md` SHALL say what changed and why.

#### Scenario: The eight tables

- **WHEN** the version tables are read
- **THEN** `promptVersions` is `generate` 163 and chat 165, `joinPromptVersions` 164 and 166, `signalPromptVersions` 165 and 167, `signalJoinPromptVersions` 166 and 168, `clarifyPromptVersions` 167 and 169, `clarifyJoinPromptVersions` 168 and 170, `clarifySignalPromptVersions` 169 and 171, `clarifySignalJoinPromptVersions` 170 and 172, and `repair`, `edit` and `edit-repair` take the `generate` number, `chat-repair` the chat number

#### Scenario: Another prompt change came first

- **WHEN** another change took some of these numbers before this one is built
- **THEN** the tables take the next free numbers in the same order, and the pull request and `docs/model.md` say so

#### Scenario: Old ids stay

- **WHEN** `PromptId` is read
- **THEN** it holds every earlier id and the new ones, and `generate` 123 to 130 and chat 125 to 132 are no longer built

#### Scenario: Recorded hashes

- **WHEN** the 56 system messages of the hash table are built
- **THEN** all 56 rows are recorded again from the new texts, and `select@3` is unchanged

### Requirement: Size bounds after value-rules-in-prompt

Every system message SHALL be longer than after `widget-rows` and `dashboard-name-once` by exactly the two lines of `model-prompt`, “The prompt tells the model about merged values”, and nothing else in it SHALL change. No text SHALL be cut for room: the bounds of every kind (the 85 % of the length before `prompt-diet`) SHALL move to the lowest whole percent that holds the new lengths, and the room bounds of the `shop` chat cases and the `simple` tier (“Room for the schema after widget-rows”) SHALL move by the added characters. `promptLimits` stays 24 500. The numbers are measured when the text is final and written into the test.

#### Scenario: The growth

- **WHEN** each of the 56 system messages is compared with the same message before this change
- **THEN** it is longer by exactly the length of the two lines plus their separators, and the test records every length

#### Scenario: Within the moved bounds

- **WHEN** the six kinds are built for the four families with 0 and with 2 earlier clarifications
- **THEN** each is within its moved bound, and every `simple`-tier case still fits its budget with the moved room to spare
