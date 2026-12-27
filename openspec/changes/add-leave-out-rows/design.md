## Context

Value rules (#1017) already give the path: a stored decision per source, put on the schema by `withValueRules` wherever a query is compiled, a code-made chat message, a pick applied by code, and a version of reason `merge` whose Undo deletes the rule.

## The designer's decisions

Source: https://github.com/sotream/paneloom/issues/1264.

**Decision**
- Code finds these rows, not the model. It states a fact and never says the rows are errors.
- The widget has a data note: "3 tickets are dated after today", "4 values of 99,999 raise the averages".
- The chat offers one card per finding, in the pattern of the spelling merge card (#1017): "3 tickets are dated 5–7 Jan 2027. Leave them out?" with `Show rows`, `Keep` and `Leave out`.
- `Leave out` adds a filter to the query. The source does not change. It makes a version with Undo, and the widget keeps a note: "3 tickets dated after today left out".
- `Keep` is remembered, and the same finding is not offered again.
- Nothing is left out before the person decides.
- This is not low confidence. Low confidence means the AI is not sure how it read the request. Here the request is clear and the data is unusual.

**Why**
- The service cannot know whether a future date is a typo or a booking. The person can.
- It follows the rule we already have for dirty data: code finds, the person decides, the query changes and the source does not.

**Rejected**
- Low confidence for both cases: the person would not know whether to check the request or the file.
- Removing the rows automatically: a silent change of the number.
- Only a note: the person would have to write the filter themselves.

**Known limit** (designer): a date is "after today" only until that day comes. In February 2027 the same file shows no finding.

## Answers to the designer's questions

1. **What marks an outlier?** `unusual-rows` of slice 1.
2. **Per source or per widget?** Per source, as she suggests: every widget counts the same rows, and new widgets too.

## Engineering decisions

- A new table `row_rules`, not `value_rules`: that code treats every record that is not a merge as a kept spelling group.
- "A filter in the query" is added at compile time from the rule, not written into each widget's document. It shows in Show query.
- The rule is "after today", not the three dates seen: a fixed range would drop real January data after a Replace file.
- Reuse the version reason `merge` for Undo and History, so `dashboards-api` and the version check do not change.
- One finding per turn, spellings first; the row card comes in a turn with no spelling card.
- Base table only, as value rules: a joined table's rows are not left out.
- Note counts come from one aggregate per rule with the leave-outs taken off the schema.

## Open Questions (defaults are what the specs say)

1. "After today" moves with the calendar: in February the January tickets count again and the note goes. Options: moving (default, her known limit), or remember the dates seen.
2. `Show rows` has no drawing: a dialog with up to 20 rows and 8 columns (default), or rows inside the card.
3. Undo covers only the latest change. A later way back: a "Left-out rows" list on the source page with `Remove` (default), or none. A `Keep` cannot be taken back (as `Keep separate`).
4. After `Keep`, the widget note "3 tickets are dated after today" stays, because it is still true (default), or goes.
5. Order: spelling cards first (default), or row cards first, since they change totals more.
6. The words of the card, answers and list are proposals for the designer.
