## Why

The designer's review of the app shell against Figma (issue #521, comment of 2026-11-27) found three places where the specs contradict the drawn design.

## What Changes

- `SourceCard` hover gets the same 1.5 px metallic rim as the `DashboardCard` thumbnail, round the whole card, its angle following the pointer. No tilt, no scale. Touch and reduced motion: border and shadow only.
- The empty Sources copy becomes "Connect a database or upload a CSV file. Paneloom only reads it: nothing is changed in your database." (the order of the buttons). The same line is used in the Dashboards no-source admin state.
- On the first-run Sources page the animated P sits inside `EmptyState`, in the icon's place with no 48 px tile (new optional `mark` prop), 16 px above the heading, as in Figma `EmptyState page=sources`.

Out of scope (designer): `EmptyState` alignment and the Alerts header.

## Capabilities

### Modified Capabilities

- `app-navigation`: "Empty pages", "One hover language for cards", "Dashboard card tilt".
- `source-screens`: "First-run logo", "The empty Sources page" (this also aligns the older line "Upload a CSV or connect PostgreSQL…", which is live text of the same state).

The rules of `animated-logo` (one inline copy, never remounted or hidden, id `paneloom-p` once) are unchanged.

## Impact

`SourceCard` and its CSS, `EmptyState`, `Sources.tsx`, `Dashboards.tsx`, stories, tests, `docs/ui.md`, `CHANGELOG.md`.
