## Decisions

### Designer decision (https://github.com/sotream/paneloom/issues/1259)

**Decision**
1. Negative money amounts stay in a sum unless the person asks to leave them out. The rule that drops negatives stays for things that cannot be below 0 (durations, ages, counts).
2. When the AI leaves rows out, the widget says so: "54 rows with a negative amount left out". Today the note counts negative rows after the filter, so it disappears exactly when rows were dropped.
3. When a column says that a measure mixes two bases (VAT included or not, two currencies), the AI asks, as it does for net and gross. If it builds anyway, the widget is low confidence and the reason is that mix.
4. A sentence never says "all invoices" when the query filters rows, in the chat or in Choices.
5. The note uses "rows" and the readable column name: "54 rows have a negative net amount", not "54 importer sales net gross have a negative amount net".
6. The data notes also work for `sum_last`. The note "9 of 3,436 rows have no MRR, $" is gone on the rebuilt "MRR by month", because `run-extras.ts` looks for gaps only in `sum` and `avg` measures. For `sum_last`, count only the gaps on the days the number uses: "2 rows on 31 Oct have no MRR, $". A gap on that day lowers the month and nothing says so.
7. Notes count before the filters the AI adds to clean the data, and a cleaning filter that removes nothing is not added. Helpdesk "average first response time by channel": the AI adds `"first_response_minutes" >= 0` on a column with no negative value; the filter drops the 186 empty rows, so the note "186 of 8,978 rows have no first response minutes" never appears. Filters the person asked for still apply to the notes.
- Also (comment): the singular, "1 row has a negative amount".

**Why**
- The AI knew about both problems and said so only in the panel. A person who forwards the number never opens it.
- A negative amount in sales is usually a return. Leaving it out inflates the total.
- Rules 2 and 3 use what we have: the data note and the low confidence state.

**Rejected**
- Leaving it to Choices: five lines of equal weight, and the two that change the number are third and fourth.
- A new badge or widget state: the existing ones cover it.
- Splitting mixed amounts automatically: the AI would decide the basis for the person.

This change covers rules 1, 3, 4 and "a cleaning filter that removes nothing is not added". The notes are in `left-out-rows-notes`, which ships first and needs no eval run.

### Engineering

- Rule 1 is also applied to averages of money, so that a total and its average agree.
- Currencies conflict with the existing line "a column that only gives the unit of one quantity is not such a column". The new wording keeps that line for fixed-factor units only.
- "Removes nothing" is left to the prompt: a code guard would have to remove the matching free-text assumption, and nothing links them. The missing note is already restored by `left-out-rows-notes`.
- "The reason is that mix": the widget shows the badge and the generic hint; the reason is the first line of Choices. A reason on the widget would need a new description field.
- Questions and chat text are model text, so rule 4 cannot be enforced by code.
- If the prompt no longer fits its bound, move the bound; do not cut wording.
