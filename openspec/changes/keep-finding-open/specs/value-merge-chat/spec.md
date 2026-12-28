## ADDED Requirements

### Requirement: A finding stays open until its groups are decided

A `propose_merge` message SHALL be open while it has a pending group, was stored after the dashboard's last source change, and no newer finding of the same table and column holds all its pending values. Later messages SHALL NOT close it. A newer finding the person asked for by hand closes an older one only when that one was also asked for by hand. A turn SHALL NOT store a finding whose values are all pending on open findings.

#### Scenario: A message after a finding

- **GIVEN** a finding of 6 groups with nothing pressed
- **WHEN** the person asks "tickets per month"
- **THEN** the finding is still open and no second finding of that column is stored

#### Scenario: A source change

- **WHEN** the dashboard's source is changed
- **THEN** the findings stored before it are not open, and a pick on one is `409` `finding_decided`

### Requirement: Decisions made elsewhere show on a stored finding

When a finding is read, a pending group whose values are all held by one rule or one `kept` record of the source SHALL be given as `merged` or `kept`, with `elsewhere: true` when a merge rule was made by another dashboard. A pick of such a group SHALL be `409` `finding_decided` and SHALL store nothing. A group that a pick of this finding decided keeps its stored state. A hand-merge group whose name differs from that rule’s (beyond case and spaces) stays pending.

#### Scenario: Merged in another dashboard

- **GIVEN** two dashboards of one source with the same pending finding
- **WHEN** the group is merged in the first and the second is read
- **THEN** its group is `merged` with `elsewhere: true`

#### Scenario: A merge by hand under another name

- **GIVEN** a rule “Kyiv” that holds the values
- **WHEN** the person writes “merge them as "Kyiv three"”
- **THEN** the group is pending, and `merge` renames them to “Kyiv three”

#### Scenario: A stale card

- **WHEN** the second dashboard, not reloaded, sends `merge` for that group
- **THEN** the answer is `409` `finding_decided`, and the rule and every version are unchanged

### Requirement: A merge request brings a pending finding back

A message such as "merge the channel spellings" (a merge verb, then spellings, values, duplicates or typos, with or without a column) SHALL be answered by code with no model call: a new `propose_merge` message of the column's undecided groups, which becomes the open one. It applies with a widget selected too. Neither this message of the person nor the finding is sent to the model.

#### Scenario: A request that names the column

- **GIVEN** an open finding on "channel" followed by other messages
- **WHEN** the person writes "merge the channel spellings"
- **THEN** the latest message is the finding with its buttons, and the older copy has none

#### Scenario: No column named

- **GIVEN** one column with an undecided group
- **WHEN** the person writes "merge the spellings"
- **THEN** the finding of that column is the latest message

### Requirement: Which finding a request means

The candidates SHALL be the columns the widgets read and the columns of open findings. The groups SHALL be read again from the source and its rules; a suggestion of a model that is still pending is copied from its open finding. A named column is matched without case, `_` as a space. With no column named and several candidates that have undecided groups, the answer SHALL be a clarifying question whose options are "Merge the <column> spellings". With none, the message goes on as usual.

#### Scenario: Two pending columns

- **GIVEN** "channel" and "status" both have undecided groups
- **WHEN** the person writes "merge the spellings"
- **THEN** the options are "Merge the channel spellings" and "Merge the status spellings"

#### Scenario: After Undo

- **GIVEN** a merge of "channel" that was undone
- **WHEN** the person writes "merge the channel spellings"
- **THEN** a new finding of "channel" is the latest message

### Requirement: A finding says which other dashboards a merge changes

An open finding SHALL carry `others`: the number of other dashboards of the source whose current version reads the column of the finding. The number counts dashboards the person cannot open too, and names none. When it is above 0, the card SHALL say before the merge "The numbers will also change in 1 other dashboard." or "The numbers will also change in <n> other dashboards.".

#### Scenario: One other dashboard

- **GIVEN** a second dashboard of the source with a chart by "channel"
- **WHEN** the finding on "channel" is read in the first
- **THEN** it says "The numbers will also change in 1 other dashboard."

#### Scenario: No other dashboard reads the column

- **WHEN** no other dashboard of the source reads the column
- **THEN** the line is not shown

### Requirement: The limits of the merge guard

The words that make a message ask to merge are `merge`, `combine`, `unify`, `dedupe`, `duplicate`, `typo`, `misspell`, `spelling`, `same value`, `normalize` and `normalise`, case-insensitively, as whole words. The rows of widget changes the turn made stay. A reply SHALL never state that values were merged, counted as one, deduplicated or corrected unless a rule was created in that turn. The guard is code only and changes no prompt, model request or schema.

#### Scenario: A pending finding and another phrasing

- **GIVEN** one pending finding on "channel"
- **WHEN** the person writes “can you clean up the duplicates” and the model changes no widget
- **THEN** the answer is that finding with its buttons, not the fixed text

## MODIFIED Requirements

### Requirement: A reply about merging is composed from what was applied

When a person's message asks to merge, combine, deduplicate or fix the spelling of values and the turn applied no rule and produced no card, the answer SHALL be composed by code: the pending finding when "Which finding a request means" gives one (or its question when several), and only otherwise the fixed “I can’t merge values like that yet. I can merge spellings that differ only in case or spaces when I find them, or you can write “treat Kiev and Київ as Kyiv”.”, whatever the model wrote.

#### Scenario: The 11 December case

- **WHEN** the person writes “merge Kyiv and kyiv” and the grammar finds no such values (or the model answers “Merged the spelling variants of Kyiv …”)
- **THEN** the panel shows only a text of the code: the card of the values when found, otherwise “I couldn’t find …”, a pending finding or the fixed text, never the model's claim, and no widget SQL changed

#### Scenario: An unsupported request

- **GIVEN** no column has an undecided group
- **WHEN** the person writes “remove duplicates” or “fix typos”
- **THEN** the answer is the fixed “I can’t merge values like that yet. …” text

#### Scenario: Not about values

- **WHEN** the person writes “merge these two widgets”
- **THEN** the guard acts only when the turn changed no widget; a change that the model made is shown with its own text
