## ADDED Requirements

### Requirement: The Query tab has an Export data section

The Query tab of every widget that is not a Filter SHALL end, after Parameters and before the read-only note, with a section headed "Export data" (a viewer sees it too: the Query tab is the viewer's). It SHALL say "Download the rows of this widget, with the dashboard filters you chose. At most <limit> rows." (`<limit>` the widget's `query.limit`) and have two buttons, "Download CSV" and "Download Excel" (design-system `Button`, secondary, size s, the `download` icon; no icon-only button). No icon SHALL be added to the widget header. The buttons SHALL call `POST /dashboards/{id}/widgets/{widgetId}/export?format=csv|xlsx` with `{ filters }`, the dashboard filters that have a value (those Copy for AI and Copy SQL already carry; none when none is chosen), through the app's own request code, so that the CSRF header of a cookie session or the bearer token of token mode is sent. The answer SHALL be read as a Blob, the file name taken from `Content-Disposition` (`filename*`, else `filename`), and saved by a detached `<a download>` whose object URL is revoked after 10 seconds. A form post SHALL NOT be used.

While a download runs both buttons SHALL be disabled and `aria-busy`, the pressed button SHALL read "Preparing...", a `role="status"` line SHALL say "Preparing your file. This can take a few seconds." and a "Cancel" button SHALL abort the request. When it ends the status SHALL read "Downloaded <file name>. <n> rows." (`<n>` from `X-Paneloom-Rows`, grouped as the app groups numbers); when `X-Paneloom-Truncated` is `true` a `warning` Notice SHALL say "The file has the first <n> rows. The result is longer than the limit of this service." A failure SHALL show an `error` Notice (an alert) with one sentence by status and never the raw error: `429` "Too many downloads in a short time. Wait a moment and try again."; `422` `query_rejected` "This query can't be run on the source as it is. Try editing the widget."; `504` "The query took too long. Nothing was downloaded."; `502` "The data source could not be reached."; `404` "This widget no longer exists."; a network failure or a body that stops "The file could not be downloaded. Check your connection and try again."; anything else "The file could not be created. Try again." Focus SHALL stay on the pressed button, and a second download SHALL NOT start while one runs.

#### Scenario: A viewer downloads a CSV

- **GIVEN** a viewer, a chart widget with the filter "Plan is Pro" chosen, and a cookie session
- **WHEN** the viewer presses "Download CSV"
- **THEN** one `POST` is made to the export route with `format=csv`, the `x-paneloom-csrf` header and the body `{ filters: [{ filterId, value }] }`, an `<a download>` with the name from the header is clicked, and the status reads "Downloaded <name>. <n> rows."

#### Scenario: Token mode

- **WHEN** the app is in token mode and the button is pressed
- **THEN** the call carries `Authorization: Bearer <token>` and no CSRF header

#### Scenario: Busy and cancel

- **GIVEN** a download that has not finished
- **WHEN** the section is looked at, and then "Cancel" is pressed
- **THEN** both buttons are disabled with `aria-busy`, the pressed one reads "Preparing...", the status line is shown, and Cancel aborts the request, clears the status and enables the buttons with no Notice

#### Scenario: A cut file

- **WHEN** the answer has `X-Paneloom-Truncated: true` and `X-Paneloom-Rows: 10000`
- **THEN** the warning "The file has the first 10,000 rows. The result is longer than the limit of this service." is shown

#### Scenario: Failures in plain words

- **WHEN** the export answers `429`, `422` `query_rejected`, `504`, `502`, `404`, a network error, and `500`
- **THEN** the Notice shows the sentence of that status, and none shows an error code, a status number or raw text

#### Scenario: A Filter widget

- **WHEN** the inspector is open on a Filter widget
- **THEN** there is no Export data section

#### Scenario: The header is unchanged

- **WHEN** a widget header is rendered
- **THEN** its icons are, in order, Show as table (where present), the divider, Show query and Edit, and no export control

#### Scenario: Keyboard and narrow screens

- **WHEN** the section is reached by keyboard, and the inspector is the full-screen sheet at 360 px
- **THEN** both buttons are reachable in tab order after the Parameters, focus is visible, nothing is cut, and the page does not scroll sideways
