## MODIFIED Requirements

### Requirement: The toolbar row of the Dashboards page

The Dashboards page SHALL show the toolbar row of `app-navigation` "List page layout" only when there is at least one dashboard (not with the empty page, not while loading, not after a failed load). The row SHALL hold, from the inset line, the search field (320 px wide), then the Source trigger `space-2` after it, then the count and then the Sort trigger, each `space-4` after the one before. Nothing is aligned right. From the row to the grid of cards SHALL be `space-6` (24 px). The search, the Source and the Sort SHALL be controls of the page's list only: they change nothing stored and send nothing.

#### Scenario: The row

- **GIVEN** nine dashboards on two sources and a 1440 px window
- **WHEN** Dashboards is shown
- **THEN** the toolbar row is the first row under the top bar with a 320 px search field and "Source: All" 8 px apart, then "9 dashboards" and "Sort: Last updated" each 16 px after the one before, all from the inset line, and the grid starts 24 px under it

Below 640 px the row SHALL wrap into three lines: the search field at the full width of the content; then Source and Sort side by side from the inset line; then the count on its own line under them. The lines SHALL be `space-2` apart and the focus order SHALL stay search, Source, Sort.

#### Scenario: A narrow window

- **GIVEN** a 390 px window
- **WHEN** Dashboards is shown
- **THEN** the search field is as wide as the content, under it "Source: All" and "Sort: Last updated" are side by side from the inset line on one line, and "9 dashboards" is on its own line under them

#### Scenario: No dashboard, no row

- **WHEN** there is no dashboard
- **THEN** the page shows the empty state and no toolbar row

