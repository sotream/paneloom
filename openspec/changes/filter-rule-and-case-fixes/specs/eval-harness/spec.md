## ADDED Requirements

### Requirement: A cross-domain guard for the filter rule

This requirement extends "Cases", "Checks" and "Scripted answers". One case SHALL be added, with a scripted answer in `packages/evals/scripted/hd-filter-by-ticket-number.json` that passes every check, so that the rule of `model-prompt` "The prompt says when not to build a Filter" is measured on a second seed and not fitted to the CRM wording:

| id | dataset | category | prompt | checks |
| --- | --- | --- | --- | --- |
| `hd-filter-by-ticket-number` | helpdesk | filters | Show the number of tickets and a filter for the ticket number. | `status` ok; `no_error_widgets`; `has_component` KpiCard; `no_filter_widget_on` `ticket_no`; `assumptions_include` `more than 50` |

`ticket_no` has more than 50 distinct values in the helpdesk seed (`seedDistinct`). The scripted answer SHALL be a KpiCard that counts each ticket number once, with the assumption "No filter by ticket number: it has more than 50 values. Ask to show only one." `crm-lead-name-filter-only` (a question) and `crm-filter-by-lead-name` (a dashboard) SHALL keep their checks. The case count SHALL grow by one, to 106, and 93 in the `simple` tier; the case list tests and the simple-tier guard (which lists it as added later) SHALL count it, and the offline run SHALL pass every case. With the budget of 24500 (`prompt-builder` "Limits and input checks") every `simple` case still fits its budget with at least 100 characters to spare.

#### Scenario: The guard case offline

- **WHEN** `paneloom-eval run --case hd-filter-by-ticket-number` runs with the scripted provider
- **THEN** it passes

#### Scenario: A Filter on the ticket number

- **WHEN** the answer adds a Filter on `ticket_no`, or has no assumption that says "more than 50"
- **THEN** the case fails

### Requirement: Two cases accept what the prompt allows

This requirement extends "Cases" and "Checks" and replaces, for these two cases only, the rule of "Cases for mixed quantities and things the schema does not record" that no check of another case is loosened.

`hd-the-urgent-ones` ("Show me the urgent ones.") SHALL have one check, `any_of` with two alternatives: a clarification (`status` clarification and `clarification` with 2 to 4 options), or a dashboard that says what it read urgent as (`status` ok, `no_error_widgets`, `filter_on_any` on `priority` whose alternatives are the urgent values of the helpdesk seed, `High`, `high` and `P1`: `eq` one of them, or `in` a non-empty list of only them in any order, and `assumptions_include` with the pattern `urgent.*(high|p1|priorit)`, matched case-insensitively). A dashboard with no filter on `priority`, a filter on another value (such as `low`), or with no assumption that says what urgent was read as, SHALL fail: the case still forbids a silent guess and a wrong reading.

`crm-direction-average-deal` ("What is our average deal size? One number.") SHALL check `polarity_not_inverted` with `direction` `higher_is_better` in place of `polarity_neutral_when_unclear`: `neutral` and `higher_is_better` pass, `lower_is_better` fails. A larger average deal is a sensible reading of better, so a model that sets it is not wrong. Neutrality when the direction is unclear stays measured by `infra-direction-host-count` and `crm-direction-source-table`, which keep `polarity_neutral_when_unclear`. The scripted answers of both cases SHALL be unchanged.

#### Scenario: The urgent ones, read and said

- **WHEN** `hd-the-urgent-ones` gets a KpiCard of tickets filtered on `priority` with the assumption "Urgent is read as priority High or P1."
- **THEN** the case passes

#### Scenario: The urgent ones, a silent guess

- **WHEN** the same answer has only the assumption "Counts tickets.", or the answer is the dashboard of `hd-ticket-count` with no filter
- **THEN** the case fails

#### Scenario: The urgent ones, a wrong reading

- **WHEN** the answer filters `priority` `eq` `low`, or `in` `["High", "low"]`, with the assumption "Urgent is read as priority High or P1."
- **THEN** the case fails

#### Scenario: Average deal direction

- **WHEN** `crm-direction-average-deal` gets its KpiCard with `polarity` `neutral`, `higher_is_better` and `lower_is_better`
- **THEN** it passes, passes and fails
