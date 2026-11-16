## ADDED Requirements

### Requirement: Frontend uses the design-system components

The frontend SHALL render its buttons with the design-system `Button`, its widget frame with `WidgetShell` and the body of a KPI widget with the design-system `KpiCard`, and SHALL load `@paneloom/design-system/styles.css` once at the app root. It SHALL keep its own components for forms, tables, charts, filters, dialogs and notices until the design system has them. `src/theme.css` SHALL NOT exist.

#### Scenario: A widget in each state

- **WHEN** a widget is loading, has failed, is empty or is ready
- **THEN** its frame is the `WidgetShell` in the matching state, and an error shows a code and a short message, never raw error text

#### Scenario: Keyboard

- **WHEN** a user tabs through a screen
- **THEN** every button shows the design-system focus ring and keeps its accessible name

#### Scenario: One main action

- **WHEN** a screen is rendered
- **THEN** it has at most one `primary` button, and a widget has none

### Requirement: The swap changes no behaviour

The swap SHALL NOT change routes, API calls, the dashboard description or the data a widget shows. Every existing frontend test SHALL keep its meaning; a test may change only the selector or the text it queries.

#### Scenario: Tests

- **WHEN** the frontend tests run after Part 2
- **THEN** they pass, and the diff of a test shows no weaker assertion
