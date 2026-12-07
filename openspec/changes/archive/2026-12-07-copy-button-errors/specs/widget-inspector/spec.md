## MODIFIED Requirements

### Requirement: Copy button

`CopyButton` SHALL be a secondary button by default and SHALL take `variant` `"ghost"`, which draws it as a ghost button with no border (the `copy` icon stays); in both it SHALL call `getText`, write the result to the clipboard and show the `check` icon and "Copied" for 2000 ms in a `role="status"`. When `navigator.clipboard` is missing or the write rejects it SHALL show "Couldn’t copy" in the `role="status"` text, in the `caption` text style and the `status-error` colour, and SHALL NOT show "Copied" or throw. That text SHALL stay until the next click on the button (a new click clears it), as the "Copied" text does not. The text when `getText` itself fails stays the `loadFailed` prop, or "Couldn’t copy" when the prop is not given. `CopyButton` SHALL take an optional `onFailed` callback, called once for each failed copy (a failed clipboard write, or a failed `getText` without `loadFailed`), an optional `onCopied` callback, called once for each successful copy (after "Copied" is set), and an optional `quietFailure` flag; with `quietFailure` it SHALL show no text for a failed copy and leave the message to the caller. All three are off by default; a callback that throws SHALL NOT change what the button shows.

#### Scenario: Copied

- **WHEN** `getText` resolves and the clipboard accepts it
- **THEN** "Copied" shows, and is gone after 2 s

#### Scenario: Ghost

- **WHEN** a `CopyButton` is rendered with `variant` "ghost" and `size` "sm"
- **THEN** it is a ghost `s` button with the `copy` icon and no border, and copies and shows "Copied" as above

#### Scenario: Clipboard denied

- **WHEN** the clipboard write rejects, or `navigator.clipboard` is undefined
- **THEN** "Couldn’t copy" shows in `caption` and `status-error`, the old sentence "Could not copy. Select the text and copy it by hand." shows nowhere, and "Copied" does not

#### Scenario: The error stays until the next click

- **WHEN** a copy has failed and 10 s pass
- **THEN** "Couldn’t copy" is still shown; a click that succeeds replaces it with "Copied", a click that fails again shows it again

#### Scenario: A failure the caller shows

- **WHEN** a `CopyButton` with `quietFailure` and `onFailed` is rendered and the clipboard write rejects
- **THEN** `onFailed` is called once, and the status text next to the button stays empty

#### Scenario: Load failed

- **WHEN** `getText` rejects and `loadFailed` is "Couldn’t load the text"
- **THEN** the status text is "Couldn’t load the text", as before
