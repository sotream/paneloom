## MODIFIED Requirements

### Requirement: A widget too expensive to run

A widget whose run fails with the backend code `query_too_expensive` (`422`) SHALL show the code `E_QUERY_TOO_EXPENSIVE` and a sentence built from the answer's `reason`, `estimated` and `limit` with the app's own number formatting, with the same words as the server's message: "This query is expected to sort or group about 12 million rows. The limit is 5 million. Narrow the period or add a filter." for `rows`, "This query is expected to be very heavy for the data source. Narrow the period or add a filter." for `cost`, with no number (a person cannot act on a cost figure; `rows` keeps its numbers). When `reason`, `estimated` or `limit` is missing or not a number, the sentence SHALL be "This query is too heavy to run. Narrow the period or add a filter." The widget SHALL be in its existing error state, and its footer action SHALL be "Ask AI to fix" (a `ghost` Button of size `s` with the `sparkles` icon, see `canvas` "Ask AI to fix a broken widget") instead of Retry, which selects the widget, opens Ask AI and puts "This query is too heavy. Use a shorter period." in its field without sending it; the code is hidden in a widget two rows high or less (`canvas`, "A widget two rows high hides its error code"); a person who cannot edit (a viewer) SHALL see the text only, with no button and no footer. Retry is not offered for this refusal (the same run would be refused again); nothing is retried by itself, and the sentence does not name a variable, a table or the plan. Raw server text SHALL NOT be shown. The table `Widget error codes` of `docs/ui.md` has the row.

#### Scenario: Rows

- **WHEN** the run fails with `422` `query_too_expensive`, `reason` `rows`, `estimated` 12000000, `limit` 5000000
- **THEN** the widget shows `E_QUERY_TOO_EXPENSIVE` and "This query is expected to sort or group about 12 million rows. The limit is 5 million. Narrow the period or add a filter.", and an "Ask AI to fix" button and no Retry

#### Scenario: Cost

- **WHEN** the run fails with `reason` `cost`, `estimated` 1200000, `limit` 1000000
- **THEN** the sentence is "This query is expected to be very heavy for the data source. Narrow the period or add a filter." and contains no digit

#### Scenario: Edit widget and a viewer

- **GIVEN** the refused widget
- **WHEN** an editor presses "Ask AI to fix"
- **THEN** Ask AI opens with the request in its field, the inspector stays closed and no run is sent
- **WHEN** the person is a viewer
- **THEN** the widget shows the text and no button

#### Scenario: A filter

- **GIVEN** the refused widget on a dashboard with a date-range filter
- **WHEN** the range is narrowed
- **THEN** the widget runs with the range and shows its rows when the answer is `200`

#### Scenario: Incomplete answer

- **WHEN** the run fails with `query_too_expensive` and no `estimated`
- **THEN** the widget shows `E_QUERY_TOO_EXPENSIVE` and "This query is too heavy to run. Narrow the period or add a filter."

