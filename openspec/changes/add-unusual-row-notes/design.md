## Context

`run-extras.ts` already sends small aggregates after a widget's query and `data-notes.ts` turns the facts into notes. Both checks here are expressible as ordinary QuerySpecs (`gt`, `in`, `not_in`, `count`, `min`, `max`), so no adapter and no compiler change is needed.

## The designer's decisions

Source: https://github.com/sotream/paneloom/issues/1264. The same block covers both slices; the parts about the card and `Leave out` are built in `add-leave-out-rows`.

**Decision**
- Code finds these rows, not the model. It states a fact and never says the rows are errors.
- The widget has a data note: "3 tickets are dated after today", "4 values of 99,999 raise the averages".
- The chat offers one card per finding, in the pattern of the spelling merge card (#1017): "3 tickets are dated 5–7 Jan 2027. Leave them out?" with `Show rows`, `Keep` and `Leave out`.
- `Leave out` adds a filter to the query. The source does not change. It makes a version with Undo, and the widget keeps a note: "3 tickets dated after today excluded".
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

1. **What marks an outlier?** Her narrow start, made exact: an integer of 4 to 9 nines, held by at least 2 rows, at least 10 times the largest other value. Constants in `unusual.ts`, not settings.
2. **Per source or per widget?** Per source (slice 2). Slice 1 stores nothing.

## Engineering decisions

- "Today" is the UTC day, as the rest of the run facts are. #1258 uses the same clock; do not add a second notion of today if it lands first.
- Before a decision, a note shows on widgets that read the column. A count card with no date in its query says nothing until the rows are left out.
- Sums get the nines note too ("raise the total"): the same rows skew them.
- The comment about the duplicated order is answered with the existing repeats note on more widgets. It is not a bug against today's text (the note was specified for row counts), and removing duplicates is not part of #1264.
- No cache: a few aggregates per run, inside the time budget. ponytail: cache per source next to `signals-cache.ts` if runs get slow.

## Open Questions (defaults are what the specs say)

1. Outlier rule: a person sees no note for a single 99999 or for 9999 near real values. Options: the narrow rule (default), or 999 and single rows too.
2. Totals: "raise the total" on sum widgets (default), or averages only.
3. Repeats on totals: a person sees "Order id repeats: 117 rows, 116 distinct" on both cards (default), or only on row counts as today.
4. A "Number of tickets" card with no date in its query shows no future-date note (default), or every widget of the table checks every date column (more queries, noise from due dates).
