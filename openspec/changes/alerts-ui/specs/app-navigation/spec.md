## ADDED Requirements

### Requirement: The Alerts section

This requirement extends "Top bar" and "Routes and old links" without restating them. `app-shell` holds a pending delta of "Top bar", and both apply. For `editor` and `admin`, the top bar SHALL show a third `NavItem`, "Alerts", after Sources (`AppNav` `showAlerts`), current on `#/alerts` and `#/alerts/reports`. A `viewer` SHALL NOT see it. The app SHALL also serve:

- `#/alerts`: the Alerts page on its Alerts tab.
- `#/alerts/reports`: its Reports tab.
- `#/settings/webhooks`: the Webhooks tab of Settings.
- `#/dashboards/<id>/alerts/<widgetId>`: the dashboard with that widget selected and the inspector on its Alerts tab. An unknown widget id SHALL open the dashboard with nothing selected.

For a `viewer`, `#/alerts`, `#/alerts/reports` and `#/settings/webhooks` SHALL show the not-found screen. The Alerts page tabs SHALL use the design-system `Tabs` with the labels "Alerts" and "Reports"; the active tab is in the hash. The page title is "Alerts". The nav item's count badge is out of scope and waits for the designer.

#### Scenario: An editor

- **WHEN** an `editor` is signed in on `#/alerts/reports`
- **THEN** the bar shows Dashboards, Sources and Alerts, Alerts is current with its accent line, and the Reports tab is selected

#### Scenario: A viewer

- **WHEN** a `viewer` is signed in and opens `#/alerts`
- **THEN** the bar has no Alerts item and the not-found screen shows

#### Scenario: A deep link to a widget's alerts

- **WHEN** an editor opens `#/dashboards/<id>/alerts/<widgetId>` of a KPI card
- **THEN** the dashboard shows with that card selected and the inspector open on Alerts; Back returns to the previous page
