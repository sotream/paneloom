# value-rules Specification

## Purpose
TBD - created by archiving change value-merge-rules. Update Purpose after archive.

## Requirements

### Requirement: A value rule is stored with its source

A value rule SHALL be a decision of a person that the spellings listed in it are one value, stored in the internal store with the source it belongs to (a new table `value_rules` and its migration, the next number after the latest, with an upgrade fixture of the store before it, as the migrations before it). A rule SHALL hold: the source, the table and the column (names as the schema of the source reports them), the `name` (1 to 100 characters, trimmed, no control character, any other character allowed, so `Київ` and `New York` are valid), `values` (the exact raw strings it merges: 1 to 100 distinct strings of 1 to 100 characters, kept exactly as stored, with their spaces), the actor who made it (id and label, as every version records its actor), its time and the dashboard version that made it (`merge` of `dashboards-api`). A rule SHALL be about one text column of a table or materialized view. A second kind of record, "kept separate" (`kind` `kept`), SHALL hold the spellings of a group the person chose to keep apart, so that the same finding is not made again for that group. A column SHALL have at most 50 rules and a source at most 500 records of both kinds; a request over a limit is `422` `limit_reached`. A rule SHALL be stored in the application database only (never in the source), shall be deleted with its source (`ON DELETE CASCADE`), and SHALL NOT be written to a log; it SHALL be sent to no model. Two rules of one column SHALL NOT hold the same raw string: adding a string that another rule holds moves it, and a rule left with no value is deleted.

Rules are not part of a dashboard's document: a restore of an old dashboard version does not change them, and a dashboard's export or copy does not carry them.

#### Scenario: A stored rule

- **WHEN** a person merges `Kyiv`, `kyiv`, `KYIV` and `Kyiv ` (trailing space) of `orders.city` as `Kyiv`
- **THEN** the store has one rule with those four strings exactly (the trailing space kept), the name `Kyiv`, the actor and the version

#### Scenario: A string moves

- **GIVEN** a rule that holds `kyiv`
- **WHEN** a second rule is made for `orders.city` that holds `kyiv` and `Kiev`
- **THEN** the first rule no longer holds `kyiv`, and when it was left with no value it is gone

#### Scenario: A limit

- **WHEN** a person adds a 51st rule to a column
- **THEN** the answer is `422` `limit_reached` and nothing is stored

#### Scenario: The source goes away

- **WHEN** the source is deleted
- **THEN** its rules are deleted with it

### Requirement: The routes of the rules

`GET /api/v1/sources/:id/value-rules` SHALL answer `200` `{ rules: [...] }` with, per rule, `id`, `table`, `column`, `name`, `values` (`{ value, rows }`: `rows` the number of rows that hold the string, from the variants read of that column, the cache of `value-variants` or a fresh read of that one column with its bounds, and `0` when the string is not found or no read was possible; for a column that is hidden (`redactColumns`, the hidden-columns setting or the default pattern) `values` is the empty list, so that no spelling and no count leaves the server), `active` (false when the column is missing, see below), `actor`, `createdAt`. Records of kind `kept` are not returned. It SHALL be open to every caller who can use the source, a `viewer` included, because a widget's popover (`merged-value-marker`) shows the spellings; it carries no value that the rules do not hold. `PATCH /api/v1/sources/:id/value-rules/:ruleId` with `{ name }` (the name rule above; no other key) and `DELETE /api/v1/sources/:id/value-rules/:ruleId` SHALL need the role `editor` or `admin` and the access to use the source (`use`, or open), and answer `200` with the rule and `204`; an unknown rule or source is `404` `rule_not_found` / `source_not_found`, the same for a caller who cannot see the source. There is no route that creates a rule: a rule is made only through a finding of the chat (`value-merge-chat`), so that every rule has its version and its message. Each `PATCH` and `DELETE` SHALL write one audit row (next requirement).

#### Scenario: Read as a viewer

- **WHEN** a viewer sends `GET /api/v1/sources/<id>/value-rules` for a source with one rule of four spellings
- **THEN** the answer is `200` with the rule, its four values with their row counts, and `active: true`

#### Scenario: Rename and remove

