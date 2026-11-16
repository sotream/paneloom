## ADDED Requirements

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
