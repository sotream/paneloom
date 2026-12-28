## ADDED Requirements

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
