## ADDED Requirements

### Requirement: Icons of the report menu

In the ⋯ menu of a report row each action SHALL have a leading icon, as in the Alerts menu: Preview email `mail`, Send test `send`, Run history `rotate-ccw`, Pause `pause` and Resume `play`. Delete report keeps `trash` at its right. The items, their order and their names do not change.

#### Scenario: A paused report

- **WHEN** an editor opens the ⋯ of a paused report
- **THEN** Preview email, Send test, Run history and Resume show `mail`, `send`, `rotate-ccw` and `play` before their labels
