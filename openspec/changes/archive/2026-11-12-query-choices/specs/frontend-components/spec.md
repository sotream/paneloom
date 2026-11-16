## ADDED Requirements

### Requirement: A ChoiceSource badge

The design system SHALL provide `ChoiceSource` with `who` (`ai` or `you`) and an optional `label`. It SHALL render a badge whose text is `label` when given, otherwise "AI" or "You"; `you` SHALL also draw a filled pin icon marked `aria-hidden`. It SHALL have no role and no `aria-label` of its own, its text being its accessible text. Its colours and sizes SHALL be token variables, the text SHALL meet 4.5:1 against its fill in light and dark, and a long label SHALL truncate with an ellipsis while the full text stays in its `title`.

#### Scenario: The two sources

- **WHEN** `who` is `ai` and then `you`
- **THEN** the first shows "AI" without an icon and the second shows a filled pin and "You"

#### Scenario: A custom label

- **WHEN** `who` is `you` and `label` is "Set by Ana"
- **THEN** the text is "Set by Ana" and the icon is still shown

#### Scenario: A long label

- **WHEN** the label is longer than the badge can show
- **THEN** it is cut with an ellipsis and the full text is in the `title`
