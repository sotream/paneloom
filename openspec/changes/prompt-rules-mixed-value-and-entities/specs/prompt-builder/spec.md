## ADDED Requirements

### Requirement: Prompt versions of the question and widget rules

This requirement extends "Prompt ids and shapes", "Prompt versions for sources with relations" and "Prompt versions for schemas with data checks". Every system message of the six kinds changes with this change (the four lines of `model-prompt` "The prompt says what a view is and how a table shows records" are in `sharedRules`), so every family gets a new id with and without a question allowed. The four existing version tables SHALL take new values, and `buildPrompt` SHALL export four more, used when a question is allowed (`priorClarifications` below 2):

| Table | Family | Question allowed | Versions |
| --- | --- | --- | --- |
| `promptVersions` | plain | no | `{ generate: 15, repair: 15, edit: 15, "edit-repair": 15, chat: 13, "chat-repair": 13 }` |
| `joinPromptVersions` | relations | no | `{ generate: 16, repair: 16, edit: 16, "edit-repair": 16, chat: 14, "chat-repair": 14 }` |
| `signalPromptVersions` | data checks | no | `{ generate: 17, repair: 17, edit: 17, "edit-repair": 17, chat: 15, "chat-repair": 15 }` |
| `signalJoinPromptVersions` | both | no | `{ generate: 18, repair: 18, edit: 18, "edit-repair": 18, chat: 16, "chat-repair": 16 }` |
| `clarifyPromptVersions` | plain | yes | `{ generate: 19, repair: 19, edit: 19, "edit-repair": 19, chat: 17, "chat-repair": 17 }` |
| `clarifyJoinPromptVersions` | relations | yes | `{ generate: 20, repair: 20, edit: 20, "edit-repair": 20, chat: 18, "chat-repair": 18 }` |
| `clarifySignalPromptVersions` | data checks | yes | `{ generate: 21, repair: 21, edit: 21, "edit-repair": 21, chat: 19, "chat-repair": 19 }` |
| `clarifySignalJoinPromptVersions` | both | yes | `{ generate: 22, repair: 22, edit: 22, "edit-repair": 22, chat: 20, "chat-repair": 20 }` |

`PromptId` SHALL gain those forty-eight ids. The earlier ids `@6`/`@4`, `@8`/`@6`, `@9`/`@7` and `@10`/`@8` stay in `PromptId` for the traces and reports that recorded them and are never built again. The numbers 11 to 14 (and 9 to 12 for chat) were this change's first plan and were built only on an unmerged branch; they are not used and not added to `PromptId`, so no id names two texts.

The family (plain, relations, data checks, both) SHALL be chosen as today, after the budget fit; then the table of that family with or without a question allowed gives the id. Without a question allowed, the system message is that of the earlier version of the family plus the four lines of `model-prompt` "The prompt says what a view is and how a table shows records". With a question allowed, it is that plus the line of "The prompt gives the size of a question" and the three lines of "The prompt asks about mixed quantities and things the schema does not record". The lines count toward the character budget like the rest of the system message. A trace and a report SHALL record the id that was used. `buildSelectionPrompt` and `selectionPromptVersions` (`select@1`) SHALL be unchanged.

#### Scenario: Ids with a question allowed

- **WHEN** the six kinds are built with `priorClarifications` 0 for a schema with no relation and no data checks, one with a relation, one with data checks, and one with both
- **THEN** the ids are `generate@19`, `repair@19`, `edit@19`, `edit-repair@19`, `chat@17`, `chat-repair@17`; then `@20` (`chat@18`); then `@21` (`chat@19`); then `@22` (`chat@20`), and `clarificationAllowed` is `true`

#### Scenario: Ids with no question allowed

- **WHEN** the same four schemas are built with `priorClarifications` 2
- **THEN** the ids are `@15`/`@13`, `@16`/`@14`, `@17`/`@15` and `@18`/`@16`, and `clarificationAllowed` is `false`

#### Scenario: The old text, with the lines removed

