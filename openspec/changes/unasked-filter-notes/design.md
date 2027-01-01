## Context

`run-extras.ts` counts rows only for a filter `gte 0` or `gt 0` on a summed column. Every other filter is silent. The sentence "No period is named, so all dates are covered" is written by the model: the prompt asks for it, before any row is read. The browser later shows it as it is.

## Decisions

### Designer decision (https://github.com/sotream/paneloom/issues/1305)

**Decision: a general rule, not only for VAT**
- When the filters of a widget leave out rows and the person did not ask for that filter in their own words, the widget has a note with the number of rows left out. An answer picked from our options counts as not in their own words.
- When the rows that are left cover fewer dates than the table, the note says that too: "948 of 3,044 rows with VAT are not counted · data until 31 Aug".
- Code counts the rows and dates, not the model.
- Choices does not say that all dates are covered when the filter leaves some out.

**Why**
- 14.6M reads as the sales of the whole year. The full net total for this data is 20.7M.
- The person has to see what is left out before the click, and anyone who opens the dashboard later has to see it on the widget.
- The same gap has appeared twice: returns left out on 27 Dec (#1259), and now four months of sales. A rule in the prompt did not stop it.

**Rejected**
- A note only for VAT: the next filter would be silent again.
- Only a line in Choices: it is already there and does not say how much is missing.
- Converting the amounts: the file has no tax rate.

The second decision of the issue, the answer buttons, is in `answer-coverage`.

### How code tells an asked filter from an added one

What code knows for certain: the filters of the final query, each message the person typed, the options we offered, and whether a message is one of those options.

What code cannot know: what the person meant. It can find the value of a filter in the text. It cannot prove that the text does not ask for it in other words. The model is not asked to label its own filters: that needs a prompt change, and it would be the model judging the thing it got wrong twice.

So the rule is one-sided. A filter is asked for only when its value, its column words or a time word is in the person's typed words. Everything else is unasked and gets a note. The two kinds of error are not equal:

| Case | Result | Harm |
| --- | --- | --- |
| "deals we closed", filter `won`; a request in Ukrainian, values in English; "10k" for 10000; "without VAT" for `vat_included` | Note on a filter that was asked for | The note is true, only not needed |
| "open a chart of tickets", filter `status = open`; a value that is a common word | No note on a filter that was added | Silent, as today. The filter is still in the Query tab |
| "last month" in the request, the model limits to last year | No note: the words name a time | The period row of Choices shows it |
| The person types exactly the text of an option | Counts as a pick, so a note | The note is true |
| "the same as a table", a new widget copies an asked filter | Note, as the state is kept per widget | The note is true |
| `generate` or point edit through the API after a question | No list of options is known: the request text counts as typed | A pick that holds the value has no note |

The words that name a time: a four-digit year, a month name or its three-letter form ("may" only with a capital), today, yesterday, last, past, previous, this, current, since, until, before, after, between, recent, ytd, and "<number> days|weeks|months|quarters|years". "By month" has none of them. ponytail: an English list; add a language when the app has one.

### The mark is stored on the widget

The run does not know the conversation, messages are trimmed at 500, and a dashboard can be restored or read by people who never saw the chat. So the result of the check is stored with the version, as an optional key. Alternative: read the chat at each run. Rejected: slower, and wrong once a message is gone.

Widgets saved before this change have no mark and get no note until a turn changes them. Code must not guess for them: the words may be gone.

### Counting

- Two aggregates: every filter except the unasked ones, and every filter. `QuerySpec` has no conditional count, and two small queries are cheaper than adding one.
- Several unasked filters are counted together in one note, so that the numbers of two notes are never added by a reader.
- Filters the person asked for, dashboard filters and row rules apply to both numbers. That keeps the rule of `left-out-rows-notes`.
- A dashboard filter can replace the period of a widget. The marks are therefore matched by condition in the query that ran, not by index.
- Dates are compared by first and last day. A hole in the middle (January and December stay, summer goes) is not reported. A wrong date far in the future among the dropped rows gives a true but odd "data until".

### The words of the note

The issue's example says "948 of 3,044 rows **with VAT** are not counted". Code knows the condition `vat_included = false`, not a name for the rows that fail it. The note names what stays instead, in the words of the Query tab. The number is first, so the two-line cut of #1280 never cuts it. Names for the dropped rows would have to come from the model.

### The "all dates" sentence

The model writes it as free text, so code matches the start of the sentence and hides it whenever the query has any filter. It does not wait for the run: Copy for AI and the chat have no run result. Cost: now and then a true sentence is hidden. Limit: a sentence in other words, or one that also defines the measure, still shows. Alternative: change the prompt line that asks for it. Rejected here because it moves every prompt and needs the full billed run.

### Out of scope

- The order of KPI notes and the "+1 note" button: #1280.
- Notes in the report email, and two bounds on one date column read as a period: #1306.

## Risks

- Too many notes when people write in another language than the data. If it is noisy in use, add words to the check; do not ask the model.
- Up to two more queries per widget load. They use only the time left of the run.
