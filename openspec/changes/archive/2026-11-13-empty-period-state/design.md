## What we already know

- `dataBounds` `{ column, min, max }` is on the run result of an empty widget with a period (#118): the table's own first and last date of the period's column, with no filter applied. `periodOf(query)` gives the period; `emptyTitle` and `dataCoversText` write today's state (#120).
- How the period was chosen is **not** known to the app. A widget has `assumptions` (free sentences by the model, "say so when the request names none") and `confidence`, no structured period reading. A person's change of period goes through the Query tab and leaves no mark either.

## Decisions

1. **Outside the data** means: the run is empty, the query has a period (`periodOf`), `dataBounds` has a minimum and a maximum, and the period's last day is before `min` or its first day is after `max` (compared as ISO dates, UTC days). If `dataBounds` is missing, or the period overlaps the data, the existing empty state is used: the headline would otherwise claim more than we know.
2. **The state.** Headline "This period is outside the data" (`body-strong`), subline as one paragraph in the detail style: "Data covers <min> – <max>." with day granularity ("3 Jan – 25 Mar 2026"; the year only once when both dates share it, on each when they do not: "28 Dec 2025 – 25 Mar 2026") The message is centred in the widget; the action stays in the footer ("Change period"). Today's start-aligned state is kept for every other empty result.
3. **Design system.** `emptyCentred` centres the title and detail in the body; the footer is unchanged.

## Risks / Trade-offs

- The date format of the subline differs from `Data covers Jan–Mar 2026` in the other empty state; they are different states.

## Open questions

- None. The reason ("AI read “February” as 2025.") is the change `period-reading`.
