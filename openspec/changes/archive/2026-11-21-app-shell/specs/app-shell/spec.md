## ADDED Requirements

### Requirement: Page frame and grid

The two list pages, Dashboards and Sources, SHALL be capped at 1200 px with `space-6` at their sides and `space-7` above the page header, and the grid of their cards SHALL start `space-6` under the header. The cards SHALL sit in a grid whose columns are at least 320 px wide with a `space-6` gap (three columns of 384 px at 1200 px, two at 800, one at 600), the same on both pages. The page SHALL be centred in a window wider than 1200 px. Below 640 px the side padding SHALL be `space-4`. The dashboard page and View data SHALL keep their widths; the dashboard canvas SHALL have `space-6` around it. The 1200 px and the 320 px are the designer's measures, written once as named custom properties with a comment that no token carries them.

#### Scenario: Three columns

- **WHEN** Dashboards or Sources is shown in a 1440 px window with six cards
- **THEN** the cards are laid out in three columns of 384 px with a 24 px gap, in two rows

#### Scenario: Narrower

- **WHEN** the window is 800 px wide
- **THEN** the grid has two columns, and at 600 px one

#### Scenario: The cap

- **WHEN** the window is 1920 px wide
- **THEN** the page is 1200 px wide and centred

#### Scenario: One measure

- **WHEN** the stylesheets of the design system and the frontend are searched for `1200px`
- **THEN** it appears once, as the named property, with the comment