- **WHEN** an editor sends `PATCH` with `{ name: "Kyiv city" }` and then `DELETE`
- **THEN** the answers are `200` with the new name and `204`, and a later `GET` has no such rule

#### Scenario: A viewer cannot change

- **WHEN** a viewer sends `PATCH` or `DELETE`
- **THEN** each is `403` `forbidden` and the rule is unchanged

#### Scenario: A bad name

- **WHEN** `PATCH` carries `{ name: "" }`, a name of 101 characters, or a name with a control character
- **THEN** each is `400` `invalid_request` with the issue at `/name`

### Requirement: Every run of the source applies its rules

Wherever the backend compiles a query for a source (a widget run, a filter's options, an export, an alert or report check, the cost guard's check, Show query and Copy for AI, the dashboard checks that read a result), it SHALL put the active rules of the source on the schema it gives the compiler (`valueRules`, see `query-compiler`), in the same way it puts the relations of the source there. A run SHALL read the rules at the time it is made, so that a rule that was added, renamed or removed changes the widgets on their next run, and nothing stored in a widget or a dashboard version changes. A result that is already on the screen stays until the widget is run again. The compiled SQL and the parameters that Show query and the run history keep SHALL be those with the rules applied.

#### Scenario: A run after a merge

- **GIVEN** a bar chart of orders by `city` and a rule that merges `Kyiv`, `kyiv`, `KYIV` and `Kyiv ` as `Kyiv`
- **WHEN** the widget is run
- **THEN** the result has one category `Kyiv` with the rows of the four spellings, and Show query shows a `CASE` over the four strings

#### Scenario: After Remove

- **GIVEN** the same chart and a rule that was then removed
- **WHEN** the widget is run again
- **THEN** the four spellings are four categories as before, and the dashboard's versions are unchanged

#### Scenario: A filter's options

- **WHEN** the options of a dashboard filter on `city` are read
- **THEN** they hold `Kyiv` once, and choosing it matches the rows of all four spellings

### Requirement: A rule whose column is gone is inactive

A rule whose table or column is no longer in the schema of the source, or whose column is no longer of the logical type `text`, SHALL be `active: false`: the compiler SHALL ignore it (a query on a missing column fails as it does today) and it SHALL NOT be counted in a Choices row. It SHALL stay in the store and in the list "Value rules" of the source, greyed and marked "column not in the file" for a CSV source and "column not in the source" for any other, with `Remove` only. When the column comes back (a later file has it again), the rule is active again with its values. A column that is hidden from the model by `redactColumns` keeps its rule, and the compiler's refusal of a hidden column of "A hidden column is refused" applies as before.

#### Scenario: Replace file without the column

- **GIVEN** a rule on `city` and a new file that has no `city`
- **WHEN** the file is replaced and `GET .../value-rules` is read
- **THEN** the rule has `active: false`, the list shows it greyed with "column not in the file" and `Remove`, and no widget query carries a `CASE` for it

#### Scenario: The column returns

- **WHEN** a later file has `city` again
- **THEN** the rule is `active: true` and applies

### Requirement: The rule survives Replace file and new spellings return as a finding

"Replace file" (`source-replace`) SHALL NOT change, remove or deactivate a rule whose column is still in the new file; a replacement SHALL still drop the variants cache of the source, so that the next finding is made from the new rows. A spelling in the new file that belongs to the key of a rule's values but is not in the rule SHALL come back as a one-row finding (`value-merge-chat`, "A new spelling of a merged value"). The comparison of a replacement (`source-replace`) SHALL NOT mention rules.

#### Scenario: A file with one new spelling

- **GIVEN** a rule on `city` that holds `Kyiv`, `kyiv`, `KYIV` and `Kyiv `, and a replacement file that also has `Kyiv.` (with a full stop) in 3 rows and `KYIV ` (trailing space) in 1 row
- **WHEN** the next finding is made
- **THEN** `KYIV ` (same key as the rule) is offered to the rule, `Kyiv.` is not (a different key), and the rule is unchanged until the person accepts

### Requirement: Every change of a rule is in Activity

