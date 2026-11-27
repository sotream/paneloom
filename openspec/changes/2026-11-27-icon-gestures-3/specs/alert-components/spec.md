## MODIFIED Requirements

### Requirement: AlertBell

`AlertBell` SHALL be a 28 px `IconButton` with the bell icon in `WidgetHeader`'s right group, before Show query, shown only when the widget has at least one alert (prop `showAlert` of the header). Its colour SHALL follow the state it is given: `ok` in `icon-muted` (`icon-default` when expanded), `triggered` in `data-semantic-threshold`, `error` in `status-error`. `expanded` SHALL set `aria-expanded` and the `accent-wash` fill while it is true (the bell opens the Alerts tab of the inspector, a disclosure, so it has no `aria-pressed`), and `controls` SHALL set `aria-controls`. Its `aria-label` and tooltip SHALL be the text it is given; the app passes "Alerts: 1 triggered", "Alerts: all OK" or "Alerts: 1 can't be checked", with the number counted.

#### Scenario: Not colour only

- **WHEN** a bell in the `triggered` state is rendered
- **THEN** its accessible name is "Alerts: 1 triggered" and its tooltip says the same

#### Scenario: Open Alerts tab

- **WHEN** `expanded` is true and `controls` is "pl-inspector"
- **THEN** the bell has `aria-expanded="true"`, `aria-controls="pl-inspector"`, the wash and no `aria-pressed`
