# full-run2-prompt-fixes: eval record

The measurement of `openspec/changes/full-run2-prompt-fixes` (tasks 3.1, 3.2, 3.4 and 3.5). Three changes to the generate and chat text: P1 lists `assumptions` in the key list, P2 puts "a Filter asked for but not built" in the assumptions checklist, P3 gives the chat clarification line its wrapped form. The size bounds moved (room at most 20 500, at least 4 000 to spare). All eight tables moved. Measured at `548d21cf` (implementation `d9f73e66`; prompt ids `generate@107` to `@110`, `chat@107`/`@108`). The "before" is the second full run in `full-run-prompt-fixes/full-*` (`a63cdccc`, `generate@99` to `@102`). Only `report.json` and `report.md` are committed; `debug-raw.jsonl` and keys are not.

Settings: `--provider anthropic`, `GENERATE_ATTEMPTS=1`, `--debug-raw`; the full runs `--repeat 5`, `--execute`. `h-*` Haiku 5.5, `s-*` Sonnet 5.5. In the full runs `-s` is the simple and shop tiers (93 cases), `-n` the new tier (11 cases), `-aw` AdventureWorks (12 cases): 580 runs per model.

**Groq (task 3.3) was not run; a free Groq run is queued.** Task 3.3 stays open.

## Targeted sets (task 3.1)

Static unless noted. Budget start 86.538 USD, cap 105.

| Set | Result | Meaning |
| --- | --- | --- |
| Haiku chat, `--repeat 10`: the three target cases and the four guards | 70 / 70 | Target 9/10 met; every guard keeps its outcome; every chat clarification (40) is in the wrapped form |
| Sonnet filters, `--repeat 10`: `crm-filter-by-lead-name`, `crm-lead-name-filter-only`, `hd-filter-by-ticket-number` | 20 / 30: `crm-filter-by-lead-name` **0 / 10**, guards 10/10 each | **Target missed** |
| Sonnet probe, `--repeat 5`: `chat-add-first-message`, `crm-leads-per-month`, `infra-disk-table`, `shop-avg-customer-age-by-status` | 20 / 20 | `assumptions` inside `props` on the first attempt: 0 |
| Sonnet execute, `--repeat 10`, the 16 shop cases (both target cases and the guards) | 160 / 160 | `shop-headcount-per-manager`, `shop-customer-order-totals` 10/10 |

Cost 0.016 (Haiku) + 0.080 + 0.134 + 1.573 = 1.803 USD; running total 86.538 to 88.341.

## Full run (task 3.2)

| Model | simple (465) | new (55) | AdventureWorks (60) | Total | before (`a63cdccc`) | USD |
| --- | --- | --- | --- | --- | --- | --- |
| Haiku | 464 | 55 | 60 | 579 / 580 (99.8 %) | 575 | 0.336 |
| Sonnet | 459 | 55 | 55 | 569 / 580 (98.1 %) | 573 | 4.879 |

Full runs 5.215 USD, the whole change 7.019 USD; running total 86.538 to 93.557 (cap 105).

## Counted from `debug-raw.jsonl` (task 3.5)

| Count | Before (`a63cdccc`) | After (`548d21cf`) |
| --- | --- | --- |
| Sonnet first attempts with `assumptions` inside `props` (generate answers that parse as a dashboard) | 95 of 393 | 0 of 388 (0 in the probe too) |
| Sonnet repairs (attempt 2), with the targeted sets | 104 | 13 in the full run, 4 in the shop execute set |
| Haiku repairs, full run | 8 | 14 |
| Haiku chat clarifications in the wrapped form / all | 2 / 13 | 21 / 21 (40 / 40 in the targeted set) |
| Sonnet chat clarifications in the wrapped form / all | 0 / 20 | 19 / 19 |
| plain-form chat clarifications | 11 (Haiku), 20 (Sonnet) | 0 |
| `multiple_json` parse errors (attempts), all runs | Sonnet 3 + 2 targeted (all `crm-filter-by-lead-name`), Haiku 2 targeted (`chat-clarify-vague`) | Sonnet 2 (`crm-filter-by-source`, `hd-direction-open-tickets`), Haiku 0 |

(The change's own baseline figure was 103 of 473 and 104 repairs; the repairs match, the first-attempt count here is by generate answers that parse as a dashboard.) P1 removed `assumptions` from `props`, P3 moved every chat clarification to the wrapped form.

## Failed runs and root causes

| Model | Case | Runs | Root cause |
| --- | --- | --- | --- |
| Sonnet | `crm-filter-by-lead-name` | **0/5 full, 0/10 targeted** | Asks a question instead of building a dashboard with a Filter (`status clarification`). The design traces it to the three lines that differ between runs 1 to 3 (P1, P2, the filter-only line); Sonnet's default on this request is to ask (run 1 asked 5/5), and it was not made to build by the filter-only line alone. In run 2 the reports hold 5 `multiple_json` attempts on it (dashboard, "Wait", question); now it asks cleanly, with none. The Filter-first wording is the fix: `filter-line-build-first`. |
| Sonnet | `crm-filter-by-source` | 4/5 | One run with no measure using count (`uses_aggregation`); one `multiple_json` attempt on this case. Single run, 5/5 in the next two runs. |
| Sonnet | `aw-orders-by-status-ambiguous` | 0/5 | Built the dashboard and wrote an assumption (`status ok`, `assumptions_include`, `uses_column`) where a clarification was expected. No root cause found by these changes; it is 0/5 in this run and the next, 4/5 after that (open). |
| Haiku | `crm-won-amount-per-customer` | 4/5 | One run answered with a dashboard; as in earlier runs. See `filter-line-scope`. |

`shop-headcount-per-manager` and `shop-customer-order-totals` (the two cases P1 was made for) passed 5/5 and 10/10; `chat-clarify-vague` is 5/5 and 10/10 on Haiku.

## What it led to

P1 and P3 did what they were made for. The remaining miss, `crm-filter-by-lead-name` on Sonnet, led to the A/B of `filter-line-build-first`.

## Runs

| Folder | Content |
| --- | --- |
| `targeted-h-chat`, `targeted-s-filters`, `targeted-s-assumptions-probe`, `targeted-s-shop-execute` | step 1 |
| `full-{h,s}-{s,n,aw}` | step 2 |
