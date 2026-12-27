## MODIFIED Requirements

### Requirement: Toolbar rows that stay

On Sources, "Add source" SHALL stay in the toolbar row, at its left. The Activity filters SHALL stay in a toolbar row, at its left, above the table. Neither SHALL move to the tab bar or to `AppNav`.

#### Scenario: Add source

- **GIVEN** an admin and two sources
- **WHEN** `#/sources` is shown in a 1440 px window
- **THEN** "Add source" is the first item of the toolbar row, on the inset line, and `AppNav` has only "New dashboard" as an action

#### Scenario: Activity filters

- **WHEN** an admin opens `#/alerts/activity`
- **THEN** the filters are at the left of the toolbar row above the table, and the tab bar holds the tabs only

### Requirement: The tab bar holds the tabs only (2 of 2)

The first tab SHALL have no left padding: its text and its indicator start on the inset line.

Below 640 px the tabs scroll sideways.

#### Scenario: Alerts has no action

- **WHEN** the Alerts tab is open
- **THEN** the tab bar holds the tabs only and no "New alert" is on the page: alerts start from a widget, and `alerts-screens` "no New alert on this page" stands

#### Scenario: Switching tabs keeps the bar

- **WHEN** an admin on Monitoring goes from Alerts to Reports and then to Activity
- **THEN** the tab bar holds the tabs only on each, always 48 px high, and the one tab stop and the arrow keys are the tabs'

#### Scenario: A narrow screen

- **WHEN** Monitoring is shown in a 400 px window
- **THEN** the tabs scroll sideways and the page has no horizontal scroll

## ADDED Requirements

### Requirement: Activity is a Monitoring page

This extends "The Alerts section": `#/alerts/activity` is Monitoring on its Activity tab (`activity-log`), and the top bar's Monitoring item is current there. `#/settings/activity` SHALL redirect to it, replacing the history entry.

#### Scenario: An old link

- **WHEN** an admin opens `#/settings/activity`
- **THEN** the address becomes `#/alerts/activity`, the Activity tab shows, and Back does not return to the old address
