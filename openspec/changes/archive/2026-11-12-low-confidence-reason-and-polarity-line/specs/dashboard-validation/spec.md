## ADDED Requirements

### Requirement: A low-confidence widget carries a reason

`@paneloom/catalog` SHALL export `LOW_CONFIDENCE` (0.6). A widget is low confidence when its `confidence` is strictly below `LOW_CONFIDENCE`. `validateDashboard` and `validateWidget` SHALL accept an option `requireReason`, off by default. With it on, a widget that is low confidence and has no assumptions (absent or an empty array) SHALL be invalid with the issue code `missing_assumptions`, at the path of its `assumptions`, with a message that says what to add. A `Filter` widget SHALL be exempt. The option SHALL be on for the widgets the model produces in `generate`, `repair` and for the replacement widget of `edit` and `edit-repair`, and SHALL NOT be on for a stored document, for the check of the whole dashboard in `edit`, or for the HTTP validation of a saved document. The frontend SHALL use `LOW_CONFIDENCE` and SHALL NOT mark a `Filter` as low confidence.

#### Scenario: Low confidence without a reason

- **WHEN** a model-produced widget has `confidence` 0.4 and no `assumptions`
- **THEN** validation with `requireReason` fails with `missing_assumptions`, and the widget goes through the existing repair path

#### Scenario: The boundary

- **WHEN** `confidence` is 0.6 with no assumptions, or 0.59 with one assumption
- **THEN** validation with `requireReason` succeeds

#### Scenario: A Filter is exempt

- **WHEN** a `Filter` widget has `confidence` 0.3 and no assumptions
- **THEN** validation with `requireReason` succeeds, and the frontend shows no low-confidence badge for it

#### Scenario: Stored documents stay readable

- **WHEN** a stored dashboard has a widget with `confidence` 0.3 and no assumptions
- **THEN** it validates and loads as before, and an edit of another widget leaves it valid

#### Scenario: The default is unchanged

- **WHEN** `validateDashboard` or `validateWidget` is called without `requireReason`
- **THEN** the result is the same as before this change
