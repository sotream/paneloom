## ADDED Requirements

### Requirement: Prompt versions of spellings-key-as-stored

The key line is in every system message, so every kind of all eight tables SHALL move to the next free numbers after `value-rules-in-prompt`, in the family order of “Prompt versions of the shortened text”: `generate` 171 to 178 and chat 173 to 180. If the A/B of `tasks.md` changes the words before the full run, each new wording takes the next free numbers in the same order, and `docs/model.md` and the comment on the version tables say which wording each range was. `PromptId` SHALL gain the new ids and keep every earlier id. `select@3` and `synonyms@1` are unchanged. `docs/model.md` SHALL say what changed and why.

#### Scenario: The eight tables

- **WHEN** the version tables are read
- **THEN** `promptVersions` is `generate` 171 and chat 173, `joinPromptVersions` 172 and 174, `signalPromptVersions` 173 and 175, `signalJoinPromptVersions` 174 and 176, `clarifyPromptVersions` 175 and 177, `clarifyJoinPromptVersions` 176 and 178, `clarifySignalPromptVersions` 177 and 179, `clarifySignalJoinPromptVersions` 178 and 180, and `repair`, `edit` and `edit-repair` take the `generate` number, `chat-repair` the chat number

#### Scenario: Old ids stay

- **WHEN** `PromptId` is read
- **THEN** it holds every earlier id and the new ones, and `generate` 163 to 170 and chat 165 to 172 are no longer built

#### Scenario: Recorded hashes

- **WHEN** the 56 system messages of the hash table are built
- **THEN** all 56 rows are recorded again from the new texts, and `select@3` is unchanged

### Requirement: Size bounds after spellings-key-as-stored

Every system message SHALL differ from the one after `value-rules-in-prompt` only in the key line of `model-prompt`, “The prompt tells the model about merged values”. No text SHALL be cut for room: the bounds of every kind SHALL move to the lowest whole percent that holds the new lengths, and the room bounds of the `shop` chat cases and the `simple` tier SHALL move by the added characters. `promptLimits` stays 24 500. The numbers are measured when the text is final and written into the test.

#### Scenario: The growth

- **WHEN** each of the 56 system messages is compared with the same message before this change
- **THEN** it is longer by exactly the characters added to the key line, and the test records every length

#### Scenario: Within the moved bounds

- **WHEN** the six kinds are built for the four families with 0 and with 2 earlier clarifications
- **THEN** each is within its moved bound, and every `simple`-tier case still fits its budget with the moved room to spare
