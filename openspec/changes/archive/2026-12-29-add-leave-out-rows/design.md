## Context

Value rules (#1017) already give the path: a stored decision per source, put on the schema by `withValueRules` wherever a query is compiled, a code-made chat message, a pick applied by code, and a version of reason `merge` whose Undo deletes the rule.

## The designer's decisions

Source: https://github.com/sotream/paneloom/issues/1264.

Words updated to her later "Exclude" (block of the design below).

**Decision**
- Code finds these rows, not the model. It states a fact and never says the rows are errors.
- The widget has a data note: "3 tickets are dated after today", "4 values of 99,999 raise the averages".
- The chat offers one card per finding, in the pattern of the spelling merge card (#1017): "3 tickets are dated 5–7 Jan 2027. Exclude them?" with `Show rows`, `Keep` and `Exclude`.
- `Exclude` adds a filter to the query. The source does not change. It makes a version with Undo, and the widget keeps a note: "3 tickets dated after today excluded".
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

Source for the two blocks below: her comments of 2026-12-27 on https://github.com/sotream/paneloom/issues/1264.

**Decision** (answers to the first draft)
- `Show rows` opens a dialog: up to 20 rows and 8 columns. The column the finding is about is always among them.
- The list of left-out rows on the source page: yes. It is the only way back after a later change.
- After `Keep` the note on the widget stays.
- The other defaults are fine.
- Wait for her design before building the look of the dialog, the card and the list. The rules, the query and the API do not depend on it.

**Why**
- 20 rows of a table do not fit the width of the chat.
- `Keep` means "count these rows", not "stop telling people about them".

**Rejected**
- Rows inside the chat card: too narrow for a table.
- Hiding the note after `Keep`: another person would not know about these rows.

**Decision** (design ready; Figma, PTD-Components, page "Dashboard & Ask AI": light 1106:20336, dark 1107:27378; the list on page "Settings & access", light 1106:24925, dark right below)
- Words: `Exclude` replaces `Leave out` everywhere a person reads it: "Exclude them?", "Excluded 3 tickets dated after today.", the note "3 tickets dated after today excluded", and the Activity texts. The same for the notes of #1259: "54 rows with a negative amount excluded". Names in the code and the API can stay.
- Card: the question, then a card in the look of the spelling merge. Header: "After today" or the value, and "3 of 8,978 rows". Text: "Excluding them changes the numbers in this dashboard and 1 other. The rows stay in your file, so you can include them again." With no other dashboard: "… the numbers in this dashboard." For a value, "They raise the averages." or "They raise the total." comes first.
- `Show rows` dialog, 1040 px: title "3 tickets dated after today". The column of the finding comes first, on `surface-sunken` and in `body-strong`, then up to 7 more columns in the order of the file. Under the table: "All 3 rows. Values as in the file." or "First 20 of 164 rows. Values as in the file."
- For a database source, "database" stands instead of "file" in all these texts.
- The dialog has `Keep` and `Exclude` in its footer. They do the same as on the card and close the dialog. Close, Esc and the scrim change nothing.
- In a narrow window the table scrolls sideways and the first column stays.
- "Excluded rows" is a table like the other page tables: Column, Excluded, Rows, Excluded by, and the action `Include again` instead of `Remove`. It asks first, as `Remove` of a value rule does. Title: Include 3 tickets dated after today again? Text: The numbers will change in 2 dashboards. Your file stays as it is. Buttons: Cancel, Include again.

**Why**
- "Leave out" is a phrasal verb, and I did not understand it myself. "Exclude" is one familiar word.
- "Your file doesn’t change. This also changes 1 other dashboard." did not say what changes. It is the numbers.
- The person decides while looking at the rows, so the buttons belong there too.
- "Remove" next to rows reads as "delete these rows".

**Rejected**
- "Don’t count": in a dashboard "count" is also a kind of number.
- Marking the rows in a warning colour: we don’t say that they are wrong.
- Formatted dates and numbers in the dialog: the person compares them with the file.

The #1259 note is built by `left-out-rows-notes` and is not changed here.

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
- API and code names (`leave_out`, `leaveOuts`, `leftOut`, capability `leave-out-chat`) stay, as she allows.
- `others` and `dashboards` count by table, not column: the rule drops rows from every query of the table. Count as `dashboardsReading` of `keep-finding-open` does, matching the table.
- The card is a new variant of `FindingCard` (two header texts, a sentence, no chips). The sticky first column is CSS in the dialog; `DataTable` is reused.

## Open Questions (defaults are what the specs say)

1. "After today" moves with the calendar: in February the January tickets count again and the note goes. Options: moving (default, her known limit), or remember the dates seen.
2. Order: spelling cards first (default), or row cards first, since they change totals more. A `Keep` cannot be taken back (as `Keep separate`).
3. Activity after `Include again`: "Rows included again by “<column>” (<source>)" (default), or "Row rule removed in …". She did not give the text.
4. Texts she did not give: the value dialog's title ("4 tickets with first response minutes of 99,999"), the Include again title for a value, one row ("Exclude it?", "it"), "2 others".
5. Figma not read: what the "Excluded" cell says ("Dated after today" / "99,999" is the default), what "Rows" and "Excluded by" hold ("You" or the name), card spacing and header layout, where the value stands in the header, dialog height and table styling, narrow layout.

## Mockup pass

- Excluded rows 772 px, ghost "Include again", dialog footer Keep secondary / Exclude primary, change line, KPI note on its own line (mockup, owner 29 Dec).