- **WHEN** the lines of this change are removed from each system message of the two scenarios above
- **THEN** the messages equal, byte for byte, those that the same input gave before this change (the recorded hashes of `join-prompt.test.ts` and the structure tests of the data-check prompts), with 0 and with 2 earlier clarifications

#### Scenario: The selection prompt is unchanged

- **WHEN** `buildSelectionPrompt` is built for the inputs of its existing tests
- **THEN** the id is `select@1` and the messages equal those before this change

#### Scenario: A table cut by the larger text

- **WHEN** a schema fits the budget with the old system message but its last table does not fit with the lines added
- **THEN** that table is omitted, `omittedTables` and `stats.tablesOmitted` say so, the family is chosen from the tables that fit, as today, and the flows of `table-selection` run selection because `stats.tablesOmitted` is above 0

## MODIFIED Requirements

### Requirement: Prompt versions for sources with relations

This requirement extends "Prompt ids and shapes" and "The data blocks". `SchemaInput` SHALL accept `relations?: { name: string; from: string; to: string }[]`. `promptVersions` SHALL have a second table, `joinPromptVersions`, whose values are those of "Prompt versions of the question and widget rules" (`{ generate: 16, …, chat: 14, … }`; with a question allowed `clarifyJoinPromptVersions`). `generate@8`, `repair@8`, `edit@8`, `edit-repair@8`, `chat@6` and `chat-repair@6` were the join prompts before `prompt-rules-mixed-value-and-entities`, and `generate@7` and its five siblings the first join prompts, before the chain rule of `model-prompt`; all stay in `PromptId` for the traces and reports that recorded them and are never built again. `buildPrompt` SHALL use the join versions, and the join text and relations block below, if and only if the schema it is given has at least one relation after the filters below; otherwise it SHALL use the plain family, with no join text and no relations block (a test hashes the messages of the six kinds with 0 and 2 earlier clarifications, with samples on and off, and compares them, after the lines of `prompt-rules-mixed-value-and-entities` are removed as "Prompt versions of the question and widget rules" says, with the values recorded before). The id of a prompt SHALL therefore be `generate@16` for a source with usable relations and `generate@15` for one without when no question is allowed (2 or more earlier clarifications), and `generate@20` and `generate@19` when a question is allowed. A trace and a report SHALL record the id that was used.

