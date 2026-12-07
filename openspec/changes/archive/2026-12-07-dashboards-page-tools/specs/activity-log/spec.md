## MODIFIED Requirements

### Requirement: The Activity tab

This requirement extends `app-navigation` "Settings tabs" and "Routes and old links" and `settings-screen` "The Webhooks tab" without restating them. Settings SHALL have a last tab in its tab bar (`app-navigation` "Settings tabs"), "Activity" (`#/settings/activity`), after Webhooks, for `admin` only. Another role SHALL NOT see the tab, and for them `#/settings/activity` SHALL show the not-found screen and send no `GET /api/v1/runs` (the route is `admin` only, `roles`). The tab SHALL show, top to bottom, the toolbar row of `app-navigation` "List page layout" with the filters at its left and no action at its right, then, `space-6` (24 px, `app-navigation` "List page layout") below it, the list of events. The tab bar SHALL show no action on this tab, and the block of the tab is `layout-max-page` (1200 px) wide, because the Event column fills the rest (`app-navigation` "A tabbed page is one block").

#### Scenario: An admin

- **WHEN** an admin opens Settings
- **THEN** the tabs end with "Activity", and choosing it sets the address to `#/settings/activity` and reads `GET /api/v1/runs?limit=50`

#### Scenario: Not an admin

- **WHEN** an editor opens Settings, and then `#/settings/activity`
- **THEN** there is no Activity tab, the address shows the not-found screen, and no request goes to `/api/v1/runs`

#### Scenario: Activity is 1200 px wide

- **WHEN** an admin opens `#/settings/activity` in a 1920 px window
- **THEN** the tab bar has no action, and the line under the tabs and the list of events are 1200 px wide, starting 40 px from the left edge of the window