A merge, a rename (`PATCH`), a removal (`DELETE`), a "kept separate" decision and an Undo of a merge SHALL each write one audit row of kind `settings`, with the actor, `source_id` the source, and `dashboard_id` the chat's dashboard for a merge, a kept decision and an Undo, `null` for `PATCH` and `DELETE`. No new kind and no migration of `audit`.

#### Scenario: A merge

- **WHEN** an editor merges four spellings of `city` of the source "Shop orders" in the chat
- **THEN** `GET /api/v1/runs?kind=settings` has a row with the text "Value rule added: 4 spellings merged in “city” (Shop orders)", the actor and the dashboard, and the serialised row contains none of the four strings

#### Scenario: Remove

- **WHEN** an admin removes a rule of three spellings
- **THEN** a row "Value rule removed (3 spellings) in “city” (Shop orders)" with `dashboardId` `null` exists, holding neither the rule's name nor a spelling

### Requirement: A rename cannot take a value the column has

The server SHALL refuse a `PATCH` name that another rule of the column has as its name, or that is a raw value of the column outside this rule (including another rule's spellings), with `409` `name_taken`, the message “<name>” is already a value here. Choose another name. and the issue at `/name`. Names are compared by the key of `value-variants` (case and spaces ignored). Nothing is stored.

#### Scenario: Another rule's name

- **GIVEN** rules named `email` and `in_app` on `channel`
- **WHEN** an editor renames `in_app` to ` Email `
- **THEN** the answer is `409` `name_taken` and both rules are unchanged

#### Scenario: A raw value

- **GIVEN** `channel` holds `phone`, which no rule holds
- **WHEN** the rule `in_app` is renamed to `phone`
- **THEN** the answer is `409` `name_taken`

### Requirement: A rule can return to its own spelling

A name equal to the rule's current name, or equal by key to one of the rule's own spellings, SHALL NOT be refused by the name check.

#### Scenario: Back to the spelling

- **GIVEN** the rule of `in_app` renamed to `in app`
- **WHEN** it is renamed to `in_app`
- **THEN** the answer is `200`

### Requirement: The name check never guesses

When the column's values cannot be read, the rename SHALL be refused and nothing stored: `422` `source_unreachable` for a source that cannot be read, `422` `column_too_large` for a column over the caps of the read, and `422` `column_hidden` for a hidden column. An inactive rule is compared with other rules only.

#### Scenario: Source down

- **WHEN** an editor renames a rule while the source cannot be reached
- **THEN** the answer is `422` `source_unreachable` and the name is unchanged

#### Scenario: Hidden column

- **WHEN** an editor renames a rule of a hidden column
- **THEN** the answer is `422` `column_hidden`

### Requirement: The words of a rule's audit row

The `text` SHALL be: "Value rule added: <n> spellings merged in “<column>” (<source>)" (bulk: "Value rules added: <g> groups, <n> spellings in …"), "Value rule renamed in …", "Value rule removed (<n> spellings) in …" ("1 spelling" for one), "Kept separate: <g> groups in …", "Value rule undone in …". It SHALL hold no spelling, rule name or row count. Removals already stored are not rewritten.

#### Scenario: One spelling

- **WHEN** a rule of one spelling is removed
- **THEN** the text reads "Value rule removed (1 spelling) in “city” (Shop orders)"

### Requirement: A rule keeps who renamed it

A rule SHALL also store who gave it its name (actor id, kind, label; a new migration with an upgrade fixture): the caller of the last `PATCH`, or, for a rule made with a name that is not one of its spellings, the person who made it. Rules from before the migration have none. Undo that restores a deleted rule SHALL restore it too.

#### Scenario: Rename by another person

- **GIVEN** a rule made by Ana
- **WHEN** Ben renames it
- **THEN** the rule keeps Ana as its maker and Ben as who renamed it

### Requirement: The rules list says which rules are renamed

Each rule of `GET` and `PATCH` `value-rules` SHALL also carry `renamed` (true when `name` is not one of the rule's raw spellings) and `renamedBy` (`{ id, kind, label }` or `null`; `null` when not renamed or unknown). `renamed` SHALL be computed before the spellings of a hidden column are removed.

#### Scenario: Renamed

- **GIVEN** a rule of `in_app` and `IN_APP` renamed to `in app`
- **THEN** `renamed` is true and `renamedBy` is the person who renamed it

#### Scenario: Renamed back

- **WHEN** it is renamed to `in_app`
- **THEN** `renamed` is false and `renamedBy` is `null`

### Requirement: The rules list counts the dashboards of a rule

Each rule of `value-rules` SHALL carry `dashboards`: the number of dashboards of the source, those the caller cannot see included, with a widget that reads the rule's column as a dimension or filter field, of the base or a joined table. No title or id is returned.

#### Scenario: Two of three

- **GIVEN** three dashboards of the source, two of which group or filter by `channel`
- **THEN** the rules of `channel` carry `dashboards: 2`

#### Scenario: A dashboard the caller cannot see

- **GIVEN** a dashboard that reads `channel` and that the caller cannot see
- **THEN** it is counted, and nothing names it

### Requirement: The values a rule can be merged with

`GET /api/v1/sources/:id/value-rules/:ruleId/merge-options` (editor or admin with use of the source) SHALL answer the rule's column: every other rule and every raw value no rule holds, each with its spellings and row counts, and `dashboards`, the number of dashboards of the source that read the column, counting those the caller cannot open and naming none. It refuses as the name check does (`source_unreachable`, `column_too_large`, `column_hidden`).

#### Scenario: Options

- **GIVEN** rules `email` and `in_app` and the raw value `phone`
- **WHEN** the options of `in_app` are read
- **THEN** they are `email` with its spellings and `phone`, not `in_app`

### Requirement: A merge from the rules page makes one rule

`POST .../value-rules/:ruleId/merge` with `{ with: [ { ruleId } | { value } ], name }`, `with` not empty (editor or admin), SHALL, in one transaction, add all their spellings to this rule, delete the other rules, set `name` and answer the rule. No dashboard version; one Activity row “Value rule added: …”, `dashboardId` null. Over 100 spellings is `422` `limit_reached`; an option that is gone is `409` `finding_decided`, and nothing changes.

#### Scenario: Merge two rules

- **GIVEN** rules `email` (413 rows) and `in_app` (225)
- **WHEN** `in_app` is merged with `email` under the name `email`
- **THEN** one rule `email` holds all spellings and a run shows `email` 638

#### Scenario: Several values at once

- **WHEN** `Kyiv` is merged with `Kiev`, `Київ` and `Киев` in one request
- **THEN** one rule holds them all, and one unmerge separates all four

### Requirement: The merged name is checked

The `name` of a merge SHALL pass the name check of a rename, where the spellings and names of both sides count as own.

#### Scenario: A third value's name

- **WHEN** the merge of `in_app` and `email` is named `phone`, a value of neither
- **THEN** the answer is `409` `name_taken` and nothing changes

### Requirement: A merge from the rules page can be undone

A rule made by the merge route SHALL answer `canUndo: true`, and `POST .../value-rules/:ruleId/unmerge` (editor or admin) SHALL restore the rules as they were before the latest such merge: names, spellings and the other rules; values merged together come apart together. Earlier merges stay undoable in turn. It writes “Value rule undone in …”. A rule with nothing to undo is `409` `nothing_to_undo`.

#### Scenario: Undo

- **GIVEN** the merge of the two channels
- **WHEN** it is unmerged
- **THEN** rules `email` and `in_app` are as before and the chart shows 413 and 225

### Requirement: A later change of spellings ends the page Undo

When the spellings of a rule change after a page merge by anything other than the merge or unmerge routes, the rule SHALL answer `canUndo: false`. A rename keeps the Undo.

#### Scenario: The chat adds a spelling

- **WHEN** a finding adds `Email ` to a merged rule
- **THEN** `canUndo` is false

### Requirement: A rule says what was merged into it

A rule with `canUndo: true` SHALL answer `merged`: one entry per value that its undoable merges brought together (the rule's own earlier spellings, each other rule, each raw value), each with its spellings and row counts, largest first. A hidden column has empty spellings, as `values` has.

#### Scenario: Two values

- **GIVEN** `email` (413) merged with `in_app` (225)
- **THEN** `merged` lists the spellings of `email`, then those of `in_app`
