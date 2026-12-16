## MODIFIED Requirements

### Requirement: Page frame and grid

The list pages Dashboards, Sources and Monitoring SHALL start `layout-page-inset` from the left of the window ("Page inset" of `app-navigation`) and be at most 1200 px of content wide (`layout-max-page`; Monitoring and Settings: 960, "Page widths" of `app-navigation`), not centred; the space above their first row is the one of `app-navigation` "List page layout" (`space-7` above a list or a toolbar row, `space-8` above an empty state) and the first tab of the Monitoring tab bar starts on the same line. The cards SHALL sit in a grid whose columns are at least 320 px wide, the same columns on both pages; the gap differs. The gap between the cards of the Dashboards page SHALL be `space-7` (32 px) between columns and `space-8` (48 px) between rows, because each card has its name and meta line under the thumbnail (three columns of about 378.7 px at 1200 px, two at 800, one at 600); the gap between the cards of the Sources page SHALL stay `space-6` (24 px), because its cards have no text under them. In a window wider than the page the space stays at the right; the page is not centred. The inset at the left follows `layout-page-inset`: 40 px from 1024 px, 24 px from 640 to 1023 px, 16 px (`space-4`) below 640 px. The dashboard page and View data SHALL keep their widths; the dashboard canvas SHALL have `space-6` around it. The 1200 px and the 320 px are the designer's measures, written once as named custom properties with a comment that no token carries them.

#### Scenario: Three columns

- **WHEN** Dashboards and Sources are each shown in a 1440 px window with six cards
- **THEN** both lay their cards out in the same three columns, in two rows, with the gap of each page: 32 px between columns and 48 px between rows on Dashboards, 24 px on Sources

#### Scenario: Three columns on Dashboards

- **WHEN** Dashboards is shown in a 1440 px window with six cards
- **THEN** the cards are laid out in three columns with a 32 px gap between columns and a 48 px gap between the two rows, and the page starts 40 px from the left edge of the window

#### Scenario: Three columns on Sources

- **WHEN** Sources is shown in a 1440 px window with six cards
- **THEN** the cards are laid out in three columns of 384 px with a 24 px gap, in two rows, and the page starts 40 px from the left edge of the window and is not centred

#### Scenario: A wide window

- **WHEN** Dashboards is shown in a 1920 px window
- **THEN** the left edge of the page content is 40 px from the left edge of the window, the content is 1200 px wide, and 680 px stay empty at its right

#### Scenario: Narrower

- **WHEN** the window is 800 px wide
- **THEN** the grid has two columns, and at 600 px one, on both pages

#### Scenario: The cap

- **WHEN** the window is 1920 px wide
- **THEN** the content is 1200 px wide, starts 40 px from the left edge, is not centred, and the right inset stays empty

#### Scenario: One measure

- **WHEN** the stylesheets of the design system and the frontend are searched for `1200px`
- **THEN** it appears once, as the named property, with the comment

