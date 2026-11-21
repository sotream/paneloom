## ADDED Requirements

### Requirement: Prompt versions for schemas with data checks

This requirement extends "Prompt ids and shapes", "The data blocks" and "Prompt versions for sources with relations". `buildPrompt` SHALL export two more version tables: `signalPromptVersions` `{ generate: 9, repair: 9, edit: 9, "edit-repair": 9, chat: 7, "chat-repair": 7 }` and `signalJoinPromptVersions` `{ generate: 10, repair: 10, edit: 10, "edit-repair": 10, chat: 8, "chat-repair": 8 }`, and `PromptId` SHALL gain those twelve ids. A schema block *has data checks* when, after the hidden columns are removed and the budget has cut tables, at least one included table carries `rows` or at least one included column carries `unique`, `duplicates`, `hasNegative` or `hasZero` under the rules of `quality-signals`. When it has data checks, `buildPrompt` SHALL use `signalJoinPromptVersions` if it also lists a relation and `signalPromptVersions` otherwise. The system message is that of the version it replaces plus the lines of `model-prompt` "The prompt uses row counts, repeated identifiers and negative values". When it has none, `buildPrompt` SHALL return, for every kind, exactly the messages, `id` and `stats` it returned before this change. The existing hash test (`join-prompt.test.ts`) SHALL keep passing unchanged. A trace and a report SHALL record the id that was used.

The budget fit SHALL decide the tables first and the version after, so that a schema whose only data checks are on a table that was cut uses the old version, and its block holds no data-check field.

#### Scenario: Ids

- **WHEN** the six kinds are built for a schema with data checks and no relation, and for one with data checks and a relation
- **THEN** the ids are `generate@9`, `repair@9`, `edit@9`, `edit-repair@9`, `chat@7`, `chat-repair@7`, and `generate@10`, `repair@10`, `edit@10`, `edit-repair@10`, `chat@8`, `chat-repair@8`

#### Scenario: No data checks, no change

- **WHEN** the six kinds are built for the schemas of the existing tests, with and without relations, samples on and off, 0 and 2 earlier clarifications
- **THEN** the ids are `@6` (`@4` for chat) or `@8` (`@6` for chat) as before, and the messages equal the recorded hashes

#### Scenario: Only on a hidden column

- **WHEN** the only data check of a schema is `duplicates` on a redacted column
- **THEN** the prompt uses the version without data checks and its messages equal those of the same schema without the field
