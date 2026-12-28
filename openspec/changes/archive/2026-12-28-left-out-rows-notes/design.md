## Decisions

### Designer decision (https://github.com/sotream/paneloom/issues/1259)

**Decision**
1. Negative money amounts stay in a sum unless the person asks to leave them out. The rule that drops negatives stays for things that cannot be below 0 (durations, ages, counts).
2. When the AI leaves rows out, the widget says so: "54 rows with a negative amount excluded". Today the note counts negative rows after the filter, so it disappears exactly when rows were dropped.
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

This change covers rules 2, 5, 6 and the counting half of 7. Rules 1, 3, 4 and "not added" are in `keep-money-and-mixed-bases`.

### Engineering

- The description does not record who added a filter. A cleaning filter is told by its shape (`gte 0` / `gt 0` on a summed or averaged column), which is what the prompt rule writes. A person who asked for "only positive amounts" also gets the left-out note, which is true, and missing and repeat notes count before that filter. The alternative, a model-written mark on the filter, needs a schema and prompt change.
- `gte 0` also drops empty values; those are reported by the missing note, so `leftOut` counts only negatives.
- Partial-bucket dates come from the same aggregate as `missing`, so with a cleaning filter they are also read before it.
- `sum_last` gaps: one query grouped by the widget's dimensions plus the day of `dateField`, newest first, limit 10000; keep the latest day per group of result rows. Left-out counts for `sum_last` count all filtered rows, as for `sum`.
- Wording: the label is `humanColumn` in sentence case, so `amount_net` reads "amount net", not the designer's "net amount"; reordering words cannot be done generically.
- Both this change and `partial-current-period` edit `run-extras.ts` in different blocks. The `KpiCard` rule for `sum_last` uses `partialBuckets.last`, and `lastCount` if it has landed.
