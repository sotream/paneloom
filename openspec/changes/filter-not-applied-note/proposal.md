## Why

When a dashboard filter has a value and a widget cannot be filtered by it, the widget shows data the filter did not touch. The interim mark (a `DataNote` line in the body, "<label> does not apply to this widget") was a placeholder until the designer drew the mark. The designer's answer: a line in the widget header, after the period, with a tooltip that gives the reason.

## What Changes

- The widget header shows "· Not filtered by <filter label>" right after the period, in the period's style (several filters: "· Not filtered by Stage, Owner"), only while that filter has a value and the widget's last result lists the filter as skipped for `column_not_in_table`, `column_hidden` or `type_mismatch`. The widget is not dimmed. A skip with `not_a_target` shows nothing: the dashboard's author left the widget out of the filter's `targets` on purpose.
- A tooltip on that line, on hover and on keyboard focus, gives the reasons, one line per filter: "No <label> column in this table"; "<label> is a <date|number|text|yes/no> here, the filter is a <list|date range>"; "<label> is hidden in this table".
- `WidgetShell` (design system) gets the header line as a prop (Figma: `WidgetHeader` `showFilterNote`). The interim `DataNote` line is removed.
- The run result's `skipped` entry for `type_mismatch` carries the column's type (`columnType`: `text`, `number`, `boolean` or `date`), so the tooltip can say what the column is. It is a type name, not a value.
- "Applies to N of M widgets" is unchanged in rule (N = targets whose last result lists the filter as applied) and now equals the targets without the note, because a target is either applied or skipped.

## Capabilities

### Modified Capabilities

- `canvas` (see `server-side-dashboard-filters`, `filter-type-mismatch-rerun`): the mark for an unaffected widget.
- `dashboard-filters`: `skipped[].columnType`.
- `widget-shell`: the filter note.

## Impact

- `packages/design-system` (`WidgetShell`, stories, tests), `packages/backend/src/api/dashboard-filters.ts` and its docs, `packages/frontend` (`canvas/index.tsx`, `canvas/dashboard-filters.ts`, `messages.ts`), `docs/ui.md`, `docs/api.md`, `docs/design-system.md`, `CHANGELOG.md`. The prompt does not change.

## Out of scope

- Dimming or hiding the unaffected widget; the Query tab's "Dashboard filter" row (it already says what was applied).
