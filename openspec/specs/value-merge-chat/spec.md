# value-merge-chat Specification

## Purpose
TBD - created by archiving change value-merge-rules. Update Purpose after archive.

## Requirements

### Requirement: A finding is a chat message made by code

A finding is an assistant message of the new outcome `propose_merge` (and a pick's result the outcome `merged`; the migration extends the `outcome` check of `dashboard_messages`), made by the backend in code from the variants of the dashboard's source (`value-variants`) and the rules and kept records of `value-rules`; the groups of the finding of this requirement are found by code alone, with no model. A finding of groups that a model suggested is a separate kind (`value-synonyms`, "A suggestion is a finding that a person confirms"), made by the same code after this one found nothing to decide. After a chat turn of an `editor` or an `admin` who can edit the dashboard has ended with the outcome `changes` or `message` (never after `clarify`, `propose_remove` or a failed turn), the server SHALL look at the text columns that the dashboard's widgets read as a dimension or a filter field, in widget order, and SHALL store at most one finding for the first such column that has a group that is not decided: a group of `variants` of the column, none of whose raw values is held by a rule or by a kept record of the same group. The read is the cached one of `value-variants`; a source that cannot be read, a column with no group, and a viewer produce no finding and no error. A group is decided when all its listed values are held by one rule or by a `kept` record; a group with a value not held (a new spelling) comes back, see "A new spelling of a merged value". The text of the message SHALL be “In “<column>” I found <n> spellings of one value. Merge them?” for one group (<n> its values), and “In “<column>” I found <g> groups of spellings of one value. Merge them?” for more. The stored `detail` holds the table, the column, the groups (`name`, `values` with their rows, the share data below, a status `pending`, `merged` or `kept`) and the denominator `rows` of the variants. The finding and its picks are not part of the conversation that the model receives (see "The model never sees a finding").

#### Scenario: A finding after a turn

- **GIVEN** a bar chart of orders by `city` and the dirty cities source, and an editor whose request "sort by revenue" ended as `changes`
- **WHEN** the turn is stored
- **THEN** a second assistant message of outcome `propose_merge` follows with “In “city” I found 4 spellings of one value. Merge them?” and one group named `Kyiv`

#### Scenario: Nothing to find

- **WHEN** the same turn is run for a viewer, for a dashboard that reads no text column with a group, or for a source whose variants read fails
- **THEN** no finding is stored and the turn's answer is the same as without this feature

#### Scenario: Decided groups

- **GIVEN** the `Kyiv` group is held by a rule, and `status` has a group held by a `kept` record
- **THEN** neither is a finding

#### Scenario: A clarifying question

- **WHEN** the turn's outcome is `clarify`
- **THEN** no finding is stored after it, so that the options of the question stay under the latest answer

#### Scenario: Code findings come first

- **GIVEN** a `city` column with an undecided group of case and space spellings and, as well, a synonym that a model could suggest
- **WHEN** the turn is stored
- **THEN** the finding is the code's group, and no model request for synonyms is sent in that turn

### Requirement: What a finding card shows

A finding in the panel SHALL be a card per group (`FindingCard`, design system): a header “<n> spellings → “<name>”” with the group's `rows` (“50 rows”), one chip per spelling with its row count (at most 5 chips on the card, then “and <k> more”), and one note line. A spelling with white space at either end, a run of two or more white-space characters, a non-breaking space or other Unicode space SHALL be written in straight double quotes inside its chip, in the monospace style (`"Kyiv "`; the double space of `"New  York"` shows as a wider gap), and no `␣` glyph and no tooltip-only hint SHALL be used. The note line names the difference, in the first of these that applies to any spelling of the group (the singular for one spelling, “Some spellings …” for more): “One spelling ends with a space.”, “One spelling starts with a space.”, “One spelling has a double space.”, “One spelling has a non-breaking space.”, “One spelling uses a different Unicode form of the same letters.” (a spelling whose NFKC form differs from itself, for example the ligature `ﬁ`); and for a group that differs only in capital letters, “Spellings differ in capital letters.”. These words are proposals for the designer's review. The share line and the group lists of large sets are in "Large findings". The name is the group's `name` (`value-variants`, so a tie prefers a clean spelling). `Edit name` replaces the header's name by a field “Name shown on charts”, prefilled with the name, with `Cancel` and `Merge`, inside the card, with no dialog; the name follows the name rule of `value-rules`, an invalid name keeps `Merge` disabled and shows the error line of the field.

#### Scenario: Four spellings with a trailing space

- **GIVEN** the group `Kyiv` (5 rows), `kyiv` (3), `KYIV` (2) and `Kyiv ` (1)
- **THEN** the header reads “4 spellings → “Kyiv”” with “11 rows”, the chips read `Kyiv` 5, `kyiv` 3, `KYIV` 2 and `"Kyiv "` 1 (the last in quotes, monospace), and the note reads “One spelling ends with a space.”

#### Scenario: A double space

- **GIVEN** the group `New York`, `New  York`
- **THEN** the second chip reads `"New  York"` and the note “One spelling has a double space.”

#### Scenario: Edit name

- **WHEN** the person presses `Edit name` and types `Kyiv city`
- **THEN** the card shows the field “Name shown on charts” with `Cancel` and `Merge`, the header is unchanged until `Merge`, and `Merge` makes the rule with the name `Kyiv city`

### Requirement: Findings of many groups

The number of groups of one finding is the number of undecided groups of the column. With 1 to 3 groups the panel SHALL show one full card per group, each with its own `Keep separate`, `Edit name` and `Merge`, and, for 2 or 3, under them `Merge all <N>` (a 340 px panel shows three cards without scrolling). With 4 to 20 groups it SHALL show compact cards (header and chips, no per-group buttons), sorted by the rows that change (the rows whose spelling is not the proposed name), the largest first, the line “<k> more groups · <r> rows to change” when not all fit, and the actions `Keep separate`, `Review each`, `Merge all <N>`. With more than 20 groups it SHALL show one summary card: “<N> groups · <rows> rows · <share>%” (the sum of the groups' `rows`, and that sum over `variants.rows`, rounded to a whole percent and “<1%” below one), the three largest groups, “and <N − 3> more”, an honest line of the limit (below), and the actions `Keep separate`, `Review top 5`, `Merge all <N>`. When `variants.more` is set (the engine's cap of 50 groups) the summary says “50+ groups” and “<share>% of the rows read”, and its limit line says that the numbers are for the groups read. When `variants.partial` is set the limit line says that the column was read over its first 100 000 rows. The 20-group step and the 5 of `Review top 5` are constants of the code, not settings (`VALUE_FINDING_COMPACT_MAX = 20`, `VALUE_FINDING_REVIEW_TOP = 5`). `Merge all <N>` SHALL merge every group of the finding with its proposed name, and for a group whose values were cut by the engine (`more` on the group) only the listed values. There is no “Show all”.

#### Scenario: Three groups

- **GIVEN** a column with three groups
- **THEN** three full cards each with `Keep separate`, `Edit name`, `Merge`, and `Merge all 3` under them

#### Scenario: Twelve groups

- **GIVEN** 12 groups, 74 rows to change in the 9 that do not fit
- **THEN** compact cards without per-group buttons, “9 more groups · 74 rows to change”, and `Keep separate`, `Review each`, `Merge all 12`

#### Scenario: Forty-seven groups

- **GIVEN** 47 groups of 1 204 rows in a column of 9 262 rows read
- **THEN** one summary card “47 groups · 1,204 rows · 13%”, the three largest groups, “and 44 more”, a limit line, and `Keep separate`, `Review top 5`, `Merge all 47`

#### Scenario: The engine's cap

- **GIVEN** `variants.more` is set
- **THEN** the card says “50+ groups” and its share is of the groups read

### Requirement: Review each and Review top 5

`Review each` and `Review top 5` SHALL turn the finding into a conversation: the first group (largest first) appears as a full card; each pick of `Keep separate`, `Edit name` + `Merge` or `Merge` leaves one quiet line (“Merged 4 spellings as “Kyiv”.” or “Kept “status” spellings separate.” in `label`, `text-muted`, no card) and the next group appears under it as a full card. `Review top 5` stops after 5 groups and shows how many are left (“<k> groups left, <r> rows to change”) with `Merge the rest` and `Keep separate`. `Review each` ends with the last group. The groups' states persist in the message `detail`, so a reload shows the same line and the next card. Every pick that merges stores its own version and rules (so that Undo undoes that group only); `Keep separate` stores kept records and no version.

#### Scenario: Review top 5

- **GIVEN** 47 groups
- **WHEN** the person presses `Review top 5` and merges the first, keeps the second apart and merges the rest of the five
- **THEN** after the fifth, a line says “42 groups left, <r> rows to change” with `Merge the rest` and `Keep separate`, and four versions exist

#### Scenario: A reload

- **WHEN** the page is reloaded in the middle of a review
- **THEN** the quiet result lines and the pending card are the same

### Requirement: A pick is applied by code and the answer is composed from the result

A pick SHALL be sent as `POST /api/v1/dashboards/:id/chat/finding` `{ messageId, action, groups?, names? }` (`action`: `merge`, `keep`, `add`; `groups` default all pending; no other key). A viewer or non-editor of the dashboard is `403`; a message that is not a `propose_merge` is `400`; a decided group is `409` `finding_decided`. The server SHALL store the button's label as a user message, create rules and records and then the answer (`merged`). The model SHALL NOT be called.

#### Scenario: Merge

- **WHEN** the editor presses `Merge` on the card of the dirty cities
- **THEN** a user message “Merge” and the answer “Merged 4 spellings of “city” as “Kyiv”.” follow, with the change row “city · 4 spellings”, action “merged”, “Version 7” and Undo, and the widget on `city`, when run, shows one `Kyiv`

#### Scenario: Merge all

- **WHEN** the editor presses `Merge all 3` of a finding with three groups
- **THEN** one version and three rules are stored, and the text reads “Merged 3 groups in “status”, 8 spellings in all.”

#### Scenario: Undo

- **WHEN** the editor presses Undo on that message
- **THEN** the request is `{ toVersion: 6, undoTurn: true }`, the rule is gone, the line reads “Version 7 · Undone”, and the finding can be made again

#### Scenario: Keep separate

- **WHEN** the editor presses `Keep separate`
- **THEN** a `kept` record is stored, no version is stored, and the same group is not offered again

#### Scenario: A decided group

- **WHEN** a pick names a group that is already merged
- **THEN** the answer is `409` `finding_decided` and nothing is stored

#### Scenario: Another person merged meanwhile

- **GIVEN** the same finding is open for two editors
- **WHEN** the second presses `Merge` after the first has
- **THEN** the answer is `409` `finding_decided` and the panel shows the result line of the first

### Requirement: A new spelling of a merged value

A group of `variants` that holds all the values of one rule and others that are not held by it SHALL be a finding of one group of the new values: the card's header “<k> new spelling(s) → “<name>”” with the new values as chips, `Keep separate` and `Add to “<name>”` (action `add`: the new values join the rule, one version of reason `merge`, answer “Added <k> spelling(s) to “<name>”.”). The message text SHALL be “Your rule for “<column>” still applies. <k> new spelling(s) appeared: “<value>” (<rows> rows)” (“spellings” and the values joined by commas for more than one), and, when the latest audit row of kind `replace` of the source is newer than the rule, it SHALL begin with “You replaced the file. ”. A new spelling kept separate is recorded as `kept` for that value and is not offered again.

#### Scenario: After Replace file

- **GIVEN** a rule for `city` made before the file was replaced, and a new file in which `KYIV ` (upper case, trailing space) has 3 rows
- **WHEN** the next finding is made after a chat turn
- **THEN** the text reads “You replaced the file. Your rule for “city” still applies. 1 new spelling appeared: “KYIV ” (3 rows)”, with `Keep separate` and `Add to “Kyiv”`

#### Scenario: Add

- **WHEN** the editor presses `Add to “Kyiv”`
- **THEN** the rule holds five values, a version of reason `merge` is stored, and the answer reads “Added 1 spelling to “Kyiv”.”

### Requirement: Part 3, a merge by hand

A person's message that matches the grammar `<verb> <values> [as|into|to <name>]` SHALL be handled by code, with no model call: `verb` one of `treat`, `merge`, `combine`, `unify`, `count`, `join` (`count` and `join` are everyday words, so with them the grammar applies only when every value is in quotes), `<values>` two or more values separated by commas, `and`, `&` or `+`, each a bare phrase or in straight or curly quotes, `name` a bare phrase or quoted (default: the value with the most rows). Examples: “treat Kiev and Київ as Kyiv”, “merge Kyiv, kyiv and KYIV”. Any other phrasing goes to the model as before, and the guard of "A reply about merging" applies to its answer. The server SHALL look for the values in the text columns that a finding reads (the bounds and roles of `value-variants`, a read of the distinct raw values of each candidate column, at most 40 tables, 20 columns per table, 2 s per statement and 10 s in all, a match by exact string, then, when none, by the normalized key of `value-variants`): found in exactly one column, the answer is the same one-group card as a finding (`propose_merge` with that one group, the typed values with their rows, the name typed or the default), marked as the person's request, and nothing is merged until the person presses `Merge`; found in several columns, a clarifying question with the columns as options (“city”, “location”) after which the card follows; found in none, or the read failing, the request is not a merge by hand and goes to the model as any other message; a value found in none while others are found, “I couldn’t find “<value>”.” and no card. A merge by hand is the same rule type, kind `merge`, with the same limits, version and Undo; its Choices line is the one of a merge from a finding, and the rule is marked as a person's decision as every rule is (“You”).

#### Scenario: Kiev and Київ

- **GIVEN** `city` holds `Kiev` (4 rows), `Київ` (6) and `Kyiv` (11)
- **WHEN** the person writes “treat Kiev and Київ as Kyiv”
- **THEN** a card follows: “2 spellings → “Kyiv””, chips `Kiev` 4 and `Київ` 6, `Keep separate`, `Edit name`, `Merge`, and no rule exists until `Merge` is pressed

#### Scenario: No name

- **WHEN** the person writes “merge Lviv and lviv”
- **THEN** the card's name is the one of the two with the most rows (a tie: the clean spelling, then byte order)

#### Scenario: Not found

- **WHEN** the person writes “treat Foo and Bar as Baz” and no text column holds any of the values
- **THEN** the request goes to the model as any other message and no card and no rule are made by code

#### Scenario: Count orders by status and region

- **WHEN** the person writes “count orders by status and region”
- **THEN** the request goes to the model, since `count` starts a merge by hand only with quoted values

#### Scenario: Two columns

- **WHEN** the values are in `city` and in `ship_city`
- **THEN** a clarifying question with the options “city” and “ship_city” is shown, and the picked column gets the card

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

### Requirement: The model never sees a finding

The messages of outcome `propose_merge` and `merged`, and the person's picks, SHALL NOT be part of the conversation that `chat`, `generate` or `edit` send to the model, as the messages before a source change are not (`chat-panel`, "The model sees only the messages after a source change"). A person's message handled by the code of "Part 3, a merge by hand" SHALL NOT be sent either. The finding code of this capability changes no prompt text; what the model is told about the rules a person made is `value-rules-in-prompt` (`model-prompt`), and never a finding, a card or a pick.

#### Scenario: History for the model

- **GIVEN** a conversation with a finding, a pick and a later request
- **WHEN** the request is sent to the model
- **THEN** the messages sent hold the request and the earlier model turns, and none of the finding, the pick or their text

### Requirement: A suggestion is a finding that a person confirms

A group of values that a model suggested to be the same (`value-synonyms`, "The request for spelling synonyms") SHALL reach the person only as a finding of the outcome `propose_merge` made by the code, with the same card, the same buttons (`Merge`, `Edit name`, `Keep separate`, and `Add to “<name>”` when the group holds a rule's name) and the same pick route as the groups of code: a pick creates a rule, a version of reason `merge` (Version N and Undo), Activity and a composed answer, exactly as "A pick is applied by code and the answer is composed from the result", and nothing is created before a pick. The stored `detail` of such a finding SHALL carry `origin: "ai"` and the group; the group's `values` are the raw spellings of the column (every raw spelling of each suggested member, found by the code's variant key from the read of `value-synonyms`, so a suggested `Kyiv` brings `kyiv` and `Kyiv ` with it), never a string that the model wrote and the column does not hold. The suggested name SHALL be chosen by the code as for any group (the value with the most rows, the clean spelling first), never taken from the model's answer, and the name can be changed with `Edit name`. The card SHALL carry the note line “Suggested by AI. These may be the same place.” (for review by the designer) in place of the line about an invisible difference, so that a person can tell a judgement from a mechanical match.

A suggestion SHALL be one group per finding, never a set: it SHALL NOT be offered with `Merge all N`, `Review each`, `Review top 5` or `Merge the rest`, and a suggested group SHALL NOT be counted in the summary card of "Findings of many groups", because a bulk accept of a judgement is not honest at any size (the designer's reason, #1017). When a turn ends and several suggested groups are undecided, the one with the most rows SHALL be the finding; the next comes after the turn that follows its pick. The finding SHALL be made only by the turn rules of "A finding is a chat message made by code" (an `editor` or `admin` who can edit the dashboard, after `changes` or `message`, for a column that the dashboard's widgets read) and only when the code found no group to decide in that turn. A rule made from a suggestion SHALL be an ordinary rule (`value-rules`): the Choices line, the marker, Remove and Undo are those of any rule, and the Activity text SHALL add “(suggested by AI)”. The model SHALL NOT see the finding or the pick (`The model never sees a finding`).

#### Scenario: A suggestion becomes a card

- **GIVEN** the cached suggestion `Kyiv`, `Kiev`, `Київ` for `orders.city` and a bar chart by `city`
- **WHEN** an editor's turn ends as `changes` and the code found no group to decide
- **THEN** one finding follows with “In “city” I found 3 spellings of one value. Merge them?”, the header “3 spellings → “Kyiv””, the note “Suggested by AI. These may be the same place.”, and `Keep separate`, `Edit name`, `Merge`

#### Scenario: Nothing is merged before a pick

- **WHEN** the suggestion is shown and the person does nothing
- **THEN** no rule, no version and no change of any query exists, and the widgets still show three bars

#### Scenario: A pick makes an ordinary rule

- **WHEN** the person presses `Merge`
- **THEN** a rule of the three spellings and the name `Kyiv` exists, Choices shows ““city”: 3 spellings merged as “Kyiv”.” with the source “You”, and the Activity text ends with “(suggested by AI)”

#### Scenario: Keep separate is remembered

- **WHEN** the person presses `Keep separate`
- **THEN** a `kept` record of the group exists and the same suggestion is not made again, even when the model suggests it on a later call

#### Scenario: One at a time

- **GIVEN** three suggested groups
- **THEN** the finding holds the group with the most rows, with no `Merge all 3` and no `Review each`, and the second group is offered after the turn that follows a pick

#### Scenario: A name the column does not hold

- **GIVEN** a model answer whose member is `Kyiv, Ukraine` and the column holds no such value
- **THEN** that member is dropped; a group left with fewer than two members is no finding

#### Scenario: A viewer

- **WHEN** a viewer's turn ends
- **THEN** no suggestion is shown and no request is sent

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

### Requirement: A pick is one transaction with a version

A pick SHALL check every group against the stored detail and, in one transaction with the audit rows, create the rules and a dashboard version of reason `merge` (the document as it is, the actor the caller). `keep` stores kept records and no version. `PATCH` and `DELETE` of a rule make no version.

#### Scenario: Nothing half done

- **WHEN** a limit refuses one rule of a bulk pick
- **THEN** no rule, version or message is stored

### Requirement: The answer to a pick

The code SHALL compose the answer from what was stored: “Merged <n> spellings of “<column>” as “<name>”.”, “Merged <g> groups in “<column>”, <n> spellings in all.”, “Added <k> spelling(s) to “<name>”.” or “Kept <g> groups in “<column>” separate.”; nothing the model wrote. A merge or add SHALL have one change row: a 16 px icon, “<column> · <n> spellings” or “<column> · <g> groups”, then the action word “merged” or “added”, with no dash.

#### Scenario: Merge all five

- **WHEN** the editor presses `Merge all 5` on `plan`, 10 spellings
- **THEN** the answer is “Merged 5 groups in “plan”, 10 spellings in all.” with one row “plan · 5 groups” and the word “merged”

#### Scenario: A stored older row

- **GIVEN** a stored answer with the row “plan · 5 groups — merged”
- **THEN** it is shown in the same form, with no dash

### Requirement: The finding after a pick of several groups

Groups decided together by one pick (`Merge all <N>`, `Merge the rest`, or `Keep separate` of two or more) SHALL leave no line on the finding, which keeps its question and the lines of groups decided one at a time. A group decided by its own pick (a card, `Review each`) SHALL keep its line.

#### Scenario: Merge all

- **WHEN** `Merge all 5` is pressed and the page is reloaded
- **THEN** the finding message shows only its question

#### Scenario: Review then the rest

- **GIVEN** five groups merged one by one in `Review top 5`
- **WHEN** `Merge the rest` is pressed
- **THEN** the five lines stay and no line is added for the rest

### Requirement: Undo of a merge in the chat

Undo of the latest change, when it is a `merge` version, SHALL be the usual `revert` with `undoTurn` to the version before it; in the same transaction the server SHALL delete the rules and kept records that version created, take back what it added to a rule, and write the audit row “Value rule undone …”. The chat shows “Version N · Undone”.

#### Scenario: Undone

- **WHEN** Undo is pressed on the answer of a merge
- **THEN** the rule is gone and the finding can be made again

### Requirement: A merge by hand takes the whole merged value

When a typed value of a merge by hand is held by a rule, the card SHALL list all of that rule's spellings, so that `Merge` leaves one rule holding them all and no rule with the old name. A rule whose name is the card's name is joined as in “A merge into a name a rule has joins that rule”. The Undo of the version restores the rules as before.

#### Scenario: Two merged values

- **GIVEN** rules `email` (`email`, `Email`) and `in_app` (`in_app`, `In_app`)
- **WHEN** the person writes “merge in_app and email” and presses `Merge`
- **THEN** the card listed four spellings and the column has one rule holding them

#### Scenario: Undo restores both

- **WHEN** Undo is pressed
- **THEN** both rules are as before

### Requirement: A kept group names itself

The line of a kept group SHALL be “<name>” · <n> spellings · kept separate (“1 spelling” for one), in place of “Kept “<column>” spellings separate.” wherever one group is told.

#### Scenario: One group kept

- **WHEN** a person keeps the group “open” of 2 spellings
- **THEN** the line reads “open” · 2 spellings · kept separate

### Requirement: The chips of a merge card

Every spelling chip of a `FindingCard` SHALL have its value in the monospace style and a 1 px `border-default` border, whether or not the spelling has an invisible difference; quotes still mark only an invisible one. The card SHALL have the 8 px radius, header and spacing of the row finding card. Step 2 of the merge dialog SHALL draw its chips the same way. This replaces “in the monospace style” for quoted spellings only of “What a finding card shows”.

#### Scenario: Plain spellings

- **GIVEN** the group `free`, `Free`
- **THEN** both chips are monospace with a border and have no quotes

#### Scenario: The same chips in the dialog

- **WHEN** step 2 of “Merge with…” lists `free` with its spellings
- **THEN** its chips look as those of the card in the chat
