## REMOVED Requirements

### Requirement: The Activity tab

**Reason**: Its scenario names no longer describe it after #1081; it is restated under an accurate title, in parts that are each short.

**Migration**: "The Activity tab and its framed table".

## ADDED Requirements

### Requirement: The Activity tab and its framed table (1 of 3)

This requirement extends `app-navigation` "Settings tabs" and "Routes and old links" and `settings-screen` "The Webhooks tab and its toolbar row" without restating them.

Settings SHALL have a last tab in its tab bar (`app-navigation` "Settings tabs"), "Activity" (`#/settings/activity`), after Webhooks, for `admin` only.

#### Scenario: An admin

- **WHEN** an admin opens Settings
- **THEN** the tabs end with "Activity", and choosing it sets the address to `#/settings/activity` and reads `GET /api/v1/runs?limit=50`

### Requirement: The Activity tab and its framed table (2 of 3)

Another role SHALL NOT see the tab, and for them `#/settings/activity` SHALL show the not-found screen and send no `GET /api/v1/runs` (the route is `admin` only, `roles`).

The tab SHALL show, top to bottom, the toolbar row of `app-navigation` "List page layout" with the filters at its left and no action at its right, then, `space-3` (12 px, `app-navigation` "Spacing of a list page") below it, the list of events.

#### Scenario: Not an admin

- **WHEN** an editor opens Settings, and then `#/settings/activity`
- **THEN** there is no Activity tab, the address shows the not-found screen, and no request goes to `/api/v1/runs`

### Requirement: The Activity tab and its framed table (3 of 3)

The tab bar SHALL show no action on this tab, and the table is framed and at most 960 px wide (`app-navigation` "One table look", "Page widths"), the line under the tabs running inset to inset (`app-navigation` "The tab bar holds the tabs only").

No column fills: the Event column is 400 px (`page-table-widths`).

#### Scenario: Activity is at most 960 px wide

- **WHEN** an admin opens `#/settings/activity` in a 1920 px window
- **THEN** the tab bar has no action, the line under the tabs runs from 40 px to 1880 px, and the framed table of events is as wide as its columns (the Event column is 400 px) and at most 960 px, its left border 40 px from the left edge of the window

