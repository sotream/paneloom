## MODIFIED Requirements

### Requirement: The danger dialog

A `danger` dialog SHALL be for something that deletes or revokes. Its title SHALL name the action and the thing in curly quotes, "Delete “<name>”?" or "Revoke “<name>”?" (U+201C and U+201D around the name as the person wrote it, never straight quotes). Its body SHALL be one paragraph in `body` text (13/20, `text-muted`) in which the name of what goes, when the body names it, is in `body-strong` (Medium 13/20) and `text-default`, set in a `strong` element, and SHALL end with the sentence "This can’t be undone." (U+2019). Its main button SHALL be the `danger` `Button` and SHALL say what happens ("Delete dashboard", "Revoke token", "Delete source and 2 dashboards"). The paragraph SHALL be what `aria-describedby` names. Focus starts on Cancel.

- A dashboard: title "Delete “<title>”?", body "The dashboard and its version history will be deleted. This can’t be undone." (no name in it, so no `strong`), button "Delete dashboard".
- An API token: title "Revoke “<name>”?", body "Apps and scripts using **<name>** will lose access immediately. This can’t be undone.", button "Revoke token".
- A source: see `source-delete-cascade`.

#### Scenario: A dashboard

- **WHEN** the person opens the delete dialog of the dashboard "Q3 sales"
- **THEN** it is an alert dialog named "Delete “Q3 sales”?", the paragraph reads "The dashboard and its version history will be deleted. This can’t be undone.", the footer holds "Cancel" then the `danger` button "Delete dashboard", and Cancel has focus

#### Scenario: A token

- **WHEN** the person presses "Revoke nightly"
- **THEN** an alert dialog "Revoke “nightly”?" opens with "Apps and scripts using nightly will lose access immediately. This can’t be undone.", "Cancel" then the `danger` button "Revoke token", and Cancel has focus

#### Scenario: Curly quotes

- **WHEN** a name is `5" screens`
- **THEN** the title is `Delete “5" screens”?` and the name in a body that has one (the token's) is unchanged

### Requirement: The token dialog

A `token` dialog SHALL show a value that is shown once; its content is owned by `token-expiry-default`, and this requirement fixes the shell and the layout. Its title SHALL be "Access token created". Its body SHALL read "Copy it now and keep it somewhere safe. You won’t see it again: if you lose it, revoke it and create a new one." The value SHALL be in `TokenValue`: a row on `surface-sunken`, `radius-control`, `space-3` at the left, `space-2` at the right and above and below, `space-2` apart, the value in the `code` text style (Geist Mono 12/20) in `text-default`, on one line cut with an ellipsis, not a field and not masked. `TokenValue` MAY show a `Copy` button at the right (the design system's `CopyButton`, secondary, size `s`, the Lucide `copy` icon, which turns into a check and says "Copied" for a moment); where it does, it takes the initial focus. A `meta` line MAY follow the row, in the `label` style and `text-subtle` ("Role: editor · expires 17 Nov 2027"). The footer SHALL be one `primary` button, "Done". The value SHALL be in the DOM once, as the text of the row, and in no attribute (no `title`, no `aria-label`), so it stays out of the DOM when the dialog is gone.

#### Scenario: The layout

- **WHEN** a `token` dialog is rendered with `Copy` and a meta line
- **THEN** it shows the title, the body, the row with the value and "Copy", the line "Role: editor · expires 17 Nov 2027", and "Done" at the right of the footer, and nothing else

#### Scenario: Copy

- **WHEN** the person presses "Copy"
- **THEN** the full value is on the clipboard and the button says "Copied" for 2 seconds

#### Scenario: The value is only in the row

- **WHEN** the dialog is open with the value `pnl-canary`
- **THEN** `pnl-canary` occurs once in `document.body.innerHTML`, as the text of the row; after "Done" it is not in it
