## ADDED Requirements

### Requirement: Prompt versions of the filter-only rule

This requirement extends "Prompt versions of the question and widget rules". The filter-only line of `model-prompt` "The prompt says when not to build a Filter" is in the system message of every kind where a question is allowed (`generate`, `repair`, `edit`, `edit-repair`, `chat`, `chat-repair`), so the four tables used when a question is allowed SHALL take new values; the four tables used when no question is allowed SHALL keep theirs:

| Table | Family | Question allowed | Versions |
| --- | --- | --- | --- |
| `promptVersions` | plain | no | `{ generate: 15, repair: 15, edit: 15, "edit-repair": 15, chat: 13, "chat-repair": 13 }` (unchanged) |
| `joinPromptVersions` | relations | no | `{ generate: 16, repair: 16, edit: 16, "edit-repair": 16, chat: 14, "chat-repair": 14 }` (unchanged) |
| `signalPromptVersions` | data checks | no | `{ generate: 17, repair: 17, edit: 17, "edit-repair": 17, chat: 15, "chat-repair": 15 }` (unchanged) |
| `signalJoinPromptVersions` | both | no | `{ generate: 18, repair: 18, edit: 18, "edit-repair": 18, chat: 16, "chat-repair": 16 }` (unchanged) |
| `clarifyPromptVersions` | plain | yes | `{ generate: 23, repair: 23, edit: 23, "edit-repair": 23, chat: 21, "chat-repair": 21 }` |
| `clarifyJoinPromptVersions` | relations | yes | `{ generate: 24, repair: 24, edit: 24, "edit-repair": 24, chat: 22, "chat-repair": 22 }` |
| `clarifySignalPromptVersions` | data checks | yes | `{ generate: 25, repair: 25, edit: 25, "edit-repair": 25, chat: 23, "chat-repair": 23 }` |
| `clarifySignalJoinPromptVersions` | both | yes | `{ generate: 26, repair: 26, edit: 26, "edit-repair": 26, chat: 24, "chat-repair": 24 }` |

`PromptId` SHALL gain those twenty-four ids. The ids 19 to 22 (chat 17 to 20) stay in `PromptId` for the traces and reports that recorded them and are never built again. Where another requirement or scenario names an id of 19 to 22 (chat 17 to 20) for a prompt built now, the id is the one four higher, of the same kind and family. The line SHALL stay in the place of the line it replaces (after the forecast line, before the library example in `generate` and `edit`; after the forecast line in `chat`), so that the system message with the line swapped back is byte for byte the one of 19 to 22 (chat 17 to 20). `buildSelectionPrompt` and `selectionPromptVersions` (`select@2`) SHALL be unchanged.

#### Scenario: Ids with a question allowed

- **WHEN** the six kinds are built with `priorClarifications` 0 for a schema with no relation and no data checks, one with a relation, one with data checks, and one with both
- **THEN** the ids are `generate@23`, `repair@23`, `edit@23`, `edit-repair@23`, `chat@21`, `chat-repair@21`; then `@24` (`chat@22`); then `@25` (`chat@23`); then `@26` (`chat@24`), and `clarificationAllowed` is `true`

#### Scenario: Ids with no question allowed

- **WHEN** the same four schemas are built with `priorClarifications` 2
- **THEN** the ids are `@15`/`@13`, `@16`/`@14`, `@17`/`@15` and `@18`/`@16`, and the system messages are byte for byte those before this change

#### Scenario: The old text, with the line swapped back

- **WHEN** the new filter-only line of each system message with a question allowed is replaced by the line before this change, and the id is mapped back by four
- **THEN** the message and the id equal those that the same input gave before this change (the recorded hashes of `join-prompt.test.ts`, `selection-fit-same.test.ts` and the structure tests of the data-check prompts keep passing)

## MODIFIED Requirements

### Requirement: Limits and input checks

