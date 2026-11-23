## ADDED Requirements

### Requirement: Prompt versions of the identifier rule

This requirement extends "Prompt versions of the top rule" (`catalog-top-when-asked`). The identifier line of `model-prompt` is in every system message of the six kinds, so the eight version tables SHALL move to the next free numbers (`generate` 63 to 70, chat 61 to 68) in the same family order, and `PromptId` SHALL gain the 48 ids and keep every earlier one, never built again.

#### Scenario: The eight tables

- **WHEN** the version tables are read
- **THEN** they are:
  - `promptVersions` (plain, no question): `{ generate: 63, repair: 63, edit: 63, "edit-repair": 63, chat: 61, "chat-repair": 61 }`
  - `joinPromptVersions` (relations, no question): `{ generate: 64, repair: 64, edit: 64, "edit-repair": 64, chat: 62, "chat-repair": 62 }`
  - `signalPromptVersions` (data checks, no question): `{ generate: 65, repair: 65, edit: 65, "edit-repair": 65, chat: 63, "chat-repair": 63 }`
  - `signalJoinPromptVersions` (both, no question): `{ generate: 66, repair: 66, edit: 66, "edit-repair": 66, chat: 64, "chat-repair": 64 }`
  - `clarifyPromptVersions` (plain, question allowed): `{ generate: 67, repair: 67, edit: 67, "edit-repair": 67, chat: 65, "chat-repair": 65 }`
  - `clarifyJoinPromptVersions` (relations, question allowed): `{ generate: 68, repair: 68, edit: 68, "edit-repair": 68, chat: 66, "chat-repair": 66 }`
  - `clarifySignalPromptVersions` (data checks, question allowed): `{ generate: 69, repair: 69, edit: 69, "edit-repair": 69, chat: 67, "chat-repair": 67 }`
  - `clarifySignalJoinPromptVersions` (both, question allowed): `{ generate: 70, repair: 70, edit: 70, "edit-repair": 70, chat: 68, "chat-repair": 68 }`

#### Scenario: Old ids stay, and other requirements read the new ones

- **WHEN** `PromptId` is read, and another requirement or scenario names an id of the tables of "Prompt versions of the top rule" for a prompt built now
- **THEN** `PromptId` holds every earlier id (`@1` to `@62`, chat `@1` to `@60`) and the 48 new ones, no new id reuses a number that named another text, and the named id reads as the one eight higher of the same kind, family and question setting (`generate@59` is now `generate@67`, `chat@53` is now `chat@61`); the family is still chosen after the fit, and an id still names one kind

#### Scenario: Ids with a question allowed

- **WHEN** the six kinds are built with `priorClarifications` 0 for a schema with no relation and no data checks, one with a relation, one with data checks, and one with both
- **THEN** the ids are `generate@67`, `repair@67`, `edit@67`, `edit-repair@67`, `chat@65`, `chat-repair@65`; then `@68` (`chat@66`); then `@69` (`chat@67`); then `@70` (`chat@68`), and `clarificationAllowed` is `true`

#### Scenario: Ids with no question allowed

- **WHEN** the same four schemas are built with `priorClarifications` 2
- **THEN** the ids are `@63`/`@61`, `@64`/`@62`, `@65`/`@63` and `@66`/`@64`, and `clarificationAllowed` is `false`

#### Scenario: Recorded hashes of the new texts

- **WHEN** the 56 system messages of the hash table are built, and the inputs of `join-prompt.test.ts` and `selection-fit-same.test.ts`
- **THEN** each hash equals the one recorded from the new texts and ids, without a line swap, an undo or an id mapping, and the 56-row table holds exactly those 56 rows

#### Scenario: The selection prompt is unchanged

- **WHEN** `buildSelectionPrompt` is built with 0 and 2 earlier clarifications
- **THEN** its id is `select@2`, its recorded hashes pass unchanged, and `selectionLimits` and `promptLimits` (`budgetChars` and `chatBudgetChars` 24 500) are unchanged

### Requirement: Size bounds after the identifier rule

Each system message SHALL differ from the one of "Prompt versions of the top rule" only in the identifier line (143 characters with its line feed) and, in the relation families, the empty-group sentence (45 characters). The bounds SHALL be at most 78 % of the length before `prompt-diet` for `generate`, `repair`, `edit` and `edit-repair`, and at most 81 % for the chat kinds, replacing 77 % and 80 %; the room for the schema becomes at most 20 300 and at least 4 200 to spare.

#### Scenario: Only the identifier line and the empty-group sentence changed

- **WHEN** each of the 56 system messages of the hash table is built
- **THEN** its length is the length of the same input before this change plus 143, and plus 45 more in the relation families (the lengths before are written into the test as numbers; no test builds or keeps the old text)

#### Scenario: Within the new size bounds

- **WHEN** the six kinds (and the scoped chat turn) are built for each of the four families with 0 and with 2 earlier clarifications and the default capabilities
- **THEN** each system message of `generate`, `repair`, `edit` and `edit-repair` is at most 78 % and each of `chat` (unscoped and scoped) and `chat-repair` at most 81 % of the length before `prompt-diet`, and with a question allowed `generate` is 9 138 (plain), 10 847 (relations), 10 462 (data checks) and 12 171 (both) characters, and `chat` unscoped 12 166, 13 905, 13 490 and 15 229

#### Scenario: Room for the schema

- **WHEN** the `shop` chat cases `chat-join-replace-selected`, `chat-join-add-widget` and `chat-join-add-by-market` are built offline at the budget of 24 500
- **THEN** each first prompt is at most 20 300 characters, and every case of the `simple` tier fits its budget with at least 4 200 characters to spare
