# chat-panel eval run

- `before`: copied from `docs/eval-runs/filter-value-limit-rule/after` (generate@6, repair@6, claude-haiku-5-5, 63 cases, repeat 5). The generate and repair prompts are byte-identical on this branch, so it is the baseline without a second billed run.
- `after`: this branch at `57d1b49` (chat@4 added, generate@6 and repair@6 unchanged), claude-haiku-5-5, 74 cases, repeat 5, `GENERATE_ATTEMPTS=1`.
- `compare.md`: no blocking drop on the 63 common cases (4 tolerated one-run drops), all 11 new `chat-*` cases at 5 of 5.
