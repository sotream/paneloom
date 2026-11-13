## Context (verified in the repository)

- `runExtras` (`packages/backend/src/api/run-extras.ts`) runs at most one extra single-row aggregate for a non-empty result: `count(*)`, optionally `min` and `max` of the time column (a monthly-or-coarser line chart) and `count(<field>)` for each `sum` or `avg` field (the missing-values note). It runs inside the run's `withSource` call with the run's timeout, row limit and abort signal; a failure leaves the facts out.
- The compiler accepts `count_distinct` with a field and a filter on any column (`gt`, `lt`, `lte`, ...), but has no conditional count (`count ... FILTER`), so "rows where a field is 0 or less" needs the condition as a filter of its own query.
- The helpdesk eval seed (`packages/evals/seeds/helpdesk.sql`) has 400 ticket rows with 380 distinct `ticket_no`, and a `resolution_minutes` column with zeros and negatives; `hd-ticket-count` and `hd-avg-resolution-time` are the cases that hit them.
- Hidden columns: Settings `redactColumns` (plain names or `table.column`), the default redaction pattern (`SENSITIVE`) and the category-values denylist (`PERSONAL`) in `packages/data/src/postgres/introspect.ts`.
- The existing notes: "<missing> of <total> <table> have no <field>" (at most two fields), shown as the KPI `note` (one line) or a `DataNote` under a chart or table.

## Decisions

### 1. Shown to people only

1. The facts travel in the run result to the screen. They are not put into any prompt, are not part of `describeEgress`, are not in Copy for AI (which says no data is included), and are not audited. They are counts and a column name, never a value. No prompt text changes, so there is no eval and no billed run.

### 2. Repeated ids

2. **When.** The widget has a `count` measure with no `field` and the result is not empty. (A `count` of a field, `count_distinct`, `sum`, `avg`, `min` and `max` do not trigger it.)
3. **Which columns: id-like, conservatively, explicit forms only.** A column of the widget's table is id-like when its type is `text` or `number` and its lower-cased name is
   - exactly `id` or `uuid`, or
   - ends with `_id`, `_uuid`, `_no`, `_num` or `_number`, or
   - is `ticket_`, `order_` or `invoice_` followed by `ref`, `code`, `no` or `id`.
   The bare names `order`, `ticket` and `invoice` are **not** id signals: `order` is often a sort position (repeats are normal) and `ticket` may be a text title. Nothing else matches: `identity`, `valid`, `video`, `grid` do not. A column is **never** used when it is hidden: listed in Settings `redactColumns` (as `column`, `table.column` or `*.column`), matched by the default redaction pattern, or matched by the category-values denylist (`PERSONAL`). A column that is a dimension of the widget is skipped (grouping by it makes repeats expected). At most 3 id-like columns are checked, in schema order.
4. **What is compared.** `count(*)` and `count(distinct <column>)` for each chosen column, in the same extra aggregate as today's counts, under the widget's own filters. A column where `distinct` is lower than `rows` is a repeat; the result lists only those, in schema order. The primary key `id` normally never differs, so it adds no note.
5. **Result field `repeats`:** `[{ column, rows, distinct }]`, only the columns that differ.

### 3. Non-positive values

6. **When.** The widget has a `sum` or `avg` measure with a field (the same fields as the missing-values note) and the result is not empty. `count`, `min`, `max` do not trigger it.
7. **What is counted.** For an `avg` field, the rows where the field is 0 or less; for a `sum` field, only the rows where it is negative (zeros in a sum are harmless). Because the compiler has no conditional count, this is a second extra aggregate: `count(*)` with the widget's own filters plus one more filter on the field (`lte 0`, or `lt 0` for a sum). It checks **one field per run**, the first `avg` field in measure order, else the first `sum` field.
8. **When it runs.** Only when fewer than two data-quality notes are already known from the first extra aggregate (decision 12), so a widget that already has two notes costs no second query.
9. **Result field `nonPositive`:** `{ field, count, negativeOnly }`, present only when `count` is above 0; `negativeOnly` is true for a sum.

### 4. The extra queries

10. **At most two extra aggregates per run:** the existing one (counts, bounds and now the distinct counts) and the non-positive one of decision 7. For an empty result the only extra stays the data-bounds query of `empty-results-and-data-notes`, and no data-quality fact is computed.
11. **Same rules as today, and after the widget.** The extras run after the main query has returned, inside the run's `withSource` call with its row limit and abort signal; each gets only the time that remains of the run's timeout, and an extra that would exceed it is skipped, so a note never delays or fails the widget; neither is a separate budget unit or audit row; a failed, timed-out or rejected one leaves its facts out and never fails the run; the widget's SQL, parameters and `displaySql` in the result stay the widget's own; both are read-only.
12. **No row cap.** The counts are exact under the widget's filters and stop at the run's timeout (a timeout leaves the note out). A cap like the category values' first 10,000 rows would need a limited subquery the compiler cannot express, and would change what the note claims ("in the first 10,000 rows"). So there is no cap and no such wording.

### 5. The notes

13. Texts (English, in the frontend's `messages.ts`), with the noun the missing-values note uses (the table name, underscores as spaces):
    - repeats: `<Column as a name> repeats: <rows> rows, <distinct> distinct`, the column named as `humanField` does ("ticket_no" is "Ticket no": "Ticket no repeats: 400 rows, 380 distinct"), digits grouped;
    - avg: `<count> <noun> have a <field> of 0 or less`; sum: `<count> <noun> have a negative <field>`, the field with underscores as spaces, digits grouped ("12 tickets have a resolution minutes of 0 or less").
14. **At most 2 data-quality notes per widget, in the order missing, repeats, non-positive.** The missing-values note (up to its two fields) comes first and the list is cut to two. The partial-buckets note of a line chart is not one of these and stays as it is. A KPI card still shows one note line: the first of the list.
15. **Tests.** The id-like rule (matches and non-matches, hidden columns, a dimension, at most 3); the run on a helpdesk-shaped table (the repeats of the seed: "Ticket no repeats: 400 rows, 380 distinct"; the non-positive count of `resolution_minutes` for an `avg`, only negatives for a `sum`, nothing for `min`, `max`, `count`); the second query is skipped when two notes are known; a failing extra query leaves the fields out; an extra that would exceed the remaining run time is skipped and the widget's answer is unchanged; a clean table (the crm leads: unique id, positive amounts) shows nothing; the SQL of the result is unchanged; a hidden id-like column is never compared; the frontend notes (texts, grouping, the cap of two and the order, the KPI shows one).

## Risks / Trade-offs

- A large table makes a distinct count as slow as the widget; the run's timeout bounds it and a timeout drops only the note.
- A second query for non-positive values is paid only by a widget with an `avg` or `sum` and fewer than two notes.
- An id-like name is a guess: a column ending `_no` or `_number` could be a count or a quantity rather than an identifier, and the note would then say it repeats, which is true and harmless but noisy. The rule is deliberately limited to explicit forms and leaves out the bare names `order`, `ticket` and `invoice`.
- One non-positive field per run: a widget with two `avg` fields reports the first.

## Open questions

- None; the owner approved the two notes and the constraints.
