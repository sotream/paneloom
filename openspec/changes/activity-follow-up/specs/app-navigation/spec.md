## MODIFIED Requirements

### Requirement: Table width

A page table SHALL keep its natural width (`page-table-widths`), at least 560 px and at most 960 px, from the inset line. A table narrower than 560 px SHALL give the spare width to the column before ⋯ (or the last action column): Secret in Webhooks. View data keeps its fill column and its page's 1200 px. The Activity table is always 960 px where the window has room.

#### Scenario: A narrow table

- **GIVEN** a Webhooks table whose columns need 480 px
- **WHEN** it is shown
- **THEN** the frame is 560 px wide, the Secret column takes the spare 80 px and ⋯ is at the right edge of the frame

#### Scenario: A wide table

- **GIVEN** a table whose columns need 1100 px
- **WHEN** it is shown on Reports in a 1920 px window
- **THEN** the frame is 960 px wide and the table scrolls sideways inside it

## ADDED Requirements

### Requirement: A pinned actions column

In Alerts and Reports, when the table scrolls sideways inside its frame, the ⋯ column, header cell included, SHALL stay pinned at the right edge over the scrolled columns, with the row's own background (hover included). Its menu SHALL work at any scroll position. The same design-system rule MAY apply to Webhooks.

#### Scenario: A narrow window

- **WHEN** Reports is shown in a 700 px window and the table is at its start
- **THEN** the ⋯ of every row is visible at the right edge and opens its menu
