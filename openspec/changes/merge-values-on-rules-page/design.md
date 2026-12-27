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

### Question to Engineer: what is Undo on this page?

Answer from the code: nothing exists to reuse. `undoMerge` needs a dashboard version and a chat message, and no route creates a rule, so the client cannot rebuild one. The designer's suggestion (bring back the rules as they were) is possible with one nullable column, `value_rules.previous jsonb`: `{ name, values, absorbed: [rows], previous }`. Nesting gives multi-step Undo at no cost. Recommended and specified: a row action "Undo merge". `Remove` keeps its meaning (separate everything).

### Engineering

- The survivor is the rule the action was pressed on, so no route creates a rule and `value-rules`, "The routes of the rules", stays true.
- `previous` is set to NULL by every other change of `values` (chat add, move in `addRecords`). A rule restored by a chat Undo from `moves.deleted` has no page Undo.
- The dashboard count follows `keep-finding-open` (#1260, "A finding says which other dashboards a merge changes"): all dashboards of the source that read the column, hidden ones included, no names. One shared function for it, this card and #1262's Remove dialog. It must see joined columns; `columnsRead` of `findings.ts` covers the base table only.
- The card reuses `FindingCard` with `edit` open, inside a `Dialog`.
- The chat part expands typed values at card build time; the pick code needs no new path.

## Risks / Trade-offs

- [Migration number collides with #1262, which needs one too] → take the next free number at implementation.
- [Unmerge could pass the 50-rule limit or restore a label taken meanwhile] → refuse with `limit_reached`; the duplicate mark covers the label.

## Open Questions

- Undo shape (default: "Undo merge" row action, kept until the spellings change).
- Dashboard count with dashboards the person cannot open (default: counted, not named, as in `keep-finding-open`).
- "or merge them" on the chat card's `Edit name` too (default: no, the card has nowhere to lead).
- Card in a dialog or inline under the row (default: dialog).
