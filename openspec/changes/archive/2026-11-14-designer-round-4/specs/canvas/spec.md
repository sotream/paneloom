## ADDED Requirements

### Requirement: A cancelled widget looks like the empty state

A widget whose run the person cancelled SHALL be drawn in the shell's `empty` state, centred, with the title "Query cancelled", the detail "You stopped it after <n> s." and "Retry" as the footer action, and no new shell state SHALL exist. `<n>` SHALL be the whole seconds the run had been going (rounded, at least 1); a widget cancelled before its run started SHALL read "You stopped it." Retry SHALL run the widget again. The cancelled widget SHALL NOT show rows of an earlier result, the table toggle or the filter note. Cancelling the refine form ("Edit with AI") SHALL abort that request only: the widget, its saved version and its data SHALL stay as they were and the card SHALL NOT show the cancelled state.

#### Scenario: Cancelled after four seconds

- **WHEN** a widget has been running for 4.2 s and the person chooses "Cancel query"
- **THEN** its body is centred with "Query cancelled" and "You stopped it after 4 s.", and its footer has "Retry"

#### Scenario: Cancelled at once

- **WHEN** the run is cancelled after 0.3 s
- **THEN** the detail reads "You stopped it after 1 s."

#### Scenario: Cancelled while queued

- **WHEN** a widget that has not started is cancelled
- **THEN** the detail reads "You stopped it."

#### Scenario: Retry

- **WHEN** the person chooses "Retry"
- **THEN** the widget runs again and shows the loading state

#### Scenario: A re-run that is cancelled

- **WHEN** a widget that had a result is run again for a changed filter and the person cancels it
- **THEN** it shows "Query cancelled" and not the earlier rows

#### Scenario: A refine that is cancelled

- **WHEN** the person chooses "Cancel" while "Applying the change..." shows in the refine form
- **THEN** the request is aborted, no version is saved, and the widget and its data are unchanged
