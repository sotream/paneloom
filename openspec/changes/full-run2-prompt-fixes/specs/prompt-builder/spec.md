## ADDED Requirements

### Requirement: Prompt versions of full-run2-prompt-fixes

The key lists and the assumptions line of this change are in every system message, so all eight version tables SHALL move to the next free numbers after `full-run-prompt-fixes`, in the family order of "Prompt versions of the shortened text". `PromptId` SHALL gain the 48 new ids and keep every earlier id. A moved id named elsewhere for a prompt built now reads as the new one.

#### Scenario: The eight tables

- **WHEN** the version tables are read
- **THEN** they are:

  | Table | `generate` | chat |
  | --- | --- | --- |
  | `promptVersions` | 103 | 101 |
  | `joinPromptVersions` | 104 | 102 |
  | `signalPromptVersions` | 105 | 103 |
  | `signalJoinPromptVersions` | 106 | 104 |
  | `clarifyPromptVersions` | 107 | 105 |
  | `clarifyJoinPromptVersions` | 108 | 106 |
  | `clarifySignalPromptVersions` | 109 | 107 |
  | `clarifySignalJoinPromptVersions` | 110 | 108 |

- **AND** `repair`, `edit` and `edit-repair` take the `generate` number, and `chat-repair` the chat number

#### Scenario: Another prompt change came first

- **WHEN** another change took some of these numbers before this one is built
- **THEN** the tables take the next free numbers in the same order, and the pull request and `docs/model.md` say so

#### Scenario: Old ids stay

- **WHEN** `PromptId` is read
- **THEN** it holds every earlier id (`generate@1` to `@102`, chat `@1` to `@100`, `select@1` to `@3`) and the 48 new ones (`generate`, `repair`, `edit`, `edit-repair` `@103` to `@110`; `chat`, `chat-repair` `@101` to `@108`)
- **AND** `generate@91` to `@94`, `generate@99` to `@102`, `chat@89` to `@92` and `chat@97` to `@100` are no longer built

#### Scenario: Recorded hashes

- **WHEN** the 56 system messages of the hash table are built
- **THEN** all 56 rows are recorded again from the new texts, as are the other hash tables of system messages (`join-prompt.test.ts`, `selection-fit-same.test.ts`), and `select@3` is unchanged

### Requirement: Size bounds after full-run2-prompt-fixes

Each system message SHALL grow by exactly the characters of this change, measured against the message after `full-run-prompt-fixes`. The bounds SHALL stay at most 80 % (`generate` and its kin) and 82 % (chat kinds) of the length before `prompt-diet`. `promptLimits` SHALL be unchanged.

#### Scenario: The growth per kind

- **WHEN** each system message is compared with the same message after `full-run-prompt-fixes`
- **THEN** it is longer by:

  | Kind | 0 earlier clarifications | 2 earlier clarifications |
  | --- | --- | --- |
  | `generate`, `repair` | +49 (key list 15, assumptions line 34) | +49 |
  | `edit`, `edit-repair` | +34 (assumptions line) | +34 |
  | `chat` (unscoped and scoped), `chat-repair` | +82 (key list 15, assumptions line 34, clarification line 28, decision line 5) | +49 |

#### Scenario: Within the bounds

- **WHEN** the six kinds (and the scoped chat turn) are built for the four families with 0 and with 2 earlier clarifications
- **THEN** each is within its bound
- **AND** with a question allowed, the lengths in characters are:

  | Message | plain | relations | data checks | both |
  | --- | --- | --- | --- | --- |
  | `generate` | 9 350 | 11 052 | 10 673 | 12 375 |
  | unscoped `chat` | 12 268 | 14 000 | 13 591 | 15 323 |

- **AND** the longest are:
  - 79.62 % (`generate`, plain; bound 9 394);
  - 79.49 % (`edit`, plain, 9 333; bound 9 392);
  - 81.26 % (scoped `chat`, plain, 12 071; bound 12 181).

#### Scenario: Only these phrases changed

- **WHEN** each of the 56 system messages is built
- **THEN** its length is the length after `full-run-prompt-fixes` plus the number of its row and column in "The growth per kind"
- **AND** the lengths before are numbers in the test, and no test builds or keeps the old text

### Requirement: Room for the schema after full-run2-prompt-fixes

The three `shop` chat cases SHALL be at most 20 400 characters, and every `simple`-tier case SHALL fit its budget with at least 4 100 to spare. These bounds replace the 20 300 and 4 200 of "Room for the schema after full-run-prompt-fixes" and "Room for the schema after readable-names-model", because no prompt text is cut for room. `promptLimits` stays 24 500.

#### Scenario: Room for the schema

- **WHEN** the `shop` chat cases `chat-join-replace-selected`, `chat-join-add-widget` and `chat-join-add-by-market` are built offline at the budget of 24 500
- **THEN** their first prompts are 20 371, 20 241 and 20 241 characters (at most 20 400)
- **AND** every case of the `simple` tier fits its budget with at least 4 100 to spare; the least is 4 129, `chat-join-replace-selected`

#### Scenario: The old bounds no longer apply

- **WHEN** `prompt-room.test.ts` and the tester room tests are run
- **THEN** they check at most 20 400 and at least 4 100, and none checks 20 300 or 4 200
