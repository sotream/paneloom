## MODIFIED Requirements

### Requirement: Shell frame

`WidgetShell` SHALL render one widget as a frame with fill `surface-default`, a 1 px inside border `border-default`, radius `radius-widget`, content clipped, a header, a body and, in some states, a footer. The body SHALL have `layout-widget-padding` on the sides and bottom and `space-2` on top. The shell SHALL set `--ring-offset: var(--color-surface-default)` so that the focus ring of every control inside it matches the shell's fill. Its size SHALL come from its container, not from a prop.

#### Scenario: Frame

- **WHEN** a shell is rendered in state `ready` with a body
- **THEN** the root uses only the variables above, contains the header and exactly the given body, and has no footer

#### Scenario: Ring offset

- **WHEN** a control inside the shell is focused by keyboard
- **THEN** the gap of its ring is `surface-default`
