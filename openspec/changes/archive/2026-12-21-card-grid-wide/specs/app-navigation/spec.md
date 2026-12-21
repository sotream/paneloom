## MODIFIED Requirements

### Requirement: Page inset

The list pages (Dashboards, Sources, Monitoring, Settings and the source page) SHALL start `layout-page-inset` from the left edge of the window, not centred. Dashboards and Sources have no maximum width: they end `layout-page-inset` from the right edge ("Card grid columns" of `app-shell`). The source page is at most `layout-max-page` (1200 px) wide; on Monitoring and Settings the tab line runs to the right inset and the content is at most 960 px wide ("Page widths"). The top bar uses the same inset ("Top bar"); the dashboard canvas keeps `space-6` around it.

#### Scenario: Left-aligned

- **WHEN** Sources is shown in a 1920 px window
- **THEN** the page starts 40 px from the left edge, ends 40 px from the right edge, and is not centred

#### Scenario: The source page

- **WHEN** a source page is shown in a 1920 px window
- **THEN** it starts 40 px from the left edge, is at most 1200 px wide, and is not centred

#### Scenario: The canvas

- **WHEN** a dashboard is open in a 1440 px window
- **THEN** the canvas has `space-6` around it and the bar's brand is still 40 px from the left edge

### Requirement: Page widths

On Monitoring and Settings the tables and settings forms SHALL be at most 960 px wide, from the inset line, and the intro text and the settings lists at most 720 px. 960 SHALL be a limit and never drawn, a local measure in `packages/frontend/src/ui/ui.css`, with no token. The source page SHALL keep 1200 px. Dashboards and Sources SHALL have no maximum width, only their card grid's column cap ("Card grid columns" of `app-shell`).

#### Scenario: Limits

- **WHEN** `#/settings/general` and `#/alerts` are shown in a 2560 px window
- **THEN** the framed list is at most 720 px wide, the table at most 960 px, both from 40 px, and the line under the tabs runs to 2520 px
