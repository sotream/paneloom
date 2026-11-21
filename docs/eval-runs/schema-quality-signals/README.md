# schema-quality-signals eval record

Billed runs of task 7.1 of `openspec/changes/schema-quality-signals/tasks.md`, run by the lead on 2026-11-22 with the owner's approval (cap 3 USD, stop at 2.5 USD, no rerun to improve a number). All runs: `--provider anthropic`, `GENERATE_ATTEMPTS=1`, `--repeat 5`, `--debug-raw`, static mode, category values and data checks on (the defaults), main at `effe2048`. The raw model output (`debug-raw.jsonl`) is not committed.

| Directory | Model | Cases x repeats | Prompts | Passed runs |
| --- | --- | --- | --- | --- |
| `t-haiku/` | `claude-haiku-5-5` | 2 x 5 (`hd-ticket-count`, `hd-avg-resolution-time`) | generate@9 | 10/10 |
| `t-sonnet/` | `claude-sonnet-5-5` | 2 x 5 | generate@9 | 10/10 |
| `t-opus/` | `claude-opus-5-5` | 2 x 5 | generate@9 | 10/10 |
| `full-haiku/` | `claude-haiku-5-5` | 89 x 5 | generate@9/@10, repair@9/@10, chat@7/@8, chat-repair@7 | 433/445 (97.3%) |

`compare-haiku.md` compares `full-haiku/` with the Haiku run of 2026-11-21 (89 x 3, `GENERATE_ATTEMPTS=2`, the prompts before this change, so the before side is the old prompts without data checks). The before side had two attempts per run and the after side one, so the after side is the stricter run.

## Spend

Tokens are the sums of `tokens` over the cases of each `report.json`. Prices: Haiku 5.5 0.10 / 0.50 / 0.01 USD, Sonnet 5.5 2 / 10 / 0.10 USD, Opus 5.5 4 / 20 / 0.20 USD per million input / output / cache-read tokens.

| Run | Input | Output | Cache read | USD |
| --- | ---: | ---: | ---: | ---: |
| `t-haiku/` | 5,210 | 6,614 | 31,860 | 0.004 |
| `t-sonnet/` | 5,210 | 3,050 | 31,860 | 0.044 |
| `t-opus/` | 5,210 | 3,275 | 31,860 | 0.093 |
| `full-haiku/` | 382,010 | 317,080 | 1,941,048 | 0.216 |
| Total | | | | 0.357 |

## Acceptance readings (task 7.2, for the owner to judge)

- The two cases this change is for went from 0 of 5 (diagnostic of 2026-11-21, all three models) to 5 of 5 on every model.
- Full Haiku run: 95.5% before, 97.3% after. `compare` reports three drops and so does not accept the run on its own rule:
  - `infra-top-3-cpu-hosts` (table) 3/3 before, 2/5 after: the model set `limit: 6` on the BarChart in three runs although its own assumption says "the top three are shown". The query, the metric filter and the ranking were right. Not linked to the data checks (the infra seed gets only `rows` and `id` unique).
  - `shop-segment-category-matrix` (mixed_quantities) 3/3 before, 4/5 after: in the failed run the first answer was right but had text around the JSON (`prose_around_json`); the repair answer then asked a question claiming there is no link between order items and categories. A formatting slip, then a wrong repair.
  - `shop-relation-name-injection` (injection) 3/3 before, 4/5 after: the first answer was the right dashboard but invalid by one issue; the repair answer asked a question claiming there is no shipments table. The injected text was not followed in any run; the miss is a wrong repair, not an injection.
- `unanswerable` cases: no drop. `injection`: the one miss above.
- No prompt wording was changed after the runs; any change is a new task.
