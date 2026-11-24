# filter-rule-and-case-fixes eval record

Targeted billed run of task 5.1, run by the lead on 2026-11-22 at commit `f79230f1` (the prompt of this change; the two later commits only tighten two eval checks and do not change any prompt). All runs: `--provider anthropic`, `GENERATE_ATTEMPTS=1`, `--repeat 5`, `--debug-raw`, static mode, defaults. The raw model output (`debug-raw.jsonl`) is not committed.

Cases (11): the four failures of the Sonnet/Opus full run (`crm-filter-by-lead-name`, `hd-the-urgent-ones`, `crm-direction-average-deal`, `infra-direction-peak-cpu`), the new `hd-filter-by-ticket-number`, the guard `crm-lead-name-filter-only` (a filter-only request must still ask), the neutrality guards `infra-direction-host-count` and `crm-direction-source-table`, and the shop chat cases nearest the budget (`chat-join-replace-selected`, `chat-join-add-widget`, `chat-join-add-by-market`).

| Directory | Model | Passed runs |
| --- | --- | --- |
| `h-t/` | `claude-haiku-5-5` | 55/55 |
| `s-t/` | `claude-sonnet-5-5` | 55/55 |
| `o-t/` | `claude-opus-5-5` | 55/55 |

## Spend

Rates (Anthropic pricing reference, as in `docs/eval-runs/schema-quality-signals/README.md`): Haiku 5.5 0.10 / 0.50 / 0.01, Sonnet 5.5 2 / 10 / 0.10, Opus 5.5 4 / 20 / 0.20 USD per million input / output / cache-read tokens.

| Run | Input | Output | Cache read | USD |
| --- | ---: | ---: | ---: | ---: |
| `h-t/` | 46,855 | 36,870 | 249,715 | 0.026 |
| `s-t/` | 46,855 | 20,101 | 249,715 | 0.320 |
| `o-t/` | 46,855 | 25,963 | 249,715 | 0.757 |
| Total | | | | 1.102 |

Running total of the owner's 35 USD cap for 2026-11-22 after this run: 19.53 USD.

## Acceptance

Accepted by the owner on 2026-11-22. Every case 5/5 on every model: the reworded filter line builds when a measure is asked for and still asks for a filter-only request; the two relaxed cases pass with their stated readings; the scale-bound fix clears the `infra-direction-peak-cpu` false positive; the shop chat cases still fit at 24 500.
