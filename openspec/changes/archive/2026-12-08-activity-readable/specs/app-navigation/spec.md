## MODIFIED Requirements

### Requirement: A tabbed page is one block

On Monitoring and Settings the tab bar and the content under it SHALL be one block, as wide as its content (the table), at least `layout-max-readable` (720 px) and at most `layout-max-page` (1200 px). The line under the tabs SHALL span the block, not the window.

#### Scenario: A table narrower than 720

- **WHEN** a tab's table is 600 px wide in a 1440 px window
- **THEN** the block and the line under the tabs are 720 px wide

#### Scenario: A table wider than 1200

- **WHEN** a tab's table would be 1500 px wide in a 1920 px window
- **THEN** the block and the line under the tabs are 1200 px wide

#### Scenario: Between

- **WHEN** a tab's table is 900 px wide
- **THEN** the line under the tabs is 900 px wide, from the same left point

#### Scenario: Activity

- **WHEN** `#/settings/activity` is shown in a 1440 px window
- **THEN** the block and the line under the tabs are as wide as the Activity table (its Event column is 400 px), and not always 1200 px

## ADDED Requirements

### Requirement: The line under the tabs starts where the table does

The line under the tabs of a tabbed page SHALL start at the left edge of the block, which is the left edge of the table or of the rows under it: for a borderless table (Alerts, Reports, Webhooks, Activity) and for the settings rows, 12 px to the left of the text line, where the row dividers start ("All text sits on one line"); for a table with a border (View data, Access tokens), at the table's border, on the text line. This SHALL hold on every tab of Monitoring and of Settings, except that below 640 px, where the tab list scrolls, a bordered table's line also starts 12 px left of the text line.

#### Scenario: Activity and the other borderless tabs

- **WHEN** each of Activity, Alerts, Reports, Webhooks and General settings is shown in a 1440 px window
- **THEN** the line under the tabs and the first row's divider start at the same left edge, 12 px left of the text that is 40 px from the left edge of the window

#### Scenario: Bordered tables

- **WHEN** Access tokens is shown
- **THEN** the line under the tabs starts at the left border of the table

### Requirement: A header fill only on a bordered table

A page table with a border (View data, Access tokens) SHALL keep the filled header row it has. A page table without a border (Activity, Alerts, Reports, Webhooks) SHALL have no fill on its header row, and Activity none on its day rows either; its header is the label row and a bottom line.

#### Scenario: Borderless tables

- **WHEN** Alerts, Reports, Webhooks and Activity are shown
- **THEN** the header row of each has no background fill

#### Scenario: Bordered tables

- **WHEN** View data and Access tokens are shown
- **THEN** their header rows keep the fill they have
