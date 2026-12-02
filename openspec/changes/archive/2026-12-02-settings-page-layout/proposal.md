## Why

`list-page-layout` removed the visible page titles from Dashboards, Sources and Monitoring. It left Settings as it was until the designer decided how Settings is named without a title. She answered on #744: Settings has no visible title either. The first tab is renamed "General settings" and names the section. The tabs move to the tab bar under the top bar, as on Monitoring.

## What Changes

- Settings draws no visible title. The `h1` "Settings" stays, visually hidden, and takes focus after a navigation as on the other list pages.
- The first tab is renamed from "General" to "General settings". Its route stays `#/settings/general`. The other tabs keep their names: "Data & privacy", "Access tokens", "Webhooks".
- The Settings tabs move to the tab bar of "List page layout": directly under the top bar, its bottom line across the window, the first tab on the left edge of the 1200 px page content. The tab's content starts `space-7` (32 px) under the tab bar.
- The content of each tab does not change.
- The Activity tab of `settings-activity-log` is added as the last tab of this tab bar.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `app-navigation`: "Settings tabs" (the tab bar and the label "General settings"), "Page header" (Settings has no visible title), "List page layout" (Settings uses the tab bar and has no visible title).

## Archive order

`list-page-layout` is archived, so this change starts from the current `app-navigation`. Archive it **before `settings-activity-log`**, whose Activity tab sits in this tab bar.

## Impact

- `packages/frontend`: `screens/Settings.tsx` (the list mode of `Screen` with the tab bar, the label "General settings"), and its tests.
- `docs/ui.md`, `CHANGELOG.md`.
- No API change and no design-system change: the tab bar of `Screen` and `Tabs` already exist.
