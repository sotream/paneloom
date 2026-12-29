## Context

Rules are made only by a chat pick; its Undo is a revert of the dashboard version, which deletes the rules of that version and restores moved spellings from the chat message. The Value rules page has no dashboard, so it has neither.

## Goals / Non-Goals

**Goals:** a deliberate merge from the page, one rule as the result, a way back.
**Non-Goals:** the points of #1262 (table layout, popover, confirm on Remove, chat texts); merging two values when neither has a rule (the chat does that).

## Decisions

### Designer ([#1265](https://github.com/sotream/paneloom/issues/1265))

**Decision**
- Each rule gets the action "Merge with…". The person picks another value of the same column.
- The next step is the finding card we have in the chat: both values with their row counts, the name shown on charts, `Cancel` and `Merge`. It also says how many dashboards change.
- The refusal in the name field leads there: "“email” is already a value here. Choose another name, or merge them."
- The result is one rule that holds all the spellings, never two rules with one name.

**Why**
- A merge changes numbers, so it needs its own step, where the person sees what will be counted together.

**Rejected**
- "Merge anyway" in the rename field: it makes a merge out of a rename.

### Her answers to the first draft

[Comment](https://github.com/sotream/paneloom/issues/1265), 2026-12-27.

**Decision**
- "Merge with…" opens a dialog.
- "Undo merge" is an action on the row, and it stays until the spellings change.
- The other defaults are fine.
- Wait for her design before building the look of the dialog and the row. The API and `previous` do not depend on it.

**Why**
- A merge changes numbers on other dashboards too, so it needs its own step. A card that opens inside a table would push the other rows away.

**Rejected**
- The card inline under the row.

### Her design (replaces "the finding card we have in the chat" and "another value" above)

[Comment](https://github.com/sotream/paneloom/issues/1265), 2026-12-27. Figma, PTD-Components, page "Settings & access", light (dark right below each): list 1106:24925, row menu 1107:4636, step 1 1107:4877, step 2 1107:5054, after the merge 1107:5226, name already taken 1107:5477.

**Decision**
- The row keeps one visible action, `Edit name`. The rest goes to the ⋯ menu of the row: `Merge with…`, a divider, `Remove rule` (danger). This changes point 2 of #1262, where `Remove` was visible.
- Dialog, 440 px, two steps:
  1. "Merge “in_app” with…": a search field, focused, and the other values of the column as `FilterOption` rows with a checkbox and the row count, largest first. The person can pick several. A search keeps what is picked. Footer: "2 selected" on the left, `Cancel` and `Continue` on the right. `Continue` is disabled while nothing is picked.
  2. "Merge 3 values?", or "Merge “in_app” and “email”?" for two: every value with its spellings and counts, largest first, the field "Name shown on charts" with the name of the largest one, then "6,939 rows will count as one value. The numbers will change in 2 dashboards. Your file stays as it is." Footer: `Back` on the left, `Cancel` and `Merge` on the right. `Back` keeps the picks. When the values don’t fit the window, their list scrolls and the field and the footer stay.
- A refused name shows the message under the row. "merge them" opens step 2 with that value.
- After `Merge` there is one row, and it shows what was merged. The first line has the spellings of the largest value. Every other value has its own line: "Merged with in_app 1,343 · “in_app ” 6".
- Such a row has a second visible button, `Undo merge`, before `Edit name`. It undoes the latest merge as a whole: values merged together come apart together. The "Merged with" lines and the button are there as long as the merge can be undone.
- For the API: `with` of the merge route becomes a list, so that several values are one merge and one Undo.

**Why**
- Four text actions in every row would be louder than the rules themselves.
- A value can have eight spellings. A wrong merge must be easy to see among them, and easy to take back.
- One city can be there as Kyiv, Kiev, Київ and Киев. One value at a time would mean the same dialog three times.
- Two steps: first which values, then what it will change. The number of rows is known only after the first.

**Rejected**
- One long form with both steps: half of it stays empty until a value is picked.
- Checkboxes in the Value rules table: a value with one spelling has no rule, so it is not in that table.
- `Undo merge` in the ⋯ menu: nothing would show that the merge can be undone.
- A "Merged" badge: every rule merges spellings, so it would say nothing.

### Question to Engineer: what is Undo on this page?

Answer from the code: nothing exists to reuse. `undoMerge` needs a dashboard version and a chat message, and no route creates a rule, so the client cannot rebuild one. Her suggestion (bring back the rules as they were) needs one nullable column, `value_rules.previous jsonb`: `{ name, values, absorbed: [rows], raw: [strings], previous }`. `absorbed` and `raw` are what one request added. Nesting gives multi-step Undo at no cost. `Remove rule` keeps its meaning (separate everything).

### Engineering

- The survivor is the rule the action was pressed on, so no route creates a rule and `value-rules`, "The routes of the rules", stays true. The prefilled name is that of the largest value, which may not be the survivor.
- `merged` of the rules list is read from the `previous` chain: the innermost `values`, plus every `absorbed` rule and `raw` string. All undoable levels are listed, and `Undo merge` takes off the latest.
- `previous` is set to NULL by every other change of `values` (chat add, move in `addRecords`). A rule restored by a chat Undo from `moves.deleted` has no page Undo.
- The dashboard count is all dashboards of the source that read the column, hidden ones included, no names. Extend `dashboardsReading` of `keep-finding-open` (it excludes one dashboard; make that optional). It must see joined columns. Shared with #1262's dialog.
- Both dialog steps are new; the chat's `FindingCard` is not reused (her design lists values, not one card).
- "database" for a database source, and no dashboard sentence at 0, are taken from #1264 and #1262.
- This change needs the table and ⋯ menu of `merged-spelling-fixes`; build that first.
- The chat part expands typed values at card build time; the pick code needs no new path.

## Risks / Trade-offs

- [Migration number collides with #1262, which needs one too] → take the next free number at implementation.
- [Unmerge could pass the 50-rule limit or restore a label taken meanwhile] → refuse with `limit_reached`; the duplicate mark covers the label.

## Open Questions

- "or merge them" on the chat card's `Edit name` too (default: no, the card has nowhere to lead).
- After two merges in turn: "Merged with" lines for both (default), or only for the latest.
- Figma not read: how a value looks in step 2 (name line, spelling chips or text), row height and dividers in both steps, place of "Merged with" lines and their colour, the ⋯ button, the refusal line's width and colour, the empty search state, the narrow window.

## Mockup pass

- A ghost button may have no icon where the mockup draws none (mockup, owner 29 Dec).
