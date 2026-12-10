# widget-rows-name-once: eval record

One full run shared by two merged prompt changes: `widget-rows` (#922; `generate@123` to `@130`, `repair`, `edit`) and `dashboard-name-once` (#943; `chat@125` to `@132`, `chat-repair`). The prompt ids seen in the reports: `generate@129`/`@130`, `repair@129`/`@130`, `chat@131`/`@132` (simple tier), `generate@127` (selection runs), `select@3`. Measured at `87756e8e` (main after #1001). The "before" is the second full run of `full-run2-prompt-fixes/full-*` (`548d21cf`, `generate@107` to `@110`, `chat@107`/`@108`). Only `report.json` and `report.md` are committed; `debug-raw.jsonl` and keys are not.

Settings as in `full-run2-prompt-fixes`: `--provider anthropic`, `GENERATE_ATTEMPTS=1`, `--debug-raw`, `--repeat 5`, `--execute`. `h-*` Haiku 5.5 (`claude-haiku-5-5`), `s-*` Sonnet 5.5 (`claude-sonnet-5-5`). `-s` is the simple and shop tiers (93 cases), `-n` the new tier (11 cases), `-aw` AdventureWorks (12 cases): 580 runs per model. Execute database: a throwaway PostgreSQL 16 container; AdventureWorks through `scripts/adventureworks.mjs`. No prompt text, case or check was changed for the run.

## Full run

| Model | simple (465) | new (55) | AdventureWorks (60) | Total | before (`548d21cf`) | USD |
| --- | --- | --- | --- | --- | --- | --- |
| Haiku | 463 | 54 | 60 | 577 / 580 (99.5 %) | 579 (99.8 %) | 0.339 |
| Sonnet | 463 | 55 | 57 | 575 / 580 (99.1 %) | 569 (98.1 %) | 4.880 |

Cost 5.219 USD (tokens of the reports at 0.10 / 0.50 / 0.01 for Haiku and 2 / 10 / 0.10 for Sonnet, USD per million input / output / cache-read tokens). No errored run.

`paneloom-eval compare` before to after: Haiku `erp-chat-add-work-orders` 5/5 to 4/5 and `hd-direction-open-tickets` 5/5 to 4/5 (both tolerated, one run); Sonnet `shop-eu-revenue-filter` and `shop-segment-category-matrix` 5/5 to 4/5 (tolerated) and `aw-orders-by-status-ambiguous` 0/5 to 2/5 (a gain). Sonnet `crm-filter-by-lead-name` and `crm-filter-by-source` pass 5/5 (0/5 and 4/5 before). Nothing dropped beyond the tolerance.

## Failed runs and root causes (proposals only, nothing implemented)

| Model | Case | Runs | Root cause | Proposed fix |
| --- | --- | --- | --- | --- |
| Haiku | `crm-won-amount-per-customer` | 4/5 | Model miss. Reads "customer" as a won lead and builds a DataTable per lead id and name (an unanswerable request: no customer table); the assumption says so. Same single miss as in the earlier runs (`filter-line-scope`). | Case option: accept a dashboard whose assumptions say "no customer table"; or leave, the case measures the question line. |
| Haiku | `hd-direction-open-tickets` | 4/5 | Model miss by omission: the KpiCard has no `polarity` key at all although the rule says every KpiCard carries one (`polarity_set`). Not related to the two changes. | Prompt wording "always write polarity" (needs a full run) or default a missing KpiCard polarity to `neutral` in the code. |
| Haiku | `erp-chat-add-work-orders` | 4/5 | Model miss: asked "Which date should place each open work order in its week?" (created or due) instead of adding the widget; selection was right. Case expects a change. | Case: accept a clarification whose options are date columns, or leave as a tolerated single run. |
| Sonnet | `shop-eu-revenue-filter` | 4/5 | Model miss, join shape: on both attempts a `joins` entry failed with `invalid_type` on `via`; a join without `via` already validates, so the failing value was an explicit `"via": null`; the repair fixed one join and left the other. | Fixed by `fix/join-missing-via`: `nullsOut` reads `"via": null` on a join as absent. |
| Sonnet | `shop-segment-category-matrix` | 4/5 | Same mechanism: `invalid_type` on `via` of the joins (four joins), the repair fixed one only. | As above. |
| Sonnet | `aw-orders-by-status-ambiguous` | 2/5 | Model miss: picks `salesorderheader` and says so in the selection reply, but the generated assumptions say only "orders" (the check needs `sales order` in an assumptions line); runs 1 and 3 name it and pass. 0/5 before. | Case or prompt: the choice must be in the assumptions; a prompt line "when a choice was made between two readings, name it in the assumptions" (full run) or the check also reads the title. |

Neither change is the cause of a failure: no failing answer has a wrong or repeated dashboard title or a widget-rows layout fault.

## Runs

| Folder | Content |
| --- | --- |
| `full-{h,s}-{s,n,aw}` | the six reports |
