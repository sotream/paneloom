## Why

The designer's card #1190 (https://github.com/sotream/paneloom/issues/1190): the Dashboards and Sources grids stop at the 1200 px page, so on 1440 px and wider windows they sit at three columns and leave the right side empty. This change lets the two card grids grow columns, to at most five.

This change is **spec only**. Nothing is built from it until the owner approves it. Read first: `docs/spec.md`, `design.md` here.

## What changes

1. The Dashboards and Sources pages no longer have a 1200 px frame. They start `layout-page-inset` from the left, end `layout-page-inset` from the right, and fill the space between.
2. The card grid keeps its columns of at least 320 px, stretches the cards to fill the row, adds a column when another 320 px fits, and stops at five columns.
3. The toolbar row stays left-aligned on the inset line. Tables and forms (Monitoring, Settings: 960 / 720) and the source page (1200) are not touched.

## Capabilities

- Modified requirements: `app-shell` (Page frame and grid), `app-navigation` (Page inset, Page widths).
- Added requirements: `app-shell` (Card grid columns).

## Breaking-ish

None for data or API. The first-screen look changes for windows from 1280 px. The Storybook `InTheGrid` stories stay 1200 px wide and keep their three columns.
