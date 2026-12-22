## MODIFIED Requirements

### Requirement: Page frame and grid

The list pages Dashboards, Sources and Monitoring SHALL start `layout-page-inset` from the left of the window ("Page inset" of `app-navigation`), not centred; the space above their first row is the one of `app-navigation` "List page layout" (`space-7` above a list or a toolbar row, `space-8` above an empty state) and the first tab of the Monitoring tab bar starts on the same line. Dashboards and Sources SHALL have no maximum width: their content runs from `layout-page-inset` at the left to `layout-page-inset` at the right edge of the window, and their card grid follows "Card grid columns". Monitoring and Settings SHALL be at most 960 px of content wide ("Page widths" of `app-navigation`) and the source page at most 1200 px (`layout-max-page`). The cards SHALL sit in a grid whose columns are at least 320 px wide, the same rule on both pages; the gap differs. The gap between the cards of the Dashboards page SHALL be `space-7` (32 px) between columns and `space-8` (48 px) between rows, because each card has its name and meta line under the thumbnail; the gap between the cards of the Sources page SHALL stay `space-6` (24 px), because its cards have no text under them. The inset follows `layout-page-inset`: 40 px from 1024 px, 24 px from 640 to 1023 px, 16 px (`space-4`) below 640 px. The dashboard page and View data SHALL keep their widths; the dashboard canvas SHALL have `space-6` around it. The 1200 px and the 320 px are the designer's measures, written once as named custom properties with a comment that no token carries them.

#### Scenario: A wide window

- **WHEN** Dashboards and Sources are each shown in a 1920 px window with ten cards
- **THEN** the page content starts 40 px from the left edge and ends 40 px from the right edge, is not centred, and the toolbar row starts on the same 40 px line

#### Scenario: Three columns

- **WHEN** Dashboards and Sources are each shown in a 1280 px window with six cards
- **THEN** both lay their cards out in the same three columns, in two rows, with the gap of each page: 32 px between columns and 48 px between rows on Dashboards, 24 px on Sources

#### Scenario: Three columns on Dashboards

- **WHEN** Dashboards is shown in a 1280 px window with six cards
- **THEN** the cards are laid out in three columns of 378.67 px with a 32 px gap between columns and a 48 px gap between the two rows, and the page starts 40 px from the left edge of the window

#### Scenario: Three columns on Sources

- **WHEN** Sources is shown in a 1280 px window with six cards
- **THEN** the cards are laid out in three columns of 384 px with a 24 px gap, in two rows, and the page starts 40 px from the left edge of the window and is not centred

#### Scenario: The cap

- **WHEN** the window is 1920 px wide
- **THEN** the content starts 40 px from the left edge, ends 40 px from the right edge, is not centred, and no space is left empty at the right of the cards

#### Scenario: Narrower

- **WHEN** the window is 800 px wide
- **THEN** the grid has two columns, and at 600 px one, on both pages

#### Scenario: Other pages keep their frame

- **WHEN** the source page, Monitoring and Settings are shown in a 2560 px window
- **THEN** the source page content is at most 1200 px wide, the Monitoring table at most 960 px and the Settings forms at most 720 px, all from 40 px

#### Scenario: One measure

- **WHEN** the stylesheets of the design system and the frontend are searched for `1200px`
- **THEN** it appears once, as the named property, with the comment

## ADDED Requirements

### Requirement: Card grid columns

The card grid of Dashboards and Sources (`.pl-card-grid`) SHALL be a CSS grid with `auto-fill` columns and `min(5, floor((room + gap) / (320 + gap)))` columns, where `room` is the grid's width and `gap` its column gap (32 px on Dashboards, 24 px on Sources). The cards SHALL share the room equally, so a column is added as soon as another 320 px column fits, and never a sixth. Window widths here are the viewport width without a classic scrollbar; the inset is 40 px from 1024 px.

#### Scenario: Dashboards at five widths

- **GIVEN** Dashboards with ten dashboards
- **WHEN** it is shown at 1024, 1280, 1440, 1920 and 2560 px
- **THEN** the grid has 2, 3, 3, 5 and 5 columns, the cards are 456, 378.67, 432, 342.4 and 470.4 px wide, and the gap is 32 px between columns and 48 px between rows

#### Scenario: Sources at five widths

- **GIVEN** Sources with ten sources
- **WHEN** it is shown at 1024, 1280, 1440, 1920 and 2560 px
- **THEN** the grid has 2, 3, 4, 5 and 5 columns, the cards are 460, 384, 322, 348.8 and 476.8 px wide, and the gap is 24 px both ways

#### Scenario: Five columns at most

- **WHEN** Dashboards or Sources is shown at 2560 px
- **THEN** the grid has five columns, not seven, and the cards fill the row from 40 px to 2520 px

### Requirement: The cap follows the gap

The cap of five columns SHALL be one named custom property with a comment that no token carries it, and the column minimum SHALL be derived from it and the gap (a fifth of the room after four gaps), never a fixed width. Below 320 px of room the grid SHALL be one column as wide as the room, with no horizontal scroll.

#### Scenario: One column at the narrowest

- **WHEN** either page is shown in a 320 px window
- **THEN** the grid has one column that fits the window (the inset is 16 px) and the page has no horizontal scroll

### Requirement: The row above and the empty states stay

The toolbar row of Dashboards and Sources SHALL stay left-aligned on the inset line at every width. An `EmptyState` of either page (no data, "No dashboards found") SHALL stay centred between the insets; the loading line and the error Notice SHALL stay at the left.

#### Scenario: The row above stays

- **WHEN** Dashboards is shown at 2560 px
- **THEN** the search field starts 40 px from the left edge, is 320 px wide, and the count and Sort follow it as at 1280 px

#### Scenario: Empty states

- **GIVEN** no dashboard, or a search with no hit
- **WHEN** Dashboards is shown at 1920 px
- **THEN** the `EmptyState` is centred between 40 px and 1880 px
