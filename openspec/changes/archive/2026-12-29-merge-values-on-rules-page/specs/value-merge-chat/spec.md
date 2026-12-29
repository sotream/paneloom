## ADDED Requirements

### Requirement: A merge by hand takes the whole merged value

When a typed value of a merge by hand is held by a rule, the card SHALL list all of that rule's spellings, so that `Merge` leaves one rule holding them all and no rule with the old name. A rule whose name is the card's name is joined as in “A merge into a name a rule has joins that rule”. The Undo of the version restores the rules as before.

#### Scenario: Two merged values

- **GIVEN** rules `email` (`email`, `Email`) and `in_app` (`in_app`, `In_app`)
- **WHEN** the person writes “merge in_app and email” and presses `Merge`
- **THEN** the card listed four spellings and the column has one rule holding them

#### Scenario: Undo restores both

- **WHEN** Undo is pressed
- **THEN** both rules are as before
