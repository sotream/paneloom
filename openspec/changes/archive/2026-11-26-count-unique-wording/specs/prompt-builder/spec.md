## ADDED Requirements

### Requirement: Prompt versions of count-unique-wording

The data-check line changes only in the data-check families, so the four data-check tables SHALL move to the next free numbers and the four others keep theirs. `PromptId` SHALL gain the 24 new ids and keep every earlier id, never built again. Where another requirement or scenario names a moved id for a prompt built now, it reads as the new one.

#### Scenario: The eight tables

- **WHEN** the version tables are read
- **THEN** `promptVersions`, `joinPromptVersions`, `clarifyPromptVersions` and `clarifyJoinPromptVersions` are unchanged (`generate` 71, 83, 75, 85; chat 69, 81, 73, 83), and `signalPromptVersions` is `generate` 87 / chat 85, `signalJoinPromptVersions` 88 / 86, `clarifySignalPromptVersions` 89 / 87, `clarifySignalJoinPromptVersions` 90 / 88 (`repair`, `edit` and `edit-repair` take the `generate` number, `chat-repair` the chat number)

#### Scenario: Old ids stay

- **WHEN** `PromptId` is read
- **THEN** it holds every earlier id (`generate@1` to `@86`, chat `@1` to `@84`, `select@1` to `@3`) and the 24 new ones (generate and its three kin `@87` to `@90`, `chat` and `chat-repair` `@85` to `@88`); `generate@73`, `@77`, `@84`, `@86` and `chat@71`, `@75`, `@82`, `@84` are no longer built

#### Scenario: Recorded hashes

- **WHEN** the 56 system messages of the hash table are built
- **THEN** the 28 rows of the data-check families (data checks, both) are recorded again from the new texts and the 28 others keep their hashes; `select@3` is unchanged

### Requirement: Size bounds after count-unique-wording

Each system message of a data-check family SHALL be 1 character shorter than after join-depth-and-names; every other system message SHALL be unchanged. The bounds stay at most 78 % of the length before `prompt-diet` for `generate`, `repair`, `edit` and `edit-repair`, and at most 81 % for the chat kinds.

#### Scenario: Within the bounds

- **WHEN** the six kinds (and the scoped chat turn) are built for the four families with 0 and with 2 earlier clarifications
- **THEN** each is within its bound, and with a question allowed `generate` is 9 146 (plain), 10 848 (relations), 10 469 (data checks, bound 10 487) and 12 171 (both, bound 12 184), and `chat` unscoped 12 174, 13 906, 13 497 and 15 229

#### Scenario: Only the one line changed

- **WHEN** each of the 56 system messages is built
- **THEN** its length is the length after join-depth-and-names, minus 1 in the data-check families (the lengths before are numbers in the test)
