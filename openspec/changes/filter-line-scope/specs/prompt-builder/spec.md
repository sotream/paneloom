## ADDED Requirements

### Requirement: Prompt versions of filter-line-scope

The line of this change is only in `generate`, `repair`, `edit` and `edit-repair` where a question is allowed. In the four question-allowed tables those four kinds SHALL move to the next free numbers after `filter-line-build-first`; every other number SHALL stay. `PromptId` SHALL gain the 16 new ids and keep every earlier id.

#### Scenario: Only the generate kinds move

- **WHEN** the tables are compared with those after `filter-line-build-first`
- **THEN** the four `generate` kinds of the four question-allowed tables moved, in the family order of "Prompt versions of the shortened text"; the chat kinds, which hold no part of this change, and the four tables with no question allowed keep their numbers
- **AND** a moved id named elsewhere for a prompt built now reads as the new one

#### Scenario: The eight tables

- **WHEN** the version tables are read
- **THEN** they are:

  | Table | `generate` | chat |
  | --- | --- | --- |
  | `promptVersions` | 111 | 109 |
  | `joinPromptVersions` | 112 | 110 |
  | `signalPromptVersions` | 113 | 111 |
  | `signalJoinPromptVersions` | 114 | 112 |
  | `clarifyPromptVersions` | 119 | 113 |
  | `clarifyJoinPromptVersions` | 120 | 114 |
  | `clarifySignalPromptVersions` | 121 | 115 |
  | `clarifySignalJoinPromptVersions` | 122 | 116 |

- **AND** `repair`, `edit` and `edit-repair` take the `generate` number, and `chat-repair` the chat number

#### Scenario: Another prompt change came first

- **WHEN** another change took some of these numbers before this one is built
- **THEN** the four kinds take the next free numbers in the same order, and the pull request and `docs/model.md` say so

#### Scenario: Old ids stay

- **WHEN** `PromptId` is read
- **THEN** it holds every earlier id (`generate@1` to `@118`, chat `@1` to `@116`, `select@1` to `@3`) and the 16 new ones (`generate`, `repair`, `edit`, `edit-repair` `@119` to `@122`)
- **AND** `generate`, `repair`, `edit` and `edit-repair` `@115` to `@118` are no longer built, while `@111` to `@114` and chat `@109` to `@116` are still built

#### Scenario: Recorded hashes

- **WHEN** the 56 system messages of the hash table are built
- **THEN** the 16 rows of `generate`, `repair`, `edit` and `edit-repair` with 0 earlier clarifications are recorded again from the new texts, and the 40 other rows keep their hashes
- **AND** the other hash tables of system messages (`join-prompt.test.ts`, `selection-fit-same.test.ts`) are recorded again only where a row is one of those four kinds with a question allowed, and `select@3` is unchanged

### Requirement: Size bounds after filter-line-scope

With a question allowed, each system message of `generate`, `repair`, `edit` and `edit-repair` SHALL be 65 characters longer than after `filter-line-build-first`. Every other message SHALL be unchanged. The bound of every kind SHALL stay at most 82 % of the length before `prompt-diet`; no text is cut and no bound moves. `promptLimits` SHALL be unchanged.

#### Scenario: The growth per kind

- **WHEN** each system message is compared with the same message after `filter-line-build-first`
- **THEN** it is longer by:

  | Kind | 0 earlier clarifications | 2 earlier clarifications |
  | --- | --- | --- |
  | `generate`, `repair`, `edit`, `edit-repair` | +65 (the `generate` filter-only line, 580 to 645) | 0 |
  | `chat` (unscoped and scoped), `chat-repair` | 0 | 0 |

#### Scenario: Within the bounds

- **WHEN** the six kinds (and the scoped chat turn) are built for the four families with 0 and with 2 earlier clarifications
- **THEN** each is within its bound
- **AND** with a question allowed, the lengths in characters are:

  | Message | plain | relations | data checks | both |
  | --- | --- | --- | --- | --- |
  | `generate` | 9 549 | 11 251 | 10 872 | 12 574 |
  | `repair` | 8 213 | 9 915 | 9 536 | 11 238 |
  | `edit` | 9 532 | 11 234 | 10 855 | 12 557 |
  | `edit-repair` | 8 196 | 9 898 | 9 519 | 11 221 |
  | unscoped `chat` | 12 278 | 14 010 | 13 601 | 15 333 |

- **AND** the longest are:
  - 81.32 % (`generate`, plain, 9 549; bound 9 629, 80 to spare);
  - 81.19 % (`edit`, plain, 9 532; bound 9 627, 95 to spare);
  - 81.33 % (scoped `chat`, plain, 12 081; bound 12 181, 100 to spare, unchanged).

#### Scenario: Only this phrase changed

- **WHEN** each of the 56 system messages is built
- **THEN** its length is the length after `filter-line-build-first` plus the number of its row and column in "The growth per kind"
- **AND** the lengths before are numbers in the test, and no test builds or keeps the old text

### Requirement: Room for the schema after filter-line-scope

The room bounds of "Room for the schema after filter-line-build-first" SHALL hold unchanged: the three `shop` chat cases at most 20 500 characters, and every `simple`-tier case at least 4 000 to spare. `promptLimits` stays 24 500.

#### Scenario: Room for the schema

- **WHEN** the `shop` chat cases `chat-join-replace-selected`, `chat-join-add-widget` and `chat-join-add-by-market` are built offline at the budget of 24 500
- **THEN** their first prompts are 20 381, 20 251 and 20 251 characters (at most 20 500), unchanged, since no chat message changes
- **AND** every case of the `simple` tier fits its budget with at least 4 000 to spare; the least is still 4 119, `chat-join-replace-selected`
