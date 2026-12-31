## ADDED Requirements

### Requirement: Dashboard card tooltips

The update time, the lock and the source name of a `DashboardCard` SHALL use the design-system `Tooltip`, never `title`, and add no tab stop. The time's reads “Updated 4 Dec 2026, 14:30”, the lock's “Restricted”. The source name has one only while it is cut; it then also shows while the card's link has keyboard focus, and Esc closes it. The link's accessible description SHALL be the full update time, “Restricted” when it is, and the source name.

#### Scenario: Keyboard

- **GIVEN** a restricted card whose source name is cut
- **WHEN** its link gets focus from the keyboard
- **THEN** the tooltip with the whole source name shows at once, and the link is described by the full time, “Restricted” and the source name

#### Scenario: A name that fits

- **WHEN** a person hovers or focuses a card whose source name is whole
- **THEN** no tooltip with the source name shows

#### Scenario: Tab stops

- **WHEN** a person tabs through a card with a menu
- **THEN** the stops are the link and the ⋯ button only

### Requirement: Nested page header

A nested page (the dashboard page and View data) SHALL show a link to its parent above the title (the `chevron-left` icon and the parent's name, 2 px apart, `control` and `text-muted`), the title row with the ⋯ menu button (28 px) at its right, and under the title a meta row in `label` and `text-subtle`, 4 px between the rows. The ⋯ button SHALL be drawn only when the page has actions for the person. The link to the parent SHALL go to the parent's route.

#### Scenario: View data

- **WHEN** an admin and an editor open View data of a source
- **THEN** both see the link “Sources” with a chevron, the title (the source's name) and a meta row; the admin has the ⋯ button and the editor has none

## MODIFIED Requirements

### Requirement: Dashboard card text

The text SHALL be two lines, `space-1` apart. Line 1: the name (`title`, one line, ellipsis), the lock if restricted (12 px, `text-subtle`), and at the right the relative update time (`label`, `text-subtle`), never cut. Line 2: the source's name (`label`, `text-muted`), cut in the middle (“Dashboard card tooltips”), and at the right the widget count (`label`, `text-subtle`) or the warning; a dashboard with no widget has nothing there. A match line is a third line.

#### Scenario: A long name and source on a narrow card

- **GIVEN** a card 320 px wide, restricted, with a long name, a source name of 60 characters and 2 of 4 widgets to fix
- **WHEN** it is shown
- **THEN** it has two lines: the lock, the whole time and the whole warning show, the name ends with an ellipsis and the source keeps its start and end

#### Scenario: A click on the time, the lock or the source

- **WHEN** a person clicks the time, the lock or the source name of a card
- **THEN** the dashboard opens, in a new tab with Ctrl, Cmd or the middle button

### Requirement: Relative time

A time shown as "ago" SHALL be written by one function, from the person's local time zone, in the words of "Relative time words": a dashboard's update time, a source's "Uploaded", "Updated" and "Connected", a version, a History entry and an alert's check time. The full date and time SHALL stay in the `title` of its element, as "4 Dec 2026, 14:30" ("date-formats"), never by the browser's locale; on a dashboard card it is in a Tooltip ("Dashboard card tooltips").

#### Scenario: Minutes and hours

- **GIVEN** it is 14:30 on 18 Nov
- **WHEN** the times are 14:10, 11:45 and 09:00 on 18 Nov
- **THEN** they read "20 min ago", "2 h ago" and "5 h ago"

#### Scenario: Across midnight

- **GIVEN** it is 00:30 on 18 Nov
- **WHEN** the times are 00:05 and 23:50 on 17 Nov and 22:00 on 17 Nov
- **THEN** they read "25 min ago", "40 min ago" and "Yesterday"

#### Scenario: Days and dates

- **GIVEN** it is 18 Nov 2026
- **WHEN** the times are 16 Nov, 11 Nov, 10 Nov 2026 and 10 Nov 2025
- **THEN** they read "2 days ago", "7 days ago", "10 Nov" and "10 Nov 2025"

#### Scenario: Under a minute

- **WHEN** a time is 0 and 59 seconds before the clock
- **THEN** it reads "just now", so the cards say "Uploaded just now", "just now" (a dashboard) and "Connected just now"

#### Scenario: The future

- **WHEN** a time is 3 minutes after the browser's clock
- **THEN** it reads "just now"

#### Scenario: Design-system examples

- **WHEN** the `DashboardCard` story and tests show a card updated under a minute ago
- **THEN** its time reads "just now"

#### Scenario: The tooltip of an update time

- **GIVEN** it is 4 Dec 2026 and a dashboard card says "1 h ago"
- **WHEN** the person hovers the time and the dashboard was updated at 14:30 local time
- **THEN** the card's tooltip reads "Updated 4 Dec 2026, 14:30", `dateTime` holds the ISO instant and a screen reader reads "Updated 1 h ago"

### Requirement: Page header

Every page SHALL have a page header whose title is the page's `h1`. On the list pages of "List page layout" (Dashboards, Sources, Monitoring) and on Settings the header SHALL NOT be drawn: the `h1` is visually hidden and the page's action is in the toolbar row or the empty state; Settings has no page action. A visible title SHALL be in the `page-title` style (24/32 px, weight 500, letter spacing -1%). After a navigation the `h1` SHALL take focus. A nested page follows "Nested page header".

#### Scenario: A top-level page

- **WHEN** an admin opens Sources with at least one source
- **THEN** no title is drawn, the `h1` "Sources" is visually hidden, and "Add source" is at the right of the toolbar row; on `#/settings/general` no title is drawn either, and the `h1` "Settings" is visually hidden

#### Scenario: A nested page

- **WHEN** a person who is not an admin opens View data of a source
- **THEN** the header has the link "Sources" with a chevron, the title (the source's name) and a meta row, and no ⋯ button because the page has no action for them

#### Scenario: Focus

- **WHEN** the person follows the link "Dashboards" of a dashboard page
- **THEN** the Dashboards page's `h1` has focus
