## MODIFIED Requirements

### Requirement: Table toggle in the header

`WidgetShell` SHALL accept `tableToggle` `{ pressed, onClick, label }`. When given, the header actions SHALL show an icon button (a neutral table glyph, provisional) between Show query and Edit, with the accessible name `label` and `aria-pressed` equal to `pressed`; without it the header SHALL be as before. The button SHALL have no menu. The shell SHALL NOT know which widget it is on: a `LineChart` and a `BarChart` give the same props.

#### Scenario: Between Show query and Edit

- **WHEN** a shell has Show query, `tableToggle` and Edit
- **THEN** the header actions are in that order and the toggle exposes `aria-pressed`

#### Scenario: Not given

- **WHEN** `tableToggle` is absent
- **THEN** the header actions are as before
