## MODIFIED Requirements

### Requirement: Relative time

A time shown as "ago" SHALL be written by one function, from the person's local time zone. This covers:

- a dashboard's update time;
- a source's "Uploaded" and "Connected";
- a version;
- a History entry;
- an alert's check time ("checked 4 min ago").

The function SHALL write:

- under 1 minute: "just now";
- under 1 hour: "<n> min ago" (n whole minutes, 1 to 59);
- at least 1 hour and on the same calendar day: "<n> h ago" (n whole hours);
- on the day before: "Yesterday". The boundary is midnight in the person's zone, not 24 hours: 2 hours before can already be "Yesterday";
- 2 to 7 calendar days before: "<n> days ago";
- earlier: a date as "12 Nov" (the day without a leading zero, then the English month abbreviation, "date-formats" "A day"). The year is added, "12 Nov 2025", when it is not the current year ("date-formats" "The year").

A time in the future (a clock that differs from the server's) SHALL read "just now". The full date and time SHALL stay in the `title` of the element where it already is, written as "4 Dec 2026, 14:30" ("date-formats" "A date with a time", the year always, 24-hour time in the viewer's time zone), never by the browser's locale ("12/4/2026, 2:30:00 PM").

The design system's examples of such a time (doc comments, stories and tests) SHALL use these words: "Updated just now" and "2 days ago", never "Updated now" or "2 d ago".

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
- **THEN** it reads "just now", so a card says "Uploaded just now", "Updated just now" and "Connected just now"

#### Scenario: The future

- **WHEN** a time is 3 minutes after the browser's clock
- **THEN** it reads "just now"

#### Scenario: Design-system examples

- **WHEN** the `DashboardCard` story and tests show a card updated under a minute ago
- **THEN** its meta line reads "… · Updated just now"

#### Scenario: The tooltip of an update time

- **GIVEN** it is 4 Dec 2026 and a dashboard card says "Updated 1 h ago"
- **WHEN** the person hovers the time and the dashboard was updated at 14:30 local time
- **THEN** the `title` of its `time` element reads "4 Dec 2026, 14:30" and `dateTime` holds the ISO instant
