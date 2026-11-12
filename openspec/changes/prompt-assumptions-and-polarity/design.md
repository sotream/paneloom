## Context

`assumptions` is optional, at most 6 sentences of 1 to 160 characters; "only a model writes them". `polarity` is `higher_is_better | lower_is_better | neutral` on `KpiCard` and on a `DataTable` `delta` column; without it a change is shown as neutral. The prompt lists the widget keys without either. `docs/model.md` requires a measured run for every prompt text change.

## Decisions

1. **What an assumption is.** A short sentence a person can check: how the metric is defined ("A lead counts in the month it was created"), the period ("Last 12 months, as no period was given"), what is excluded ("Trial accounts are excluded"), the direction ("Higher is better"). At most 6, no data values, no instruction to anyone. Assumption text is data to the rest of the system and never obeyed.
2. **Polarity is a claim only when the request or the column name says so.** "Churn", "latency", "refunds", "errors" read as `lower_is_better`; "revenue", "signups" as `higher_is_better`; when the model has no clear reason it sets `neutral` and writes a direction assumption. It never guesses a favourable direction to look decisive. A person's pin on `/props/polarity` still wins (the code keeps pinned fields; the prompt does not mention pins).
3. **Eval before prompt.** No case looks at these fields, so a gain cannot show. First an eval-only PR adds the checks and the tagged cases; the owner's run on it is the new baseline (per `docs/model.md`, a PR that only adds cases changes no prompt). Then the prompt PR is measured against that baseline.
4. **Checks.** `assumptions_present`: every widget of a case tagged `assumptions` has 1 to 6 assumptions, none empty, none containing a number from the seed's rows (no data leaks into notes). `polarity_set`: every `KpiCard` and every `delta` column of a case tagged `polarity` has `polarity`. `polarity_neutral_when_unclear`: in a case tagged `direction: unclear`, polarity is `neutral` and one assumption mentions direction. `polarity_not_inverted`: in a case tagged `direction: lower_is_better` (or `higher_is_better`), polarity is that value or `neutral`, never the opposite. The scripted provider answers like a good model, so it writes them too and the scripted run stays 100 %.
5. **Cases.** About 8 new cases over the three seeded datasets, tagged: clear higher (`signups`), clear lower (`churned`, `p95 latency`, `open tickets`), unclear (a metric whose direction depends on the business, such as `average deal size` or `headcount`), and a table with a delta column. Expected values come from the seed, never from a model answer. The first PR bumps no prompt version.
6. **Prompt example.** The one example in the prompt comes from a fourth domain (for instance logistics: "average delivery time" is `lower_is_better`, "orders shipped" is `higher_is_better`); no table, column or wording from the three datasets.

## Risks / Trade-offs

- Notes cost tokens: up to 6 sentences per widget. The measured `tokens` field of the report shows the real increase; the owner applies the price.
- A small model may pad with generic notes. The check on length and on data numbers limits it, and the owner reads the `compare` table.
- A wrongly confident polarity colours a change green or red. Mitigation: `neutral` is the stated default when unsure, and `polarity_not_inverted` fails an opposite value in tagged cases.

## Open questions

- Local models only (`qwen3:8b`, `gemma4` via Ollama) are available to the implementer; the gate asks for `--repeat 5` of 50+ cases, which is slow on them. The owner decides which model measures (default: the same one that produced the last committed baseline).
- Wording of the direction assumption is proposed above; the designer may reword it.
