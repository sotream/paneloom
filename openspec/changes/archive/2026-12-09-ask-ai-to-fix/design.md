## Context

Issue #947 (https://github.com/sotream/paneloom/issues/947) by the designer; Figma `PTD-Components`: the cards 918-26040, after the click light 920-27459, dark 920-28043.

Today `canvas/index.tsx` gives an error widget the `errorAction` "Edit widget" (opens the inspector on Edit) for a column problem and for `query_too_expensive`; every other error keeps "Retry" as a `secondary` button of the shell. `widgetErrorCode` in `canvas/error-codes.ts` supplies the code and sentence.

## Decisions

### Her decisions (issue #947, "Decision / Why / Rejected")

**Context**
1. "Edit widget" on a broken widget (#883) opens Edit, but a column can't be changed there. It also does the same as the pencil above it.
2. With KPI cards at 160 px (#922), the error text and the button no longer fit.

**Decision**

**The button**
1. "Ask AI to fix" with the `sparkles` icon replaces "Edit widget" everywhere. As before, people who can't edit don't see it.
2. It selects the widget, opens Ask AI if it is collapsed, and puts a request in the field without sending it:
   - the column changed: "The “amount” column is now text. Use another column."
   - the column is missing: "The source has no “amount” column. Use another column."
   - the query is too heavy: "This query is too heavy. Use a shorter period."
3. If the field already has text, the text stays.
4. The inspector doesn't open. The icons in the widget's header stay.

**Errors in widgets**
5. The button of an error is ghost, size s, with an icon: `sparkles`, or `rotate-cw` for Retry. "Cancel query" and the buttons of empty widgets don't change.
6. The reason is always visible, up to two lines, then "…" with a tooltip.
7. A shorter reason: "“amount” is now text, not a number." It replaces "“amount” is text in the new file. This widget needs a number." and is the same for every type of source.
8. A widget 2 rows high (160 px) doesn't show the error code.

**Why**
- The chat is where a broken widget can be fixed today.
- The person can name the right column before sending.
- A ghost button takes less room, and its icon shows that it is a button.

**Rejected**
- Choosing a column in Edit: changing it by hand is planned after the MVP.
- Sending the request at once: AI could pick a wrong column.
- The reason only in a tooltip: people would have to hover to learn what is wrong.

This replaces items 13 (the text for a changed column) and 14 of #883.

### Old decisions this change replaces

- #883 item 13: "“<column>” is <received> in the new file. This widget needs <allowed>." with "in the source" for a non-CSV source. Now "“<column>” is now <received>, not <allowed>." for every source (`canvas`, MODIFIED).
- #883 item 14: "Edit widget" in place of Retry, opening the inspector on Edit. Now "Ask AI to fix" (`canvas`). The same "Edit widget" of the earlier too-heavy change in `frontend-components` and the scenario text in `source-replace` follow.

### Engineering decisions

- **Defaults where the issue is silent** (asked on the issue): with text already in the field the request is not added at all (the text stays as it is, the panel opens, focus goes to the field); the rule "no error code" applies to a widget of 2 rows or fewer; the changed-column request names the column's type now ("is now text", "is now a yes/no value") in the words of the replace dialog's types.
- **Rule by rows, not pixels.** The 160 px height comes from #922 (open PR #941, widget-rows). The spec says "`h` of 2 or less", so it holds with the row unit of today and after #922.
- **Selecting the widget reuses the click-on-body scope** of `chat-panel`, and the field fill reuses the idea-card path of `dashboard-start-screen` (open the panel, put text, focus, no send), except that existing text is kept.
- **Shell:** only the `error` footer action becomes ghost `s`; `errorAction` keeps replacing Retry. No API change, no prompt change.
