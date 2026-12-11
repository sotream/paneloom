## Context

- Part 1 (`value-variants`) reads text columns in code and keeps groups of raw values per column in a per-source cache (5 minutes), served by `GET /api/v1/sources/:id/schema?variants=1` to editors and admins. Nothing from it reaches the model.
- Queries are compiled by `adapter.compile(spec, schema)`, pure and deterministic. The backend already puts the relations of the source on the schema before compiling (`dashboards-api`, “Runs, copies and document checks use the relations of the source”); rules take the same path.
- The chat has code-made messages (`propose_remove`, the fixed `SCOPED_REFUSAL` and `RENAME_HINT` texts of `chat.ts`), a `Version N` line with Undo that sends `revert` with `undoTurn`, and rows for changes. `dashboard_messages.outcome` and `dashboard_versions.reason` are `CHECK` lists in the store.
- The design system has `useTopLayer` (the Popover API placement of `Menu`), `DataNote`, `ChatOptions`, `ChatActions`.

## The designer's decisions

Source: https://github.com/sotream/paneloom/issues/1017 (the comment with the prototype) and https://github.com/sotream/paneloom/issues/1018 (the answers). Figma links are reference only.

Decision, Why and Rejected, copied from the issue:

**Decision**
- No new screen; the flow lives in the chat (as agreed). Buttons: dismissive and secondary on the left, the main action last (right), as in the app's dialogs. The main action is the `secondary` (bordered) variant, the others `ghost`.
- Merges are applied by the compiler as a `CASE` over the exact raw values (as agreed), so the SQL and Query details show them.
- **Acceptance criterion:** the chat's answer is composed from what was actually applied (the rule created, or the validator's result), never from the model's own wording. A request that creates no rule («merge Kyiv and kyiv» before this feature exists, «remove duplicates», «fix typos») gets an honest «not supported yet», not «done». Seen on 11 Dec: the chat said «Merged the spelling variants of Kyiv … counting orders from either spelling as one city»; the SQL had no `CASE`, `LOWER` or `TRIM` (`GROUP BY "city"`), the chart was unchanged, and Choices in the same turn said «City names are used as stored».
- Layout: 16 px between the last card or button row and the composer divider (the chat has none today; fix it in the ChatPanel component).
- New design-system pieces needed: an `info` icon (Lucide) and a small popover.
- The existing chat button `Remove 2 widgets` is moved to the right in the Figma frames «Remove · proposal»; the component in code should follow. Clarify options stay on the left.

**Why**
- The chat is where the person already decides; a new screen is the price of a feature most runs will not need.
- A rule in the SQL keeps «every number can be traced to the query».
- A caption under the chart grows with the number of merged values (4–5 values make a paragraph); the (i) marker keeps a visible sign without the text.
- A bulk accept of a mechanical rule (case and spaces) is honest at any size; a bulk accept of a judgement (which spelling is «the same») is not.
- Right-aligned main action: a person who confirms with the right-most button in dialogs cancels by reflex when the order is reversed.

**Rejected**
- A modal or a «clean data» screen (new surface, leaves the conversation).
- A «let the model merge» button for large files (unreviewable; AI would stop being read-only for what the number means). External cleaning tools are a docs line, not a button.
- Merge by default with Undo (breaks the 16 Nov decision).
- One Choices line per merged group (12 groups push every other decision off the screen).
- «Show all» for 12+ groups (a long list in a 340 px chat); batch actions and `Review each` instead.
- A filled primary button on every card; the main action first and left-aligned (as in the chat today).


The answers of #1018 are in the requirements: (1) the tie in `value-variants`, (2) hiding of the old line (decision 4 below), (3) quotes in a monospace chip and a note line (`value-merge-chat`, “What a finding card shows”), (4) the copy, used as written and adapted only where the issue drew nothing (marked “for review”), (5) the 12+ groups steps (“Findings of many groups”).

Earlier decisions that this change replaces: the 16 November caption under a chart (“4 spellings of Kyiv merged”) is replaced by the (i) marker; the chat's `Remove 2 widgets` button was left-aligned under the rows and is moved right (`chat-panel`, “A removal proposal”); the part 1 tie rule (first in byte order) gets the clean-spelling preference first (`value-variants`, “Value variants”).

## Answers to the designer's questions for the Engineer

1. **Share of rows affected.** The engine returns it. `variants` gets `rows`, the non-null rows read of the column (at most 100 001); `groupVariants` already sums them for `partial` (`total` in `variants.ts`) and drops the sum. The UI cannot compute it from the groups: with the cap of 50 groups the groups hold only part of the rows, and the table's row count (`quality-signals`) counts null rows and may be off the read. Share = sum of the groups' `rows` over `variants.rows`.
2. **Hiding the old model line.** Not reliably possible, so it stays below. A stored assumption is a bare string of at most 160 characters (`widget-assumptions`) with no column and no kind; the code cannot know that “City names are used as stored” is about `city` without matching words, which would hide too much or too little. Matching words is exactly the unreliable rule the designer ruled out; her fallback applies: the rule line goes first, the old line stays below it as written, not struck out. A cheap future rule (the model writing the column of an assumption) needs a prompt change and is out of scope.
3. **Where the (i) marker can sit today.** `BarChart`: yes (the category label; the marker goes outside the truncated text). `LineChart`: the legend names (HTML) yes; the end labels are SVG text, no. `DataTable`: yes in a `text` cell. `FilterOption` and the chosen-value text: yes. `KpiCard`: it has no per-value label, so the marker goes next to the title in `WidgetShell`, which needs a `marker` slot (new). Marker and popover are new design-system parts; the popover uses `useTopLayer`, so no widget clips it.
4. **Remove on a rule.** Widgets change on their next run: the compiler applies the current rules and nothing is stored in a widget or a version. A result already on screen stays until the widget runs again. Remove writes an Activity row and no dashboard version (a rule belongs to the source, not to a dashboard). Undo of a merge in the chat is different: it is a revert of the merge version and deletes the rules that version made.
5. **20 and 5.** Constants of the code (`VALUE_FINDING_COMPACT_MAX = 20`, `VALUE_FINDING_REVIEW_TOP = 5`), not settings: a setting would be a screen the plan does not have.

