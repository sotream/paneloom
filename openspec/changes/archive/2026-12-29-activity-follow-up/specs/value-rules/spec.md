## MODIFIED Requirements

### Requirement: Every change of a rule is in Activity

A merge, a rename (`PATCH`), a removal (`DELETE`), a "kept separate" decision and an Undo of a merge SHALL each write one audit row of kind `settings`, with the actor, `source_id` the source, and `dashboard_id` the chat's dashboard for a merge, a kept decision and an Undo, `null` for `PATCH` and `DELETE`. No new kind and no migration of `audit`.

#### Scenario: A merge

- **WHEN** an editor merges four spellings of `city` of the source "Shop orders" in the chat
- **THEN** `GET /api/v1/runs?kind=settings` has a row with the text "Value rule added: 4 spellings merged in “city” (Shop orders)", the actor and the dashboard, and the serialised row contains none of the four strings

#### Scenario: Remove

- **WHEN** an admin removes a rule of three spellings
- **THEN** a row "Value rule removed (3 spellings) in “city” (Shop orders)" with `dashboardId` `null` exists, holding neither the rule's name nor a spelling

## ADDED Requirements

### Requirement: The words of a rule's audit row

The `text` SHALL be: "Value rule added: <n> spellings merged in “<column>” (<source>)" (bulk: "Value rules added: <g> groups, <n> spellings in …"), "Value rule renamed in …", "Value rule removed (<n> spellings) in …" ("1 spelling" for one), "Kept separate: <g> groups in …", "Value rule undone in …". It SHALL hold no spelling, rule name or row count. Removals already stored are not rewritten.

#### Scenario: One spelling

- **WHEN** a rule of one spelling is removed
- **THEN** the text reads "Value rule removed (1 spelling) in “city” (Shop orders)"
