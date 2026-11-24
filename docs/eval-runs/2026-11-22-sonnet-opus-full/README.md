# Sonnet 5.5 and Opus 5.5 on the remaining cases (22 November 2026)

Reports of full-set runs of the cases not covered by the targeted records, on main before #616 (`filter-rule-and-case-fixes`). `--repeat 5`, prompts `chat@19/20`, `generate@21`, `repair@21`. `s-*` is Sonnet, `o-*` Opus; `-t` static (63 cases), `-e` execute (6 erp and enterprise cases).

| Run | Model | Mode | Runs passed | Misses |
| --- | --- | --- | --- | --- |
| s-t | Sonnet 5.5 | static | 310 / 315 | `crm-filter-by-lead-name` 0 / 5 |
| s-e | Sonnet 5.5 | execute | 30 / 30 | none |
| o-t | Opus 5.5 | static | 304 / 315 | `hd-the-urgent-ones` 0 / 5, `crm-direction-average-deal` 0 / 5, `infra-direction-peak-cpu` 4 / 5 |
| o-e | Opus 5.5 | execute | 30 / 30 | none |

Totals: Sonnet 340 / 345, Opus 334 / 345. Cost from report tokens at the rates in `../2026-11-21-models/README.md`: Sonnet 1.43 + 0.44 USD, Opus 3.06 + 0.88 USD. `report.json` and `report.md` only; the raw debug files are not committed.
