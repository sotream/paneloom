## Why

The screens of #1267, #1262, #1264 and #1265 were compared with the mockups and 23 points were left for the designer. She answered them in [#1280](https://github.com/sotream/paneloom/issues/1280) and changed one rule of #1264. Four answers match the build in full; the rest change the specs.

## What Changes

- **Cards:** design-system tooltips for the time, the lock and a cut source name, with no new tab stop.
- **Source page:** the card's ⋯ menu in the header; pinned actions in Value rules and Excluded rows; "Updated 2 h ago" after Replace file, on the card and the page.
- **Dialogs:** Keep and Exclude side by side at 400 px; the empty search and the narrow footer of Merge values.
- **Notes:** the unusual-rows note is whole on a KPI, and also shows on a KPI that does not read the date when another widget does.
- **Chat:** the question about unusual rows comes before the spelling cards; mono chips with a border; one focus ring in the message field; the lamp stays while the AI waits; a taller ideas menu in 13/20.
- **Components:** Switch, FileDrop (error and drag-over), a centred widget error, Choices with no border, icons in the report menu.

One database migration (`sources.replaced_at`) and one new optional field in the source view (`replacedAt`). No model prompt change, so no billed eval.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `app-navigation`: card tooltips, relative times, the nested page header.
- `source-screens`: the source page's menu, times and pinned columns, step 1 of the merge dialog.
- `source-replace`: the stored time and its migration.
- `chat-panel`, `dashboard-start-screen`: the message field, the lamp, the Show rows dialog.
- `form-components`: Switch, FileDrop, the ideas menu.
- `widget-shell`, `widget-inspector`, `alerts-screens`: the error state, Choices, the report menu.
- `unusual-rows`, `data-notes`, `leave-out-chat`, `value-merge-chat`: where the note shows, its place on a KPI, the order of the questions, the chips.

## Impact

- `packages/backend`: migration `0035`, `src/api/{store,csv-replace,context,openapi,unusual,run-extras,execute-widget,chat}.ts`, an upgrade fixture.
- `packages/design-system/src`: `DashboardCard`, `MiddleText`, `FileDrop`, `FormField`, `FindingCard`, `IdeasMenu`, `WidgetShell` and styles.
- `packages/frontend/src`: `screens/{Dashboards,Sources,SourceOverview,Alerts,merge-values-dialog}.tsx`, a new `screens/source-actions.tsx`, `chat/{panel,row-finding}.tsx`, `canvas/widgets.tsx`, styles.
- Access rules do not change: the menu on the source page is for an admin only, as on the card, and calls the same routes.