## Decisions

### 1. Rules are stored with the source, not in the dashboard

A rule is about a column of a source and changes every dashboard on it. It is a table `value_rules` of the store (source, table, column, name, values, actor, version, time; kind `merge` or `kept`), not a field of a widget or a version, so that a restore of an old version does not bring an old spelling back, and Remove is a source setting. A `kept` record is the decision “Keep separate” so a finding is not repeated. Limits (50 rules per column, 500 records per source, 100 values per rule of 100 characters) are proposals. The values are the person's merge decision, so they are stored; the rest of the variants read is not (`value-variants`, “Variants never reach the model”).

### 2. The compiler applies a rule as a `CASE` over the exact raw values

`Schema.valueRules` carries the active rules. Values and names are parameters, so the SQL text has no data, the injection checks stay as they are, and `Show query` shows `$n` with its values. PostgreSQL compares `= ANY($n)` on a text array; MySQL and MariaDB compare `CAST(col AS BINARY)` as part 1 groups, so a case-insensitive collation cannot merge what the person did not list. `NULL` is untouched; a join key is untouched. A value of the rule that is also its name is simply one of the values.

### 3. A finding is made by code after a turn; a pick never calls the model

A `propose_merge` message follows a turn that ended as `changes` or `message`, for the first text column that the widgets read and that has an undecided group. This is the one place the issue leaves open (when does a finding appear); the default is chosen so that the finding concerns a number the person is looking at, appears at most once per turn, and is silent for viewers and sources that cannot be read. A pick is `POST /api/v1/dashboards/:id/chat/finding`: the server validates against the stored detail, creates rules and a version of reason `merge` in one transaction, and composes the answer from the result. A request that matches no grammar goes to the model as it does today, and its text, when it asked for a merge and no rule was made, is replaced (the acceptance criterion).

### 4. Undo is the revert of a merge version

The usual `revert` with `undoTurn` to the version before, plus, for a version of reason `merge`, deleting the rules that version created, in the same transaction. This keeps “Version N + Undo, as any change”. Restoring an older version from History does not touch rules (they are not in the document). Remove in the Value rules list or Undo on a Choices row removes the rules and writes Activity, with no version.

### 5. The guard on the model's words is code

The words list in “A reply about merging is composed from what was applied” is a heuristic in code. A request with the word list and a turn that applied no rule gets the fixed text whatever the model wrote. No prompt, no tool schema, no model request changes; the evals do not apply. The cost is a false positive on a request like “merge these two widgets” when the turn changed nothing; the model's text is then replaced by the fixed text, which is honest but terse.

### 6. Part 3 is a grammar, not a model

`treat A and B as C` and a few verbs are parsed in code (English only) and checked against the data; the person confirms a card. Anything else goes to the model, and the guard covers its answer. Parsing with the model would need a prompt and an eval and would make the card depend on model wording; the designer's proposal was “parsed into the same one-group card for confirmation”, and the grammar does exactly that without the model. Other languages are a later change.

### 7. A rule's raw spellings are shown to viewers

The popover lists the spellings of a rule and their counts. `GET .../value-rules` is open to viewers who can use the source, because a viewer sees the dashboard and its marker. It returns only values that an editor merged. (Owner decision, see Open Questions.)

### 8. The example `Kyiv.` of the designer's frame 5 is not a variant

Part 1's key removes case, white space and Unicode form, not punctuation, so `Kyiv.` (a full stop) has another key and is not found. The spec uses `KYIV ` (upper case, trailing space) for the “new spelling” scenarios. If the designer wants punctuation merged, it is a change of the key in `value-variants` or a hand merge (part 3).

## Open Questions (for the owner / designer)

1. When a finding appears (decision 3): after a chat turn, for a column the dashboard's widgets read. Alternative: when the source is opened or after Replace file only.
2. Who may merge: `editor` or `admin` with access to use the source (default), as it changes every dashboard of the source. Alternative: `admin` only.
3. Viewers see raw spellings in the popover (decision 7).
4. Choices: for two or more groups `Show` and `Change` both open the Value rules list (`Change` with the first rule's `Edit name` open); rule lines go before the assumptions, other rows keep their order.
5. A group with more than 20 spellings (`more` on the group): `Merge` merges the listed 20 and the card says so; the rest stay as they are.
6. The words of the note lines for other differences, and the fixed “not supported yet” text, are proposals for the designer.
