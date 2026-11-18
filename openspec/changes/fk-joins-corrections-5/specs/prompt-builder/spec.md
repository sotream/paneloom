## MODIFIED Requirements

### Requirement: Prompt versions for sources with relations

This requirement extends "Prompt ids and shapes" and "The data blocks". `SchemaInput` SHALL accept `relations?: { name: string; from: string; to: string }[]`. `promptVersions` SHALL gain a second table, `joinPromptVersions`, `{ generate: 8, repair: 8, edit: 8, "edit-repair": 8, chat: 6, "chat-repair": 6 }`, and `PromptId` SHALL gain `generate@8`, `repair@8`, `edit@8`, `edit-repair@8`, `chat@6` and `chat-repair@6` (`generate@7` and its five siblings were the first join prompts, before the chain rule of `model-prompt`; they stay in `PromptId` for the traces and reports that recorded them and are never built again). `buildPrompt` SHALL use the join versions, and the join text and relations block below, if and only if the schema it is given has at least one relation after the filters below; otherwise it SHALL return, for every kind, exactly the messages, `id` and `stats` it returned before this change (a test hashes the messages of the six kinds with 0 and 2 earlier clarifications, with samples on and off, and compares them with the values recorded before this change). The id of a prompt SHALL therefore be `generate@8` for a source with usable relations and `generate@6` for one without, and a trace and a report SHALL record the id that was used.

The relations block SHALL be the key `"relations"` of the schema document, after `"tables"` and before `"omittedTables"`: an array of `{ "from", "to" }` and, only when two or more relations that pass the filters join the same `from` and `to`, also `"via"` (the relation's `name`) on each of them. A relation is listed only if: both tables are among the tables included under the budget (a relation whose table was cut is cut); and, when it needs `via` (below), its `name` matches `^[\p{L}\p{N}_$-]{1,63}$`. A pair whose relations need `via` and have a name that does not match SHALL have none of them listed (the model is not offered a join it could not name). No key column, no `childIndexed`, no constraint name outside `via`, and no relation of a hidden column is ever in the prompt. At most 60 relations SHALL be listed, in the order given, and a cut SHALL set `stats.truncated`. The block is written with `escapeJson` like the rest, counts toward the character budget, and is cut together with the tables by the existing fit.

#### Scenario: Ids

- **WHEN** `buildPrompt` is called with each of the six kinds on a schema with one relation
- **THEN** the ids are `generate@8`, `repair@8`, `edit@8`, `edit-repair@8`, `chat@6`, `chat-repair@6`, and no message holds an older join id, and the message roles are as before

#### Scenario: No relation, no change

- **WHEN** the six kinds are built for the schemas of the existing tests, for a schema with `relations: []`, and for a schema whose only relation has a table that is cut by the budget
- **THEN** the ids are `@6` (`@4` for chat) and the messages equal the recorded hashes of the previous version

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
