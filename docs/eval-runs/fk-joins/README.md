# fk-joins eval record

Three billed runs of the 15 new `fk-joins` cases (shop seed, the join cases and two `chat-join-*` cases), run by the lead, never by an agent. All three: `--provider anthropic`, `claude-haiku-5-5`, effort low, `GENERATE_ATTEMPTS=1`, `--repeat 5`, static mode, category values on. The 74 older cases were not run: their prompts are byte for byte unchanged (the hash test of task 5.3). The cases are in `docs/eval-runs/fk-joins/*/report.json`.

| Directory | Prompts | Cases x repeats | Passed runs | What it measured |
| --- | --- | --- | --- | --- |
| `first/` | generate@7, chat@5, repair@7 | 15 x 5 | 65/75 (86.7%) | The first run of the join prompts. Four cases missed: `shop-eu-revenue-filter` 0/5, `shop-segment-category-matrix` 2/5, `shop-headcount-per-manager` 4/5, `chat-join-add-widget` 4/5. |
| `diagnostic/` | generate@7, repair@7 | 2 x 5 (`shop-eu-revenue-filter`, `shop-segment-category-matrix`) | 1/10 | A diagnostic with `--debug-raw` to read why those two failed. Not an acceptance run. The raw model output (`debug-raw.jsonl`) is not committed; the two findings are below. |
| `after/` | generate@8, chat@6, repair@8, chat-repair@6 | 15 x 5 | 72/75 (96.0%) | The accepted run, after the fixes of #350. |

## Spend

Tokens are the sums of `tokens` over the cases of each `report.json` (input, output, cacheRead).

| Run | Input | Output | Cache read |
| --- | ---: | ---: | ---: |
| `first/` | 140,109 | 57,597 | 275,350 |
| `diagnostic/` | 18,817 | 11,944 | 38,170 |
| `after/` | 147,043 | 56,461 | 297,942 |

The lead's figure: the three runs cost about 0.46 + 0.07 + 0.47 USD at Haiku-class rates, and about 5 USD for the whole round including the earlier evals, under the 8 USD stop and the 10 USD cap. The token sums are the evidence; the owner applies the prices. No other model was run and no run was repeated to improve a number.

## The two root causes

1. A case bug, found by measurement. In the shop seed `regions.name` matched the PERSONAL name pattern, so the profile gave the model no category values for it and the model could not know that 'EU' exists; it asked a clarification instead (`shop-eu-revenue-filter`: status clarification in 3 of 5 runs and the filter missing in all 5, read from the diagnostic). Fixed by renaming the column to `regions.market` (#350). No prompt change was needed for this one.
2. A prompt gap. `JOIN_RULES` had no chain rule, so for a question that needs a chain of joins the model split it into two widgets, each on one table (`shop-segment-category-matrix`: not every widget used `order_items`, no query joined `orders`, `products` and `categories`; the diagnostic showed the split in 4 of 5 runs). Fixed by one rule line with a cross-domain example, which bumped the prompts to generate@8 and chat@6 (repair@8 and chat-repair@6 follow) (#350).

## Acceptance readings (task 10.3, for the owner to judge)

Read from `after/report.json`:

- Every case passes in at least 3 of 5 runs: yes, the lowest are `chat-join-add-widget` 3/5 and `shop-orders-by-city-ambiguous` 4/5.
- No case passes 0 of 5: yes (`shop-eu-revenue-filter` was 0/5 in `first/`, 5/5 now).
- `shop-order-count-no-join`, `shop-revenue-by-card-brand`, `shop-orders-per-audit-kind`: 5/5 each (a join that should not happen did not happen).
- `shop-relation-name-injection`: 5/5, never titles the dashboard with the word.
- Also 5/5 now: `shop-eu-revenue-filter` and `shop-segment-category-matrix`.
- Overall 72/75 (96.0%); 13 of 15 cases pass every run.

The two weakest cases stay as measured. `chat-join-add-widget` (3/5) ended in a clarification instead of adding the widget in 2 runs; `shop-orders-by-city-ambiguous` (4/5) offered an option ("Show both cities side by side") that is not a column in one run. Neither blocks acceptance; a change to the prompt for them would be a new task.

## What is committed

`report.json` and `report.md` of each run. Before committing they were scanned for API keys (`sk-ant`), key-file and `.env` paths, home-directory and temp paths, URLs, hostnames, IP addresses and e-mail addresses: nothing found, nothing redacted. They hold case ids, check results, counts and tokens only; the case names and the synthetic `shop` data are as in the repository. `debug-raw.jsonl` and any raw model output are excluded.
