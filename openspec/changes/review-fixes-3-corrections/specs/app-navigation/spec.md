## MODIFIED Requirements

### Requirement: Empty pages

An empty Dashboards or Sources page SHALL show an `EmptyState` under the page header: a 48 px tile (`surface-sunken`, `radius-widget`, a 24 px `icon-muted` icon: `layout-grid` for Dashboards; the Sources page has no tile, see "The empty Sources page"), 16 px below it the heading in `heading` (16/24, weight 500; pending the token export), 4 px under it one line in `body` and `text-muted`, and 16 px below those the action buttons; it SHALL be at most 440 px wide, at the left of the page, `space-8` under the header. For Dashboards it SHALL read "Build your first dashboard" and "Describe what you want to see. Paneloom picks the widgets and shows the query behind every number." with a primary "New dashboard" button for an editor and an admin; with no source an admin SHALL read "Add your data" with the Sources text of "The empty Sources page" and a primary "Add your data" button to `#/sources`, and an editor who is not an admin SHALL read "No data yet" and "Ask an admin to connect a database or upload a CSV file. Then you can create dashboards here." with no button (only an admin can add a source). A person who cannot act SHALL see the heading and a line and no button: on Dashboards a viewer reads "No dashboards yet" and "Dashboards your team creates will appear here."; on Sources a person who is not an admin reads "No sources yet" and only the first sentence, "Ask an admin to connect a database or upload a CSV file." ("The empty Sources page").

#### Scenario: Dashboards

- **WHEN** an editor opens Dashboards with a source and no dashboard
- **THEN** the page shows the tile, "Build your first dashboard", the line and a primary "New dashboard" button

#### Scenario: No button without the role

- **WHEN** a viewer opens an empty Dashboards page
- **THEN** the heading "No dashboards yet", the line "Dashboards your team creates will appear here." and no button show

#### Scenario: An editor with no source

- **WHEN** an editor who is not an admin opens an empty Dashboards page and there is no source
- **THEN** the heading "No data yet", the line "Ask an admin to connect a database or upload a CSV file. Then you can create dashboards here." and no button show

#### Scenario: Left-aligned

- **WHEN** the empty page is shown in a 1440 px window
- **THEN** the state starts at the page's left edge and is at most 440 px wide

## ADDED Requirements

### Requirement: Relative time

A time shown as "ago" (a dashboard's update time, a source's "Uploaded" and "Connected", a version and a History entry) SHALL be written by one function, from the person's local time zone: under 1 minute "just now"; under 1 hour "<n> min ago" (n whole minutes, 1 to 59); at least 1 hour and on the same calendar day "<n> h ago" (n whole hours); on the day before "Yesterday" (the boundary is midnight in the person's zone, not 24 hours: 2 hours before can already be "Yesterday"); 2 to 7 calendar days before "<n> days ago"; earlier a date as "Nov 12" (the English month abbreviation and the day, without a leading zero; the year is added, "Nov 12, 2025", when it is not the current year). A time in the future (a clock that differs from the server's) SHALL read "just now". The full date and time SHALL stay in the `title` of the element where it already is.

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
- **THEN** they read "2 days ago", "7 days ago", "Nov 10" and "Nov 10, 2025"

#### Scenario: Under a minute

- **WHEN** a time is 0 and 59 seconds before the clock
- **THEN** it reads "just now", so a card says "Uploaded just now", "Updated just now" and "Connected just now"

#### Scenario: The future

- **WHEN** a time is 3 minutes after the browser's clock
- **THEN** it reads "just now"
