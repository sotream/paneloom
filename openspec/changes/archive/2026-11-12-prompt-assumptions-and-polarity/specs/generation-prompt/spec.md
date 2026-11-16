## ADDED Requirements

### Requirement: Assumptions and polarity in the prompt

The system prompt SHALL tell the model to write `assumptions` for every widget it writes: at most 6 short sentences, covering the metric definition, the period, what is excluded and the direction, with no data value and no instruction. It SHALL tell the model to set `polarity` on a `KpiCard` and on a `DataTable` `delta` column, to set `neutral` and add a direction assumption when it cannot tell whether a rise is favourable, and never to choose a favourable direction without a reason in the request or the column name. The prompt example SHALL come from a domain that no eval case uses. The prompt versions SHALL go up by one and the four prompts SHALL share the same system text.

#### Scenario: The rules are in the system text

- **WHEN** the prompts are built
- **THEN** the system text contains the assumptions rule and the polarity rule, and `generate`, `repair`, `edit` and `edit-repair` have the new version

#### Scenario: Unsure direction

- **WHEN** the request is "average deal size" and nothing says which direction is good
- **THEN** the instruction the prompt gives is `neutral` plus a direction assumption

#### Scenario: No change to validation

- **WHEN** a widget without `assumptions` or `polarity` is validated
- **THEN** the validator result is unchanged

#### Scenario: Measured before merge

- **WHEN** the change is proposed for merge
- **THEN** it carries a committed run record under `docs/eval-runs/<slug>/` that `paneloom-eval compare --min-repeat 5 --require-gain --current` accepts, and no dropped case after at most one re-run
