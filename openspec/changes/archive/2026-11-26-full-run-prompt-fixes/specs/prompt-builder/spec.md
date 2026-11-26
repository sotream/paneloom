## ADDED Requirements

### Requirement: Prompt versions of full-run-prompt-fixes

Both phrases of this change are only where a question is allowed, so the four question-allowed tables SHALL move to the next free numbers after `readable-names-model`, in the family order of "Prompt versions of the shortened text", and the four others SHALL keep theirs. `PromptId` SHALL gain the 24 new ids and keep every earlier id. A moved id named elsewhere for a prompt built now reads as the new one.

#### Scenario: The eight tables

- **WHEN** the version tables are read
- **THEN** `promptVersions`, `joinPromptVersions`, `signalPromptVersions` and `signalJoinPromptVersions` are unchanged (`generate` 91, 92, 93, 94; chat 89, 90, 91, 92), and `clarifyPromptVersions` is `generate` 99 / chat 97, `clarifyJoinPromptVersions` 100 / 98, `clarifySignalPromptVersions` 101 / 99, `clarifySignalJoinPromptVersions` 102 / 100 (`repair`, `edit` and `edit-repair` take the `generate` number, `chat-repair` the chat number)

#### Scenario: Another prompt change came first

- **WHEN** another change took some of these numbers before this one is built
- **THEN** the four tables take the next free numbers in the same order, and the pull request and `docs/model.md` say so

#### Scenario: Old ids stay

- **WHEN** `PromptId` is read
- **THEN** it holds every earlier id (`generate@1` to `@98`, chat `@1` to `@96`, `select@1` to `@3`) and the 24 new ones (`generate`, `repair`, `edit`, `edit-repair` `@99` to `@102`; `chat`, `chat-repair` `@97` to `@100`); `generate@95` to `@98` and `chat@93` to `@96` are no longer built

#### Scenario: Recorded hashes

- **WHEN** the 56 system messages of the hash table are built
- **THEN** the 28 rows with 0 earlier clarifications are recorded again from the new texts and the 28 rows with 2 keep their hashes; the other hash tables of system messages (`join-prompt.test.ts`, `selection-fit-same.test.ts`) are recorded again where a row has a question allowed, and `select@3` is unchanged

### Requirement: Size bounds after full-run-prompt-fixes

With a question allowed, each system message of `generate`, `repair`, `edit` and `edit-repair` SHALL be 17 characters longer than after `readable-names-model`, and each of `chat` (unscoped and scoped) and `chat-repair` 18 longer. With no question allowed every message SHALL be unchanged. The bounds stay at most 80 % (`generate` and its kin) and 82 % (chat kinds) of the length before `prompt-diet`. `promptLimits` SHALL be unchanged.

#### Scenario: Within the bounds

- **WHEN** the six kinds (and the scoped chat turn) are built for the four families with 0 and with 2 earlier clarifications
- **THEN** each is within its bound, and with a question allowed `generate` is 9 301 (plain), 11 003 (relations), 10 624 (data checks) and 12 326 (both) characters, and `chat` unscoped 12 186, 13 918, 13 509 and 15 241. The longest are 79.20 % (`generate`, plain; bound 9 394) and 80.71 % (scoped `chat`, plain, 11 989; bound 12 181)

#### Scenario: Only these phrases changed

- **WHEN** each of the 56 system messages is built
- **THEN** its length is the length after `readable-names-model` plus 17 (`generate` and its three kin, 0 earlier clarifications), plus 18 (the chat kinds, 0 earlier clarifications) or plus 0 (2 earlier clarifications); the lengths before are numbers in the test, and no test builds or keeps the old text

### Requirement: Room for the schema after full-run-prompt-fixes

The room for the schema SHALL stay as `readable-names-model` "Room for the schema after readable-names-model" sets it: at most 20 300 characters for the three `shop` chat cases, and at least 4 200 to spare for every `simple`-tier case. `promptLimits` stays 24 500.

#### Scenario: Room for the schema

- **WHEN** the `shop` chat cases `chat-join-replace-selected`, `chat-join-add-widget` and `chat-join-add-by-market` are built offline at the budget of 24 500
- **THEN** their first prompts are 20 289, 20 159 and 20 159 characters (at most 20 300), and every case of the `simple` tier fits its budget with at least 4 200 to spare (the least is 4 211, `chat-join-replace-selected`)
