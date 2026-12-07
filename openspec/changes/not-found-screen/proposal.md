## Why

"Page not found", "Dashboard not found" and "Source not found" are three screens with a heading and a bare link; none was designed. The designer's issue #907 (https://github.com/sotream/paneloom/issues/907) gives all three one designed screen (Figma `PTD-Components`, page Dashboards & Sources, nodes 883-7782, 883-8262, 883-8630) with a new illustration, her copy and one secondary button.

## What Changes

- **One screen, three texts:** `EmptyState` with the new illustration `paneloom-09` (440 × 240, colours from tokens) and one secondary button. A wrong address, or a Settings tab the person cannot open: "Page not found" / "Go to dashboards". A dashboard: "Can’t open this dashboard" / "Go to dashboards". A source: "Can’t open this source" / "Go to sources". "Deleted" and "no access" are one screen.
- **The second sentence starts on a new line** in the two texts that have two sentences.
- **The top bar:** no section is current for a wrong address, Dashboards for a dashboard, Sources for a source.
- **A dashboard that goes away while it is open** (`gone` in `Dashboard.tsx`) shows the dashboard text, not "Page not found".
- **Illustrations:** the ninth file `paneloom-09.svg` and its place in the table.

## Capabilities

### Modified Capabilities

- `app-navigation`: "The not-found screens" (ADDED); the not-found scenario of "Routes and old links" (MODIFIED, all scenarios kept).
- `app-shell`: the unknown-hash sentence and scenario of "Layout, navigation and routing" (MODIFIED, all scenarios kept). The old text said "Go to Build"; the code already said "Go to Dashboards".
- `build-flow`: "Opening a dashboard" (MODIFIED, all scenarios kept).
- `source-screens`: "Data overview" (MODIFIED, all scenarios kept): the `404` sentence.
- `illustrations`: nine files, the `Illustration` names, the table of places (MODIFIED).

## Impact

`packages/design-system` (`illustrations/paneloom-09.svg`, `Illustration`, `EmptyState` stories), `packages/frontend` (`NotFound.tsx`, `Dashboard.tsx`, `SourceOverview.tsx`, `topbar.tsx` unchanged in logic), docs, `CHANGELOG.md`. No API change, no migration, no write path to a source. No date appears in the copy.
