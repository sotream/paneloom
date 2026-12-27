## ADDED Requirements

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