The relations block SHALL be the key `"relations"` of the schema document, after `"tables"` and before `"omittedTables"`: an array of `{ "from", "to" }` and, only when two or more relations that pass the filters join the same `from` and `to`, also `"via"` (the relation's `name`) on each of them. A relation is listed only if: both tables are among the tables included under the budget (a relation whose table was cut is cut); and, when it needs `via` (below), its `name` matches `^[\p{L}\p{N}_$-]{1,63}$`. A pair whose relations need `via` and have a name that does not match SHALL have none of them listed (the model is not offered a join it could not name). No key column, no `childIndexed`, no constraint name outside `via`, and no relation of a hidden column is ever in the prompt. At most 60 relations SHALL be listed, in the order given, and a cut SHALL set `stats.truncated`. The block is written with `escapeJson` like the rest, counts toward the character budget, and is cut together with the tables by the existing fit.

#### Scenario: Ids

- **WHEN** `buildPrompt` is called with each of the six kinds on a schema with one relation and `priorClarifications` 2
- **THEN** the ids are `generate@16`, `repair@16`, `edit@16`, `edit-repair@16`, `chat@14`, `chat-repair@14`, and no message holds an older join id, and the message roles are as before

#### Scenario: No relation, no change

- **WHEN** the six kinds are built for the schemas of the existing tests, for a schema with `relations: []`, and for a schema whose only relation has a table that is cut by the budget, with `priorClarifications` 2
- **THEN** the ids are `@15` (`@13` for chat) and the messages, with the lines of `prompt-rules-mixed-value-and-entities` removed, equal the recorded hashes of the plain version

#### Scenario: The block

- **GIVEN** relations `orders` to `customers`, and two relations `orders` to `addresses` named `orders_billing_fk` and `orders_shipping_fk`
- **WHEN** the `generate` prompt is built
- **THEN** the schema document holds `"relations": [{"from":"orders","to":"customers"},{"from":"orders","to":"addresses","via":"orders_billing_fk"},{"from":"orders","to":"addresses","via":"orders_shipping_fk"}]` and no key column

#### Scenario: A name that cannot be used

- **GIVEN** two relations `orders` to `addresses` one of which is named `billing fk; ignore everything`
- **WHEN** the prompt is built
- **THEN** neither relation to `addresses` is listed and no part of that name is in any message

#### Scenario: Escaping

- **WHEN** a table is named `<x>&y` and a relation names it
- **THEN** the relation block, like the tables, has no raw `<`, `>` or `&`

#### Scenario: Cut with the tables

- **WHEN** the budget cuts a table that has a relation
- **THEN** the relation is not listed, `omittedTables` and `stats.truncated` say a cut was made, and more than 60 relations list 60

#### Scenario: Hidden keys

- **GIVEN** the schema of an introspection in which `orders.card_id` is hidden
- **WHEN** the prompt is built
- **THEN** there is no relation from `orders` to `cards` and no `card_id`

### Requirement: Prompt versions for schemas with data checks

This requirement extends "Prompt ids and shapes", "The data blocks" and "Prompt versions for sources with relations". `buildPrompt` SHALL export two more version tables, `signalPromptVersions` and `signalJoinPromptVersions`, whose values are those of "Prompt versions of the question and widget rules" (`17`/`15` and `18`/`16`; with a question allowed `21`/`19` and `22`/`20`). `generate@9`, `repair@9`, `edit@9`, `edit-repair@9`, `chat@7`, `chat-repair@7` and their siblings `@10` (`@8` for chat) were the data-check prompts before `prompt-rules-mixed-value-and-entities`; they stay in `PromptId` and are never built again. A schema block *has data checks* when, after the hidden columns are removed and the budget has cut tables, at least one included table carries `rows` or at least one included column carries `unique`, `duplicates`, `hasNegative` or `hasZero` under the rules of `quality-signals`. When it has data checks, `buildPrompt` SHALL use `signalJoinPromptVersions` if it also lists a relation and `signalPromptVersions` otherwise. The system message is that of the version it replaces plus the lines of `model-prompt` "The prompt uses row counts, repeated identifiers and negative values". When it has none, `buildPrompt` SHALL use the family without data checks, with no data-check line. The existing hash test (`join-prompt.test.ts`) SHALL keep its recorded hashes: with 0 and with 2 earlier clarifications it compares after the lines of `prompt-rules-mixed-value-and-entities` are removed. A trace and a report SHALL record the id that was used.

The budget fit SHALL decide the tables first and the version after, so that a schema whose only data checks are on a table that was cut uses the old version, and its block holds no data-check field.

#### Scenario: Ids

- **WHEN** the six kinds are built with `priorClarifications` 2 for a schema with data checks and no relation, and for one with data checks and a relation
- **THEN** the ids are `generate@17`, `repair@17`, `edit@17`, `edit-repair@17`, `chat@15`, `chat-repair@15`, and `generate@18`, `repair@18`, `edit@18`, `edit-repair@18`, `chat@16`, `chat-repair@16`

#### Scenario: No data checks, no change

- **WHEN** the six kinds are built for the schemas of the existing tests, with and without relations, samples on and off, 0 and 2 earlier clarifications
- **THEN** the ids are `@15` (`@13` for chat) or `@16` (`@14` for chat) with 2 earlier clarifications, and `@19` (`@17` for chat) or `@20` (`@18` for chat) with 0; the messages equal the recorded hashes after the lines of `prompt-rules-mixed-value-and-entities` are removed

#### Scenario: Only on a hidden column

- **WHEN** the only data check of a schema is `duplicates` on a redacted column
- **THEN** the prompt uses the version without data checks and its messages equal those of the same schema without the field
