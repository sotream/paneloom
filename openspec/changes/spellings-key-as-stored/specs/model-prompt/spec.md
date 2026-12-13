## MODIFIED Requirements

### Requirement: The prompt tells the model about merged values

The data block SHALL carry, for a text column on which the source has an active value rule (`value-rules`), the key `"merged"`, and the system text of `generate`, `repair`, `edit`, `edit-repair`, `chat` and `chat-repair` (all eight tables) SHALL carry two new lines and no existing wording SHALL be cut or reworded to make room; the size bounds move instead (`prompt-builder`, “Size bounds after value-rules-in-prompt”).

`"merged"` SHALL be an array of the names of the column's rules (at most 20, each at most 64 characters, in the order of creation) when the same prompt carries `values` for that column (it passes the category-values rules: not hidden, not personal-looking, at most 20 distinct values, the setting on); it SHALL be `true` for any other column with an active rule, with no name, and `"mergedMore": true` follows an array that leaves a name out (over 20, or over 64 characters). A name that a person typed is sent only in the first case. The spellings a rule merges are never sent. A hidden column, and a column whose rule is inactive, SHALL carry no `"merged"`. No name SHALL be sent for a column named `city` or any other column of the personal-data list (the owner's decision of 2026-11-16: city values never reach these prompts; they get `"merged": true`).

The two lines, written in the shared widget rules between the table rules and the signal rules (`sharedRules`, so the signal group stays last as before; see design.md, the A/B) (for the owner's review; the words are tested word for word, as the other lines):

- Data line: `- A text column may list "merged": a person decided that several spellings of its values are one value, and every query already counts them as one under the listed name (when "merged" is true, under a name that is not shown). Use that name in a filter value, a title, a label and a sentence; never filter or label by another spelling of it, never ask which spelling, and write no assumption about the spellings of that column at all, not even one saying they are merged: the reader is shown the merge on its own, so an assumption such as "all spellings of Fern are one value" is wrong. "mergedMore": true means more names exist. Example from another domain: a plant column listing "merged": ["Fern"] shows one "Fern" for fern, FERN and "Fern ".`
- Key line, right after the data line (a key of the widget, never of the dashboard; since `spellings-key-as-stored` it names the four ways as the eval check `no_spelling_assumption` reads them, #1051): `- "spellings": [{ "assumption": <index of an assumption>, "column": <column key> }], a key of the widget that carries the assumption, one entry for every assumption that is about how the spellings of a column are taken (counted apart, merged, cleaned or as stored); leave it out when there is none.`

The lines SHALL use an example from a domain no eval case uses, and no table or column name, number or wording of a dataset in which a problem was found (`eval-measurement`, “Rule for changing the generate prompt”). The change SHALL need a run record before it is merged (`tasks.md`, group 5).

#### Scenario: A merged column with values

- **GIVEN** a column `status` with the values `Open`, `open`, `Closed` and a rule named `Open`
- **WHEN** the prompt is built
- **THEN** the column in the data block has `"values"` and `"merged": ["Open"]`

#### Scenario: A column without values

- **GIVEN** a column `brand` with 40 distinct values and a rule
- **THEN** the column has `"merged": true` and no name, and no spelling of the rule is in any message

#### Scenario: A city

- **GIVEN** a column `city` with a rule named `Kyiv`
- **THEN** the column has `"merged": true`, the name `Kyiv` is in no message, and no city value is in any message

#### Scenario: A hidden column

- **GIVEN** a rule on a hidden column
- **THEN** the column is not in the prompt and nothing about the rule is

#### Scenario: No rule, no change

- **WHEN** a schema with no active rule is built
- **THEN** the data block is byte-identical to what it was before this change

#### Scenario: The lines are in every table

- **WHEN** the eight system messages are built
- **THEN** each holds the data line and the key line word for word, once

#### Scenario: A filter by the merged name

- **GIVEN** the rule `Open` over `Open`, `open`, `OPEN ` and the request “only open tickets”
- **WHEN** the model follows the line
- **THEN** its filter is `status` equal to `Open` and no assumption says the spellings are counted apart (`value_filter_uses_name`, `no_spelling_assumption`, `eval-harness`)

#### Scenario: A spelling assumption names its column

- **WHEN** the model writes an assumption about the spellings of `status` anyway
- **THEN** the widget carries `spellings` with that assumption's index and `"column": "status"` (`spelling_assumption_has_column`)