`promptLimits` SHALL be `{ requestChars: 2000, instructionChars: 1000, budgetChars: 24500, tablesMax: 50, columnsPerTableMax: 60, samplesPerColumn: 5, sampleChars: 60, previousOutputChars: 6000, issuesMax: 50 }`. The total of all message contents SHALL NOT exceed `budgetChars`: tables are added to the schema block in the given order while they fit, at most `tablesMax`, with at most `columnsPerTableMax` columns each; the rest are left out and counted in `omittedTables` and `stats.tablesOmitted`; `stats.truncated` is `true` if any table, column or sample was left out. `buildPrompt` SHALL throw a `ModelError` of code `invalid_input` when: `request` or `instruction` is not a string, is empty after trimming, is longer than its limit (measured on the trimmed text), or contains a control character other than line feed, carriage return and tab, a bidirectional control or a zero-width character (U+200B to U+200D, U+202A to U+202E, U+2066 to U+2069, U+FEFF); `schema` is not an object with a non-empty `tables` array of tables with a string `name` and a `columns` array; `source` is not a string of 1 to 128 characters; `priorClarifications` is not a non-negative integer; `includeSamples` is not a boolean; the `widget` of an edit is not an object with a string `id`; `kind` is unknown. The schema block is cut first, then issues are dropped from the end of the list; the system message, the request or instruction, the widget, the others and the previous output are never cut (except `previousOutput` to its own limit). It SHALL throw `prompt_too_large` when those parts alone exceed the budget. `promptLimits.chatBudgetChars`, the budget of `chat` and `chat-repair`, SHALL be 24500 as well. Both were 24000 before `filter-rule-and-case-fixes`; they grew by 500 because the filter-only line of "Prompt versions of the filter-only rule" is 202 characters longer and the `shop` chat cases had about 160 characters left under the chat budget (24500 characters are about 8 170 tokens, so with 3 072 output tokens the Ollama context of 16384 still holds them).

#### Scenario: Limits

- **WHEN** `promptLimits` is read
- **THEN** it equals `{ requestChars: 2000, instructionChars: 1000, budgetChars: 24500, tablesMax: 50, columnsPerTableMax: 60, samplesPerColumn: 5, sampleChars: 60, previousOutputChars: 6000, issuesMax: 50 }`

#### Scenario: Long requests

- **WHEN** the request has 2000 characters, and 2001 characters
- **THEN** the first is accepted; the second throws `invalid_input`; the same for `instruction` at 1000 and 1001

#### Scenario: Bad inputs

- **WHEN** `buildPrompt` is called (in this list `<U+XXXX>` stands for the single character with that code point, and `\u0000` for the NUL character) with a request `"  "`, `"a\u0000b"`, `"a<U+202E>b"`, `"a<U+200B>b"`, `5`; with `schema` `{ tables: [] }`, `{}`, `null`; with `source` `""` or a 129-character string; with `priorClarifications` `-1` or `1.5`; with `includeSamples` `"yes"`; with `kind` `"other"`; with an edit `widget` `{}`
- **THEN** each call throws a `ModelError` of code `invalid_input`

#### Scenario: Allowed whitespace

- **WHEN** the request is `"Leads\nper\tstage"`
- **THEN** the prompt is built and the request parses back unchanged from its block

#### Scenario: Big schemas are cut

- **GIVEN** 80 tables of 70 columns each
- **WHEN** the `generate` prompt is built
- **THEN** `stats.chars` is at most 24500, `tablesIncluded` plus `tablesOmitted` is `80`, `tablesIncluded` is at most `50`, `truncated` is `true`, the schema JSON has `omittedTables` equal to `tablesOmitted` and every included table has at most 60 columns

#### Scenario: Impossible budget

- **GIVEN** an `edit` input whose `others` array has 400 entries (about 100 characters each as JSON)
- **WHEN** the prompt is built
- **THEN** it throws a `ModelError` of code `prompt_too_large`, because the parts that are never cut (system message, instruction, widget, others) exceed 24500 characters

#### Scenario: Repair prompts shrink the schema and the issues first

- **GIVEN** a `repair` input with a request of 2000 characters, a `previousOutput` of 6000 characters, 50 issues of about 300 characters each, and a schema of 50 tables
- **WHEN** the prompt is built
- **THEN** `stats.chars` is at most 24500, and whatever was left out is counted in `stats.tablesOmitted` or the `<issues>` array is shorter than 50 (issues are dropped from the end), and `stats.truncated` is `true`
