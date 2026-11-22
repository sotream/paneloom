# Model comparison on the Paneloom eval (21 and 22 November 2026)

Which model to use for generation. Read the comparability section before the numbers: the runs are not one controlled experiment.

## Results

| Model | Provider | Cases x repeats | Runs passed | Pass rate | Cost (USD) | Time per run |
| --- | --- | --- | --- | --- | --- | --- |
| Haiku 5.5 | Anthropic | 89 x 3 | 255 / 267 | 95.5 % | 0.13 | 3.4 s |
| Sonnet 5.5 | Anthropic | 89 x 3 | 256 / 267 | 95.9 % | 1.32 | 2.7 s |
| Opus 5.5 | Anthropic | 89 x 3 | 251 / 267 | 94.0 % | 3.06 | 3.9 s |
| gpt-oss-20b | Groq free tier | 10 x 3 | 24 / 30 | 80.0 % | 0 | 22 s |
| qwen3.8-27b | Groq free tier | 10 x 3 | 22 / 30 | 73.3 % | 0 | 24 s |
| gpt-oss-120b | Groq free tier (slow rerun) | 10 x 3 | 18 / 30 | 60.0 % | 0 | 63 s |
| Haiku 5.5, same 10 cases | Anthropic | 10 x 3 | 30 / 30 | 100 % | 0.016 | 3.8 s |
| Sonnet 5.5, same 10 cases | Anthropic | 10 x 3 | 30 / 30 | 100 % | 0.17 | 3.1 s |
| Opus 5.5, same 10 cases | Anthropic | 10 x 3 | 30 / 30 | 100 % | 0.36 | 4.2 s |

The last three rows are the same 10 cases taken out of the three 89-case runs (`haiku-89x3`, `sonnet-89x3`, `opus-89x3`), so they are the fair comparison for the Groq rows. Time per run is the summed case duration divided by runs, as the report records it (Groq includes the wait for `OPENAI_COMPAT_MIN_INTERVAL`, 20 to 45 s between calls, so those times are mostly waiting).

### Dated rows

| Date | Model | Scope | Result |
| --- | --- | --- | --- |
| 21 Nov | Haiku / Sonnet / Opus | 89 cases x 3, `GENERATE_ATTEMPTS=2` | see above |
| 22 Nov, after the fixes (main `f3e2aeb2`) | Haiku 5.5 | `table-selection` rerun, `prompt-rules-mixed-value-and-entities`, `filter-rule-and-case-fixes` records | 100 % on all cases of those records (for example 460 / 460 static and 55 / 55 execute in `prompt-rules-mixed-value-and-entities`; `table-selection` rerun was 444 / 450 on 90 cases, the two misses fixed by later records) |
| 22 Nov | Sonnet 5.5 | 63 static cases x 5 plus 6 execute cases x 5 (`../2026-11-22-sonnet-opus-full`) | 340 / 345 (98.6 %); the only miss is `crm-filter-by-lead-name` 0 / 5 |
| 22 Nov | Opus 5.5 | same 69 cases | 334 / 345 (96.8 %); misses `hd-the-urgent-ones` 0 / 5, `crm-direction-average-deal` 0 / 5, `infra-direction-peak-cpu` 4 / 5 |
| 22 Nov | Sonnet and Opus | targeted cases in the three committed records | 100 % |

The 22 November Sonnet and Opus misses were measured before #616 (`filter-rule-and-case-fixes`), which fixed the cases and rules behind them; the committed record of #616 shows 100 % on the targeted cases. Cost of the 22 November runs from the report tokens: Sonnet 1.43 (static) + 0.44 (execute) = 1.87 USD, Opus 3.06 + 0.88 = 3.93 USD.

## Misses on the 21 November full runs

- All three models miss `infra-average-value-per-host`, `hd-avg-resolution-time` and `hd-ticket-count` (0 / 3): these are case or data problems that were later fixed, not model differences.
- Haiku also: `chat-refuse-scoped-add` 1 / 3, `chat-join-add-widget` 2 / 3.
- Sonnet also: `crm-filter-by-lead-name` 1 / 3.
- Opus also: `hd-the-urgent-ones` 0 / 3, `crm-customer-lifetime-value` 0 / 3, `crm-direction-average-deal` 2 / 3.

The three Anthropic models are within 2 points of each other. At 267 runs each, a gap under about 8 points is inside the noise of a model that is not deterministic, so none of them is better on this eval.

## How the cost is computed

From `cases[].tokens` (input, output, cache read) summed over the report, at USD per million tokens (input / output / cache read): Haiku 5.5 0.10 / 0.50 / 0.01, Sonnet 5.5 2 / 10 / 0.10, Opus 5.5 4 / 20 / 0.20. Groq free tier counts as 0. Haiku 89 x 3 used 0.23 M input, 0.18 M output, 1.02 M cache-read tokens. Hidden thinking tokens, if the provider bills them, are whatever the report's `output` holds. Prices are the ones the owner gave; check the current price.

## Comparability

- Different days and prompts. The 21 November runs used the prompts of that day (`generate@6/8`, `chat@4/6`, `repair@6/8`, see `promptVersions` in each report); the 22 November runs use `chat@19/20`, `generate@21`, `repair@21`. Numbers across the two days are not comparable.
- Repeats and attempts differ: 21 November is `--repeat 3` with `GENERATE_ATTEMPTS=2`; the 22 November records use `--repeat 5` and `GENERATE_ATTEMPTS=1`. Two attempts lift the pass rate; the case sets also grew (89, then 90 to 92 cases).
- Groq is only 10 cases x 3 runs (30 runs), through the `openai-compatible` provider with a minimum interval between calls. One run is 3.3 points; the three Groq models are not distinguishable from each other, and not from each other's repeat.
- `gpt-oss-120b` is the slow rerun (`OPENAI_COMPAT_MIN_INTERVAL` raised). It completed (30 runs) and scored below `gpt-oss-20b`; the failures are mostly `clarification` or `failed` statuses on `crm-created-in-month`, `chat-add-first-message` and `shop-customer-order-totals`, and rate limits are part of that noise.
- An earlier Groq run (`eval-groq-10x3`, model recorded as `unknown`) scored 0 / 30 because of a configuration error, not the model; it is not committed.
- Local Ollama is not in this comparison.

## Files

Each directory holds `report.json` and `report.md` (the raw debug files are not committed): `haiku-89x3`, `sonnet-89x3`, `opus-89x3`, `groq-gpt-oss-20b-10x3`, `groq-qwen3.8-27b-10x3`, `groq-gpt-oss-120b-10x3`. No key or prompt text is in a report.
