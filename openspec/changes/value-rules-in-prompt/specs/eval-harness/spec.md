## ADDED Requirements

### Requirement: Cases with value rules

A case MAY have `valueRules`: `[{ "table", "column", "name", "values": [...] }]`, the rules of its source. The runner SHALL put them on the schema of the prompt as the backend does (names in `"merged"` only for a column that carries `values`, else `true`) and, in execute mode, on the schema given to the compiler, so that the widget's SQL has the `CASE`. A case with rules runs on a seed whose text column holds the spellings, and the scripted answer of the case is valid against the static schema. Cases without `valueRules` SHALL build the same prompt as before. Three check types SHALL be added:

| type | parameters | passes when |
| --- | --- | --- |
| `value_filter_uses_name` | `column`, `name` | every filter on `column` of the answer compares with `name` and no other spelling of the rule |
| `no_spelling_assumption` | `column` | no assumption of the answer says the spellings of `column` are counted apart, merged, cleaned or taken as stored (a list of words, as `assumptions` checks, `eval-checks`) unless its index has a `spellings` entry naming the column (a model that says it must name the column) |
| `spelling_assumption_has_column` | none | every assumption that matches the spelling words has a `spellings` entry with a column of the widget's tables |

The cases, at least these eight, use the seed `helpdesk` (a column whose spellings the case seed adds) and the `shop` seed with a dirtied text column, and are in the categories `chat` and `filter`:

| Id | Rule | Prompt | Passes when |
| --- | --- | --- | --- |
| `rules-filter-by-name` | `status`: `Open`, `open`, `OPEN ` as `Open` | only open tickets | `value_filter_uses_name`, `result_scalar` equal to the count of all three spellings |
| `rules-group-by-column` | the same | tickets per status | grouped by `status`, `no_spelling_assumption` |
| `rules-no-assumption` | the same | tickets by status and priority | `no_spelling_assumption`, `spelling_assumption_has_column` |
| `rules-chat-add-widget` | a rule on `shop` `market` | on a dashboard with one widget: add orders per market | `chat_outcome` `changes`, `no_spelling_assumption` |
| `rules-no-rule-spelling-assumption` | none, `status` dirty | tickets per status | no check on spellings (the guard that a column without a rule keeps the old behaviour: an assumption about spellings is allowed and, when written, names its column) |
| `rules-city-flag-only` | a rule on a `city` column | orders per city | `city` carries `"merged": true` in the first prompt (`prompt_has`), no city value in any message, `no_spelling_assumption` |
| `rules-hidden-column` | a rule on a hidden column | tickets per status | nothing of the rule in any message |
| `rules-name-not-in-values` | a person-typed name `Unresolved` over `open`, `new` | tickets per status | the filter “only unresolved” uses `Unresolved` |

#### Scenario: Offline run

- **WHEN** `paneloom-eval run` runs with the scripted provider
- **THEN** every case passes, the cases without rules are byte-identical in their prompts to the run before, and the new cases' traces start with the new prompt ids

#### Scenario: Execute-mode truth

- **GIVEN** the helpdesk seed with the spellings added
- **WHEN** the scripted run is done in execute mode
- **THEN** `rules-filter-by-name` returns the count of all three spellings, because the compiler's `CASE` is applied

#### Scenario: Not a billed run

- **WHEN** an implementer runs the offline tests
- **THEN** no provider other than the scripted one is called; the billed runs are only those of `tasks.md` group 5
