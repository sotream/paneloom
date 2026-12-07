## ADDED Requirements

### Requirement: Share when Copy link fails

In the Share dialog of a dashboard, when "Copy link" fails (the clipboard is missing or refuses the write), the dialog SHALL NOT show text next to the button (the button is a `CopyButton` with `quietFailure`). Between the body and the footer it SHALL show, in `role="status"`, the sentence "Couldn’t copy. Select the link and copy it by hand." in the `label` text style and `status-error`, and under it, `space-2` apart, a read-only `TextField` holding the dashboard's address, named "Dashboard link" (visually hidden label), with its whole text selected and focus left on the "Copy link" button. The block SHALL stay until the dialog closes or a later "Copy link" succeeds, which shows "Copied" next to the button as before and removes the block. A second failed click SHALL keep the block and select the link again. The block SHALL NOT appear in the dialog of a source (it has no "Copy link"), and nothing is sent to the server. The "Copied" state and its two seconds, and the `loadFailed` texts of other callers, stay as they are.

#### Scenario: Copy link fails

- **WHEN** the person presses "Copy link" and the clipboard write rejects
- **THEN** above the footer "Couldn’t copy. Select the link and copy it by hand." shows in `label` and `status-error`, under it a read-only field holds the dashboard link with the text selected, and no text shows next to the button

#### Scenario: Then it works

- **WHEN** the block is shown and the person presses "Copy link" again and the clipboard accepts it
- **THEN** the block is gone and the button shows its copied state with "Copied" for 2 s

#### Scenario: The field is only for reading

- **WHEN** the block is shown and the person types in the field
- **THEN** the value does not change, the field is in the tab order, and a screen reader hears the sentence when it appears

#### Scenario: A source

- **WHEN** the access dialog of a source is open
- **THEN** it has no "Copy link", no such sentence and no such field
