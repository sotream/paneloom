## ADDED Requirements

### Requirement: Prompt versions of readable-names-model

The new line of `model-prompt` "The prompt names columns in plain words" is in every system message, so all eight version tables SHALL move to the next free numbers after `count-unique-wording`, in the family order of "Prompt versions of the shortened text". `PromptId` SHALL gain the 48 new ids and keep every earlier id, never built again. Where another requirement or scenario names a moved id for a prompt built now, it reads as the new one.

#### Scenario: The eight tables

- **WHEN** the version tables are read
- **THEN** `promptVersions` is `generate` 91 / chat 89, `joinPromptVersions` 92 / 90, `signalPromptVersions` 93 / 91, `signalJoinPromptVersions` 94 / 92, `clarifyPromptVersions` 95 / 93, `clarifyJoinPromptVersions` 96 / 94, `clarifySignalPromptVersions` 97 / 95 and `clarifySignalJoinPromptVersions` 98 / 96 (`repair`, `edit` and `edit-repair` take the `generate` number, `chat-repair` the chat number)

#### Scenario: Another prompt change came first

- **WHEN** a change other than `count-unique-wording` took some of these numbers before this one is built
- **THEN** the tables take the next free numbers in the same order, and the pull request and `docs/model.md` say so

#### Scenario: Old ids stay

- **WHEN** `PromptId` is read
- **THEN** it holds every earlier id (`generate@1` to `@90`, chat `@1` to `@88`, `select@1` to `@3`) and the 48 new ones; no new id reuses a number that named another text

#### Scenario: Recorded hashes

- **WHEN** the 56 system messages of the hash table are built
- **THEN** all 56 rows are recorded again from the new texts, as are the other hash tables of system messages (`join-prompt.test.ts`, `selection-fit-same.test.ts`), and `select@3` is unchanged

### Requirement: Size bounds after readable-names-model

Each system message of `generate`, `repair`, `edit` and `edit-repair` SHALL be 138 characters longer than after `count-unique-wording`, and each of `chat` (unscoped and scoped) and `chat-repair` 126 longer with no question allowed and 6 shorter with one (the chat room cut). The bounds SHALL move from 78 % to 80 % for the first four kinds and from 81 % to 82 % for the chat kinds, of the length before `prompt-diet`. `promptLimits` SHALL be unchanged.

#### Scenario: Within the bounds

- **WHEN** the six kinds (and the scoped chat turn) are built for the four families with 0 and with 2 earlier clarifications
- **THEN** each is within its bound, and with a question allowed `generate` is 9 284 (plain), 10 986 (relations), 10 607 (data checks) and 12 309 (both) characters, and `chat` unscoped 12 168, 13 900, 13 491 and 15 223; the longest are 79.06 % (`generate`, plain) and 80.59 % (scoped `chat`, plain)

#### Scenario: Only these lines changed

- **WHEN** each of the 56 system messages is built
- **THEN** its length is the length after `count-unique-wording` plus 138 (`generate` and its three kin), plus 126 (the chat kinds with no question allowed) or minus 6 (the chat kinds with a question allowed); the lengths before are numbers in the test, and no test builds or keeps the old text

### Requirement: Room for the schema after readable-names-model

The room for the schema SHALL stay as `group-by-identifier` "Size bounds after the identifier rule" sets it (at most 20 300 characters, at least 4 200 to spare); those numbers replace the 20 100 and 4 400 that the living text still shows until that change is archived. `promptLimits` stays 24 500.

#### Scenario: Room for the schema

- **WHEN** the `shop` chat cases `chat-join-replace-selected`, `chat-join-add-widget` and `chat-join-add-by-market` are built offline at the budget of 24 500
- **THEN** their first prompts are 20 271, 20 141 and 20 141 characters (at most 20 300), and every case of the `simple` tier fits its budget with at least 4 200 to spare (the least is 4 229, `chat-join-replace-selected`)
