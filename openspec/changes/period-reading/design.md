## What we already know

`dataBounds` gives the data's bounds; `assumptions` and `confidence` are free text and a number; nothing says who chose a period or how an ambiguous one was read.

## Decisions

1. **The field** `periodReading: { said: text(1, 40), chose: text(1, 40) }`, optional, model-written. `said` quotes the person's words, `chose` is the reading ("2025", "Q4 2025"). The request is already sent to the model, so no new egress; no data value is sent or stored.
2. **A person's change** of the period in the Query tab drops it from that widget (the reading is no longer the model's). *Implementation note: this rule has no path today. The Query tab cannot change a period directly ("Change" only writes a note for the model), and the model's replacement widget carries its own `periodReading` or none, so no code drops the field; if a direct period edit is ever added it must drop it.*
3. **Prompt.** One bullet asks for it when the period is ambiguous (a month with no year, "last quarter") and not otherwise; the catalog description is generated from the schema. Eval cases: "February" sets it, "February 2025" does not. The eval baseline needs a run.
4. **The sentence.** In the empty state of `empty-period-state`, after the bounds: " AI read “<said>” as <chose>."

## Risks / Trade-offs

- A model may set it when the request was clear; the prompt wording and the eval check limit that, and the reason is shown only in that one state.

## Open questions

- The owner's decision to change the output contract and run a baseline.
