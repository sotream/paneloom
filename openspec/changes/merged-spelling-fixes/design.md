# Design

## Context

- Rules live in `value_rules` with the maker only; `PATCH` changes `name` and writes an audit row that does not identify the rule.
- `GET .../value-rules` already gives `actor`, so "Merged by" needs no API change.
- Bulk answer text already is the one sentence; the extra lines come from `decidedLines` (`chat/findings.ts`) and the dash from the stored row string.
- Nothing counts the dashboards that a rule affects.

## Goals / Non-Goals

Goal: items 1 to 6 of the issue. Not here: item 7 (`bar-label-decimals`), rename refusal (#1257), merge on the rules page (#1265), findings staying open (#1260), a confirmation for the chat's Undo.

## Decisions

All designer blocks are from [#1262](https://github.com/sotream/paneloom/issues/1262).

### 1. The merge row in Choices

Decision
- The actions go on a second row, under the text.
- An editor sees `Change` and `Undo`. `Show` is removed for an editor.
- `Change` with one group opens its name field, focused. With several groups it opens the Value rules list with no field open.
- A viewer sees only `Show`.

Why
- Today `Change` opens the first of five groups for editing. The person did not choose it, and nobody knows which one they want to fix.
- Every other row of Choices has `Change`, so this is the action people look for.

Rejected
- Keeping `Show` and removing `Change`: it breaks the pattern of the other rows.

### 2. The Value rules list

Decision
- A table like the other page tables, as wide as its content: Name, Spellings, actions. One row per rule.
- `Edit name` opens the field in the Name cell, with `Save` and `Cancel` in the actions cell.
- No space before the separator: "free 8,111 · Free 33", not "free 8,111 , Free 33".

Why
- Five rules take a whole screen now, and the actions are far from the name they belong to.

Rejected: none given.

### 3. The popover of a merged value

Decision
- "Merged by you", or "Merged by <name>" for everybody else. With no known author: "Merged manually".
- "Full list in Choices" only together with "and N more", when there are more than 5 spellings.

Why
- A colleague reads "Your decision" about something they did not decide.
- With 2 of 2 spellings shown, "Up to 5 shown" suggests that something is hidden.

Rejected: none given. (Context: the last line today is always "Your decision. Up to 5 shown; full list in Choices.".)

### 4. The answer in the chat

Decision
- One sentence: "Merged 5 groups in “plan”, 10 spellings in all."
- One change row in the style of the others: icon, "plan · 5 groups", then "merged" as the action word. No dash.
- The finding above it keeps only its question. The per-group lines stay for `Review each`, where each one answers a separate pick.

Why: today the same result is said in seven lines.

Rejected: none given.

### 5. A renamed value says so

Decision
- The title of the popover is "Renamed from in_app" (the most frequent spelling in the rule). The spellings and their counts stay below it. The last line is "Renamed by you" or "Renamed by <name>".
- The row in Choices says "“channel”: 6 groups merged, 1 renamed".
- The rule keeps who renamed it. Today it keeps only who made it.

Why
- A person who looks for "Mobile" in the database must be able to find that it is `in_app` there.

Rejected
- A note under the chart: a rename does not change a number, and the notes are for things that do.

### 6. Removing rules asks first

Decision
- `Remove` opens a confirm dialog. Title: Remove the rule “email”? Text: “email” and “email ” will show as separate values again. This changes 2 dashboards. Your file doesn’t change. Buttons: Cancel, Remove rule.
- `Undo` in Choices opens the same dialog. Title: Separate all 6 groups in “channel”? Button: Separate.

Why
- We leave out a confirmation when the way back is cheap, as in Restore. Here there is none, and the effect is in other dashboards too. (Today three presses of `Remove` changed every dashboard of the source; the spec's "the finding comes back" is not true for a finding that was never answered.)

Rejected
- Only an Undo after the action: it helps to go back, but does not say what will happen.

### Engineering

- "Renamed" is derived: `name` is not one of the rule's raw spellings. So renaming back to a spelling clears it, and `Edit name` on a card and "merge … as X" with a new X count too. Only the renamer is stored (`renamed_by_id`, `renamed_by_kind`, `renamed_by_label`, nullable, next free migration number). Rules renamed before the migration read "Renamed manually"; the maker is not guessed.
- `renamed` comes from the server because it empties the spellings of a hidden column.
- `dashboards` counts all dashboards of the source that read the column, hidden ones included, numbers only. Same rule and same function as `keep-finding-open` and `merge-values-on-rules-page`; whichever lands first writes it. It must include joined columns (`columnsRead` in `findings.ts` covers the base table only). Alerts and reports also use rules and are not counted.
- The chat row string stays as stored ("plan · 5 groups — merged"); the panel splits it at the last " — ". Old messages are fixed too, with no data change.
- A bulk pick marks its groups `bulk: true` in the finding's `detail` JSON; the panel draws no line for them. No migration; older findings keep their lines.
- The change row icon is Lucide `merge`, self-hosted as `MergeIcon`.
- The dialog is the existing `ConfirmDelete`. It stays open with its error line when the call fails, so the list no longer removes a row before the answer.
- The merge row keeps the badge beside the text; only the buttons move down.
- The Spellings cell lists every spelling, not 5: the popover now sends a person to a "full list", and no screen has one today.

## Risks / Trade-offs

- [`keep-finding-open` adds "The result of a pick" with the dashed row] → this change modifies it, so it merges and archives after that one.
- [`rename-refuses-existing-value` adds "Same name as another rule"] → it goes under the name in the new Name cell.
- [`merge-values-on-rules-page` adds "Merge with…" and "Undo merge"] → more buttons in the actions cell; also a migration, so take the next free number.
- [Six rows × 100 spellings] → the cell wraps; 100 is the existing cap.

## Open Questions

Answered with defaults, for the owner and designer.

- The designer says "No space before the separator" and shows "8,111 · Free": default is " · " with a space on each side, as in her example.
- "Full list in Choices": Choices lists no spellings. Default: keep her words; the Value rules table (reached from Choices) lists all.
- Choices, one renamed rule: default keeps "“channel”: 2 spellings merged as “in app”."; only rows of two or more say "r renamed" (and drop the spelling total, as in her example).
- Dialog text she did not give: Undo of several groups ("They will show as separate values again. …"), one spelling, database sources ("Your data source doesn’t change."), inactive rules. `Undo` of a single rule shows the Remove dialog.
- Dashboards the person cannot open: counted (default) or not.
