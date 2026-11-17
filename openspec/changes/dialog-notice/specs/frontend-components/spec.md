## MODIFIED Requirements

### Requirement: Frontend uses the design-system components

The frontend SHALL render its buttons with the design-system `Button`, its widget frame with `WidgetShell` and the body of a KPI widget with the design-system `KpiCard`, its dialogs with the design-system `Dialog` and its inline messages with the design-system `Notice` (see `dialog-notice`), and SHALL load `@paneloom/design-system/styles.css` once at the app root. It SHALL keep its own components for forms, tables, charts and filters until the design system has them. `src/theme.css` SHALL NOT exist.

#### Scenario: A widget in each state

- **WHEN** a widget is loading, has failed, is empty or is ready
- **THEN** its frame is the `WidgetShell` in the matching state, and an error shows a code and a short message, never raw error text

#### Scenario: Keyboard

- **WHEN** a user tabs through a screen
- **THEN** every button shows the design-system focus ring and keeps its accessible name

#### Scenario: One main action

- **WHEN** a screen is rendered
- **THEN** it has at most one `primary` button, and a widget has none

#### Scenario: Dialogs and notices

- **WHEN** the frontend source is searched
- **THEN** `Dialog` and `Notice` are imported from the design system, and no dialog or notice markup of its own is left
