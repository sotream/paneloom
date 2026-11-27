## MODIFIED Requirements

### Requirement: Selection and modes

"Show query" SHALL open the panel on Query; "Edit with AI" SHALL open it on Edit. The source widget SHALL have the `selected` state and the opener `aria-expanded="true"` with `aria-controls` naming the panel (the opener is a disclosure, so it has no `aria-pressed`). Clicking another widget, or its Show query or Edit button, while open SHALL switch the panel to that widget and keep the tab. Close or `Esc` SHALL return focus to the opener. By viewport: ≥ 1024 `push` (the canvas shrinks by 400), 640–1023 `overlay`, below 640 `sheet`. The header meta SHALL read `<component label> · <period or "All time">`. A viewer SHALL have no Edit tab. The Edit tab SHALL hold the existing `EditForm` unchanged.

#### Scenario: Open and switch

- **WHEN** the user opens "Show query of X" and then clicks widget Y
- **THEN** the Query tab is selected, the opener has `aria-expanded="true"` and `aria-controls` equal to the panel's id, and the heading changes to Y

#### Scenario: Focus returns

- **WHEN** `Esc` is pressed
- **THEN** the panel closes and focus returns to the opener

#### Scenario: Viewer

- **WHEN** the role is `viewer`
- **THEN** there is no Edit tab and no "Edit with AI" button

#### Scenario: Modes

- **WHEN** the viewport is 1280, 800 and 375
- **THEN** the panel is `push`, `overlay` and a `dialog`
