## ADDED Requirements

### Requirement: Edit name on a card cannot take a value the column has

A pick whose `names` changes a group's name SHALL be checked as a rename (`value-rules`): the group's own spellings and the names of rules holding them are allowed; another rule's name, a raw value outside the group, or the same name for two groups of the pick is `409` `name_taken` with the issue at `/names/<index>`. Nothing is stored and the card stays pending with the refusal under its field.

#### Scenario: Refused on the card

- **GIVEN** a rule `email` and a card of the spellings of `in_app`
- **WHEN** the editor types `Email` in “Name shown on charts” and presses `Merge`
- **THEN** the field reads “Email” is already a value here. Choose another name., and no rule or version is made

#### Scenario: An own spelling

- **WHEN** the editor types one of the card's spellings
- **THEN** the merge is applied

### Requirement: A merge into a name a rule has joins that rule

When a confirmed `merge` has a group whose name a rule of the column already has (by key), the server SHALL add the group's spellings to that rule, not create a second one; the rule keeps its name. It is one version of reason `merge` with the same Undo. For a one-group pick the answer is “Added <k> spelling(s) to “<name>”.”. A group with nothing to add is `409` `finding_decided`.

#### Scenario: Kiev and Київ into Kyiv

- **GIVEN** a rule `Kyiv` on `city`
- **WHEN** the person writes “treat Kiev and Київ as Kyiv” and presses `Merge` on the card
- **THEN** the column has one rule `Kyiv` holding its old spellings, `Kiev` and `Київ`, and no rule before `Merge`

#### Scenario: Undo of a join

- **WHEN** the person presses Undo on that answer
- **THEN** the rule `Kyiv` holds its old spellings only
