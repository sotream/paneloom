## What we already know

- `dataBounds` `{ column, min, max }` is on the run result of an empty widget with a period (#118): the table's own first and last date of the period's column, with no filter applied. `periodOf(query)` gives the period; `emptyTitle` and `dataCoversText` write today's state (#120).
- How the period was chosen is **not** known to the app. A widget has `assumptions` (free sentences by the model, "say so when the request names none") and `confidence`, no structured period reading. A person's change of period goes through the Query tab and leaves no mark either.

## Decisions

1. **Outside the data** means: the run is empty, the query has a period (`periodOf`), `dataBounds` has a minimum and a maximum, and the period's last day is before `min` or its first day is after `max` (compared as ISO dates, UTC days). If `dataBounds` is missing, or the period overlaps the data, the existing empty state is used: the headline would otherwise claim more than we know.
2. **The state.** Headline "This period is outside the data" (`body-strong`), subline as one paragraph in the detail style: "Data covers <min> – <max>." with day granularity ("3 Jan – 25 Mar 2026"; the year only once when both dates share it, on each when they do not: "28 Dec 2025 – 25 Mar 2026"), then, when `periodReading` is present, " AI read “<said>” as <chose>." The message is centred in the widget; the action stays in the footer ("Change period"). Today's start-aligned state is kept for every other empty result.
3. **`periodReading`** (**flagged**). Where the "AI read X as Y" reason could come from: (a) parse the free-text `assumptions` — unreliable and not worth it; (b) a new optional widget field `periodReading: { said: text(1, 40), chose: text(1, 40) }`, written by the model only when the request names a period that is ambiguous (a month without a year, "last quarter"), `said` a short quote of the person's words and `chose` the reading ("2025", "Q4 2025"). The field comes from the request and the model's reading only: nothing from the data is sent or stored, so there is no new egress of values (the request is already sent to the model). A person who changes the period in the Query tab drops `periodReading` from that widget, because the reading is no longer the model's. The recommended option is (b); the PR for the contract and the prompt waits for the owner's yes, and until then the first implementation shows the bounds only.
4. **Prompt.** One bullet in the generation prompt asks for `periodReading` in that case; the catalog description is generated from the schema, so the prop text appears there; eval cases get a check that an ambiguous month sets it and a stated year does not.
5. **Design system.** `emptyCentred` centres the title and detail in the body; with it the footer is unchanged.

## Risks / Trade-offs

- A model may set `periodReading` when the request was clear; the eval check and the prompt wording limit that, and the reason is only shown in this state.
- The date format of the subline differs from `Data covers Jan–Mar 2026` in the other empty state; they are different states.

## Open questions

- Decision 3: the field, or leave the reason out for now.
