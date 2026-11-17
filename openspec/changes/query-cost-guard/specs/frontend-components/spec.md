## ADDED Requirements

### Requirement: A widget too expensive to run

A widget whose run fails with the backend code `query_too_expensive` (`422`) SHALL show the code `E_QUERY_TOO_EXPENSIVE` and a sentence built from the answer's `reason`, `estimated` and `limit` with the app's own number formatting, with the same words as the server's message: "This query is expected to sort or group about 12 million rows. The limit is 5 million. Narrow the period or add a filter." for `rows`, "This query is expected to be very heavy for the data source (estimated cost about 1.2 million; the limit is 1 million). Narrow the period or add a filter." for `cost`. When `reason`, `estimated` or `limit` is missing or not a number, the sentence SHALL be "This query is too heavy to run. Narrow the period or add a filter." The widget SHALL be in its existing error state with the Retry button, which sends the same run again; nothing is retried by itself, and the sentence does not name a variable, a table or the plan. Raw server text SHALL NOT be shown. The table `Widget error codes` of `docs/ui.md` has the row.

#### Scenario: Rows

- **WHEN** the run fails with `422` `query_too_expensive`, `reason` `rows`, `estimated` 12000000, `limit` 5000000
- **THEN** the widget shows `E_QUERY_TOO_EXPENSIVE` and "This query is expected to sort or group about 12 million rows. The limit is 5 million. Narrow the period or add a filter.", and a Retry button

#### Scenario: Cost

- **WHEN** the run fails with `reason` `cost`, `estimated` 1200000, `limit` 1000000
- **THEN** the sentence is "This query is expected to be very heavy for the data source (estimated cost about 1.2 million; the limit is 1 million). Narrow the period or add a filter."

#### Scenario: Retry and a filter

- **GIVEN** the refused widget on a dashboard with a date-range filter
- **WHEN** Retry is pressed with no change, and then the range is narrowed
- **THEN** the first sends the same run again and shows the error again if the answer is the same, the second runs the widget with the range and shows its rows when the answer is `200`

#### Scenario: Incomplete answer

- **WHEN** the run fails with `query_too_expensive` and no `estimated`
- **THEN** the widget shows `E_QUERY_TOO_EXPENSIVE` and "This query is too heavy to run. Narrow the period or add a filter."
