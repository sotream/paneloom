## ADDED Requirements

### Requirement: The prompts that carry the mixed-quantities rule are re-versioned

The rule of `prompt-filter-mixed-metrics` SHALL be one line of the shared system text (`sharedRules`), so it is in the system text of all six prompt kinds of both families: `generate`, `repair`, `edit`, `edit-repair`, `chat` and `chat-repair`, for a schema without a usable relation and for a schema with one. Every prompt whose bytes change SHALL have a version that no earlier build used. `promptVersions` SHALL be `{ generate: 9, repair: 9, edit: 9, "edit-repair": 9, chat: 7, "chat-repair": 7 }` and `joinPromptVersions` SHALL be `{ generate: 10, repair: 10, edit: 10, "edit-repair": 10, chat: 8, "chat-repair": 8 }`. This replaces "The prompt versions SHALL be 3" of the requirement "Filter a table that mixes quantities".

#### Scenario: Versions

- **WHEN** the prompts are built for a schema with no relation
- **THEN** the ids are `generate@9`, `repair@9`, `edit@9`, `edit-repair@9`, `chat@7` and `chat-repair@7`, and for a schema that lists a usable relation `generate@10`, `repair@10`, `edit@10`, `edit-repair@10`, `chat@8` and `chat-repair@8`

#### Scenario: The rule is in every prompt, once, in neutral words

- **WHEN** any of the twelve prompts is built
- **THEN** its system text contains the rule once, after the rule that gives the shape of a query, and the rule names no dataset, table or column of the eval data (it uses the words `kind` and `amount` and an example from a library)

#### Scenario: Retired ids

- **WHEN** a prompt is built
- **THEN** its id is never `generate@7`, `repair@7`, `edit@7`, `edit-repair@7`, `chat@5` or `chat-repair@5`, which name the first join prompts of the record `docs/eval-runs/fk-joins/first`

### Requirement: The filter value comes from what the schema lists

The rule SHALL tell the model to take the filter value from the samples or values listed in the schema for the naming column, and, when the schema lists none for that column, to use the value that matches the words of the request.

#### Scenario: Values are listed

- **WHEN** the schema block lists `values` for the naming column
- **THEN** the system text tells the model to use one of those values

#### Scenario: No values are listed

- **WHEN** the schema block lists no value for the naming column (`--no-category-values`, or a column with more than 20 distinct values)
- **THEN** the system text tells the model to use the value that matches the words of the request

### Requirement: The measured acceptance of the rule

The pull request that implements the rule SHALL NOT be merged before two measured comparisons, both with `claude-haiku-5-5` (a Haiku-class model only), effort low, `GENERATE_ATTEMPTS=1`, `--repeat 5`, a "before" on the commit of `main` the pull request branches from and an "after" on the pull request, the same case ids in each pair. The acceptance criteria, from the words of the merged proposal ("no case that drops, and the five `infra-*` cases improve"), are:

1. **No case drops** (default setting, the set below): `paneloom-eval compare <before> <after> --min-repeat 5` exits 0 by the rule of `docs/model.md` (without `--current`: that option asks for every case id of the checkout and only the non-join prompt ids, so a set of 15 cases with two shop cases cannot satisfy it; the CI job `eval-gate` uses it and is expected to fail for this subset, the owner decides) (a drop of one run at the same repeat, or a case at most 1 of 5 before, is tolerated; one re-run is allowed by that rule).
2. **The five `infra-*` cases improve** (`--no-category-values`, the five cases): the setting in which they failed in the merged text's measurement. Each of `infra-avg-cpu-by-host`, `infra-cpu-over-time`, `infra-max-memory`, `infra-disk-table` and `infra-filter-by-cluster` passes more runs after than before, and none after has fewer than 4 of 5. If a case is already at 5 of 5 before in that setting, it cannot improve and must stay at 5 of 5; the owner reads the result in the record.
3. Under the default setting the five cases are not required to gain, because they are at 5 of 5 or 4 of 5 before; the criterion there is criterion 1.

The set for criterion 1 is the five `infra-*` cases and ten others, chosen because they exercise the text the rule touches (a table that mixes quantities, filters, a request that names no quantity, chat, joins) and not as padding: `infra-three-kpis`, `infra-what-changed`, `infra-top-3-cpu-hosts`, `hd-sla-by-priority-unit`, `crm-won-amount`, `crm-ambiguous`, `chat-add-first-message`, `chat-clarify-vague`, `shop-segment-category-matrix` and `shop-orders-per-audit-kind`. The 74 other cases are not run; the rule line is the only change of their text, and the reason is recorded in the run record.

#### Scenario: The rule does not add a filter that was not asked for

- **WHEN** the request names no single quantity (`infra-what-changed`, `crm-ambiguous`) or the table has a `kind` column with no value column (`shop-orders-per-audit-kind`)
- **THEN** those cases pass as many runs after as before (a drop is judged by the rule of `docs/model.md`)

#### Scenario: The record

- **WHEN** the runs are done
- **THEN** the pull request or a follow-up commit adds `docs/eval-runs/prompt-filter-mixed-metrics/` with `before`, `after`, `nocv-before` and `nocv-after` (`report.json`, `report.md`) and the token sums, scanned for keys and paths as in `docs/eval-runs/fk-joins/README.md`
