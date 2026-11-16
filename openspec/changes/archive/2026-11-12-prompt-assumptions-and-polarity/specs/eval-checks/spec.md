## ADDED Requirements

### Requirement: Checks for assumptions and polarity

The eval harness SHALL support case tags `assumptions`, `polarity` and `direction` (`unclear`, `higher_is_better` or `lower_is_better`), and the checks `assumptions_present`, `polarity_set`, `polarity_neutral_when_unclear` and `polarity_not_inverted`. `assumptions_present` SHALL fail a widget of a tagged case with no assumption, an empty one, more than 6, or one that contains a number found in the seed's rows. `polarity_set` SHALL fail a `KpiCard` or `delta` column without `polarity`. `polarity_neutral_when_unclear` SHALL fail unless `polarity` is `neutral` and one assumption mentions the direction. `polarity_not_inverted` SHALL fail the opposite of the tagged direction. Cases without a tag SHALL be checked exactly as before, and the scripted provider SHALL pass the new cases.

#### Scenario: Missing notes

- **WHEN** a tagged case's widget has no `assumptions`
- **THEN** the case fails with `assumptions_present`

#### Scenario: Unclear direction answered with a direction

- **WHEN** a case tagged `direction: unclear` gets `polarity: "higher_is_better"`
- **THEN** it fails with `polarity_neutral_when_unclear`

#### Scenario: Inverted direction

- **WHEN** a case tagged `lower_is_better` gets `higher_is_better`
- **THEN** it fails with `polarity_not_inverted`

#### Scenario: Old cases unchanged

- **WHEN** a case has no new tag
- **THEN** its result is the same as before this change

### Requirement: New cases

The case set SHALL gain about 8 cases carrying the new tags over the three seeded datasets (clear higher, clear lower, unclear direction, and a table with a delta column). Expected values SHALL come from a query on the seed. Adding them SHALL change no prompt and no prompt version.

#### Scenario: Scripted run

- **WHEN** the scripted run executes the whole set
- **THEN** every case passes
