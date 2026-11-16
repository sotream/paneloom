## Why

The designer's progress in Figma (2026-11-08) replaces the inline "Show query" box with a widget inspector: a 400 px side panel with Query and Edit tabs. The Query tab shows assumptions, query details, SQL with "Copy SQL", parameters, the read-only note and "Copy for AI". The data it needs is already merged (`describeQuery`, `widget.assumptions`, the stored request, the copy route, KPI polarity, DataNote). What is missing is the panel itself, its tabs, a keyed form of the query details, one opening line in the copied text, and a grid that makes room for the panel.

## What Changes

- **Design system**: `Tabs` (WAI-ARIA), `InspectorPanel` (push, overlay or sheet) and `CopyButton`, each with Storybook stories.
- **Catalog**: `queryDetails(query)`, a keyed form of what `describeQuery` writes (period, filters, aggregation, grouping, sort, limit). `describeQuery` is rebuilt on it with byte-identical output.
- **Backend**: `forAi` gets one fixed opening line (default: "Help me understand and check this dashboard widget. Its query and schema are below; no data is included.").
- **Frontend**: selection state, the three panel modes by viewport, grid columns by canvas width (12, 6 or 1), the Query tab filled from the widget, the last run result and the existing copy route, and a polarity "Change" for a KPI card that pins `/props/polarity`.

## Capabilities

### New Capabilities

- `widget-inspector`: the panel, tabs, modes, grid rule, Query tab and its copy actions.

### Modified Capabilities

- `query-details` (add-query-details-and-copy-for-ai): adds the keyed `queryDetails`; `describeQuery` output unchanged.
- `copy-for-ai` (add-query-details-and-copy-for-ai): adds the opening line.

## Impact

- `packages/design-system`, `packages/storybook`, `packages/catalog`, `packages/backend` (one text builder), `packages/frontend`, `docs/ui.md`, `docs/api.md`, `CHANGELOG.md`.
- No new dependency (icons come from `lucide-react`, already in `design-system`), no migration, no contract change, `version` stays `1`. Frontend work starts after PR #64 is merged, because it rewrites `canvas/index.tsx` and `widgets.tsx`.

## Out of scope

- The Edit tab design (the designer draws it next; the existing `EditForm` sits in that tab for now).
- The prompt writing `assumptions` and polarity (needs the eval gate and a measured run).
- "Show all" switching to a table (conflicts with the approved spec of PR #64; separate change if the designer asks).
- The Link component.
