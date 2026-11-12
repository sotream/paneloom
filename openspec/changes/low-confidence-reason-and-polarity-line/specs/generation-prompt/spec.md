## ADDED Requirements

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
