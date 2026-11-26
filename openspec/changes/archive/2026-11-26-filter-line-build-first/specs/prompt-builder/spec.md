## ADDED Requirements

### Requirement: Prompt versions of filter-line-build-first

The assumptions line of this change is in every system message, so all eight version tables SHALL move to the next free numbers after `full-run2-prompt-fixes`, in the family order of "Prompt versions of the shortened text". `PromptId` SHALL gain the 48 new ids and keep every earlier id. A moved id named elsewhere for a prompt built now reads as the new one.

#### Scenario: The eight tables

- **WHEN** the version tables are read
- **THEN** they are:

  | Table | `generate` | chat |
  | --- | --- | --- |
  | `promptVersions` | 111 | 109 |
  | `joinPromptVersions` | 112 | 110 |
  | `signalPromptVersions` | 113 | 111 |
  | `signalJoinPromptVersions` | 114 | 112 |
  | `clarifyPromptVersions` | 115 | 113 |
  | `clarifyJoinPromptVersions` | 116 | 114 |
  | `clarifySignalPromptVersions` | 117 | 115 |
  | `clarifySignalJoinPromptVersions` | 118 | 116 |

- **AND** `repair`, `edit` and `edit-repair` take the `generate` number, and `chat-repair` the chat number

#### Scenario: Another prompt change came first

- **WHEN** another change took some of these numbers before this one is built
- **THEN** the tables take the next free numbers in the same order, and the pull request and `docs/model.md` say so

#### Scenario: Old ids stay

- **WHEN** `PromptId` is read
- **THEN** it holds every earlier id (`generate@1` to `@110`, chat `@1` to `@108`, `select@1` to `@3`) and the 48 new ones (`generate`, `repair`, `edit`, `edit-repair` `@111` to `@118`; `chat`, `chat-repair` `@109` to `@116`)
- **AND** `generate@103` to `@110` and `chat@101` to `@108` are no longer built

#### Scenario: Recorded hashes

- **WHEN** the 56 system messages of the hash table are built
- **THEN** all 56 rows are recorded again from the new texts, as are the other hash tables of system messages (`join-prompt.test.ts`, `selection-fit-same.test.ts`), and `select@3` is unchanged

### Requirement: Size bounds after filter-line-build-first

Each system message SHALL grow by exactly the characters of this change, measured against the message after `full-run2-prompt-fixes`. The bound of `generate`, `repair`, `edit` and `edit-repair` SHALL be at most 82 % of the length before `prompt-diet` (it was 80 %), the same as the chat kinds, because no prompt text is cut for room (decided by the owner, 2026-11-26). The bound of the chat kinds SHALL stay at most 82 %. `promptLimits` SHALL be unchanged.

#### Scenario: The growth per kind

- **WHEN** each system message is compared with the same message after `full-run2-prompt-fixes`
- **THEN** it is longer by:

  | Kind | 0 earlier clarifications | 2 earlier clarifications |
  | --- | --- | --- |
  | `generate`, `repair`, `edit`, `edit-repair` | +134 (filter-only line 124, assumptions line 10) | +10 |
  | `chat` (unscoped and scoped), `chat-repair` | +10 (assumptions line) | +10 |

#### Scenario: Within the bounds

- **WHEN** the six kinds (and the scoped chat turn) are built for the four families with 0 and with 2 earlier clarifications
- **THEN** each is within its bound
- **AND** with a question allowed, the lengths in characters are:

  | Message | plain | relations | data checks | both |
  | --- | --- | --- | --- | --- |
  | `generate` | 9 484 | 11 186 | 10 807 | 12 509 |
  | unscoped `chat` | 12 278 | 14 010 | 13 601 | 15 333 |

- **AND** the longest are:
  - 80.76 % (`generate`, plain; bound 9 629, 145 to spare);
  - 80.63 % (`edit`, plain, 9 467; bound 9 627, 160 to spare);
  - 81.33 % (scoped `chat`, plain, 12 081; bound 12 181, 100 to spare).

#### Scenario: The old bound no longer applies

- **WHEN** `prompt-texts.test.ts` and the tester size tests are run
- **THEN** they check every kind, `generate` and its kin and the chat kinds, at 0.82, and none checks 0.80 or 0.81
- **AND** `generate` plain (80.76 %), relations (80.37 %), data checks (80.37 %) and both (80.08 %), and `edit` plain (80.63 %), relations (80.26 %) and data checks (80.26 %), would fail the old 80 %

#### Scenario: Only these phrases changed

- **WHEN** each of the 56 system messages is built
- **THEN** its length is the length after `full-run2-prompt-fixes` plus the number of its row and column in "The growth per kind"
- **AND** the lengths before are numbers in the test, and no test builds or keeps the old text

### Requirement: Room for the schema after filter-line-build-first

The room bounds of "Room for the schema after full-run2-prompt-fixes" SHALL hold unchanged: the three `shop` chat cases at most 20 500 characters, and every `simple`-tier case at least 4 000 to spare. `promptLimits` stays 24 500.

#### Scenario: Room for the schema

- **WHEN** the `shop` chat cases `chat-join-replace-selected`, `chat-join-add-widget` and `chat-join-add-by-market` are built offline at the budget of 24 500
- **THEN** their first prompts are 20 381, 20 251 and 20 251 characters (at most 20 500)
- **AND** every case of the `simple` tier fits its budget with at least 4 000 to spare; the least is 4 119, `chat-join-replace-selected`
