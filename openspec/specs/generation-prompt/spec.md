# generation-prompt Specification

## Purpose
TBD - created by archiving change prompt-assumptions-and-polarity. Update Purpose after archive.

## Requirements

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

### Requirement: Decline a request for the future

The system prompt SHALL tell the model that when the request asks to forecast, predict or project values of a period that has not happened, or anything else that the stored rows cannot contain, it SHALL NOT build a dashboard, and that where the prompt allows a question it SHALL reply with one clarification that says the data holds only what has happened and offers what it can show instead. The rule SHALL NOT apply where a question is not allowed, and SHALL NOT change the answer to a request about the past or the present. The rule SHALL name no table, column, dataset or eval case, and its example SHALL come from a domain that no eval case uses. The prompt versions SHALL go up by one, and the four prompts SHALL share the same system text.

#### Scenario: The rule is in the system text

- **WHEN** the prompts are built
- **THEN** the system text of all four prompts contains the rule and the example, and the four prompt versions are one higher than before

#### Scenario: A question is allowed

- **WHEN** the request is "how many books will be borrowed next month?" and a question is allowed
- **THEN** the instruction the prompt gives is a clarification that offers the loans per month so far, not a dashboard

#### Scenario: A question is not allowed

- **WHEN** two clarification rounds have already happened
- **THEN** the prompt tells the model to produce a dashboard, as before

#### Scenario: No change to validation

- **WHEN** a dashboard of past values is validated
- **THEN** the validator result is unchanged

#### Scenario: Measured before merge

- **WHEN** the change is proposed for merge
- **THEN** it carries a committed run record under `docs/eval-runs/<slug>/` that `paneloom-eval compare --min-repeat 5 --require-gain --current` accepts, with at most one re-run, and `crm-forecast-next-quarter` is no longer 0/5

### Requirement: The direction is not written as an assumption

The system prompt SHALL NOT tell the model to write the direction in `assumptions`, and SHALL NOT contain the sentence "Direction unclear: a rise is not marked as good or bad." or the words "and the direction" in the assumptions rule. It SHALL say that the direction is shown from `polarity`. The rules for `polarity` (a clear reason is needed for a favourable direction, `neutral` otherwise, never a direction only to look decisive) and the example from a fourth domain SHALL remain, the example without the direction assumption. The prompt versions SHALL go up by one and the four prompts SHALL share the same system text. The change SHALL follow the gate of `docs/model.md` (a committed run record, no dropped case after the one re-run, a higher overall pass rate).

#### Scenario: The text

- **WHEN** the prompts are built
- **THEN** none of the four contains the removed sentence or "and the direction", all say the direction comes from `polarity`, and the versions are one higher than before

#### Scenario: Unsure direction

- **WHEN** the request is "average deal size" and nothing says which direction is good
- **THEN** the instruction the prompt gives is `neutral` with no direction assumption

#### Scenario: The eval still reads the field

- **WHEN** `polarity_neutral_when_unclear`, `polarity_set` or `polarity_not_inverted` run
- **THEN** they read `props.polarity` or the delta column polarity, and no check reads a direction sentence

#### Scenario: Measured before merge

- **WHEN** the change is proposed for merge
- **THEN** it carries a committed run record under `docs/eval-runs/<slug>/` that `paneloom-eval compare --min-repeat 5 --require-gain --current` accepts, with at most one re-run

### Requirement: Say how an ambiguous period was read

The generation prompt SHALL ask for `periodReading` when the request names a period that can be read in more than one way (a month with no year, "last quarter") and SHALL ask for it in no other case. It SHALL say that `said` quotes the person's words, `chose` is the reading, and that no number from the data goes in either. An eval case SHALL check that "February" without a year sets it and that a stated year does not.

#### Scenario: An ambiguous month

- **WHEN** the request is "leads in February"
- **THEN** the widget carries `periodReading` with `said` "February"

#### Scenario: A stated year

- **WHEN** the request is "leads in February 2025"
- **THEN** the widget has no `periodReading`
