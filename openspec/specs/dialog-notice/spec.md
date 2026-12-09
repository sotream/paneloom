# dialog-notice Specification

## Purpose
TBD - created by archiving change dialog-notice. Update Purpose after archive.

## Requirements

### Requirement: Dialog shell

The design system SHALL provide `Dialog` `{ type, title, onClose, dirty?, describedBy?, role?, children }`, a modal over the scrim, with one shell for all seven types. The scrim SHALL fill the viewport, be `surface-scrim` (a token; light 40 % of `text-default`, dark 60 % black), stack at `--z-modal` and centre the box. The box SHALL be `surface-popover`, with a 1 px `border-strong` border, `radius-widget`, `shadow-popover` (`effect-shadow-popover`), `space-5` padding on all sides and `space-4` between its blocks (a column), `text-default` text and `--ring-offset` set to `surface-popover`. Its width SHALL be 440 px for `confirm`, `danger` and `token` and 480 px for `connect`, `upload`, `list` and `share`, never wider than the scrim's content box (the scrim has `space-4` padding, so on a phone the box is full width with 16 px margins). The box SHALL never be taller than the viewport (`max-height: 100%`) and SHALL never scroll as a whole, for every type, as the `report` dialog already does: the header and the footer stay in place and only the body between them scrolls. The body is the design-system `DialogBody`; every dialog of the app SHALL put what lies between its header and its footer (texts, fields, lists and the `Notice`s above the footer) in one `DialogBody`. The body SHALL end above the footer, `space-4` from it. While the body can scroll (its content is taller than the room it has), a 1 px `border-default` line SHALL be drawn above the footer, across the width of the box's content, and the footer's top padding SHALL be `space-4`; with nothing to scroll there is no line and the padding stays `space-1`. A dialog with no footer (Version history) scrolls its body to the bottom of the box and draws no line. The header SHALL be a row, `space-2` apart, with the title taking the free width and the close button at the right end. The title SHALL be an `h2` in the `title` text style (Medium 14/20) in `text-default`; it names the dialog (`aria-labelledby`). A `form` that is a direct child of the box SHALL be a column with the same `space-4` gap, so the body and the footer inside it are laid out like the box's own blocks, and it SHALL take the box's free height so its body can scroll. Every length, colour, radius, shadow, text style, duration and curve SHALL be a token variable; the widths 440 and 480 and the stacking number have no token and SHALL be named custom properties in `dialog.css`.

#### Scenario: The box

- **WHEN** a `Dialog` of type `danger` is rendered in the light theme
- **THEN** its box is 440 px wide with the padding, gap, border, radius and shadow above, its title is an `h2` named by the dialog, and the scrim behind it is `surface-scrim`

#### Scenario: Widths

- **WHEN** one dialog of each type is rendered
- **THEN** `confirm`, `danger` and `token` are 440 px wide and `connect`, `upload`, `list` and `share` 480 px

#### Scenario: A phone

- **WHEN** the viewport is 375 px wide
- **THEN** the box is 343 px wide (full width with 16 px margins) and nothing scrolls horizontally

#### Scenario: A tall dialog

- **WHEN** the content of a `danger`, a `connect` or a `report` dialog is taller than the viewport
- **THEN** the box is not taller than the viewport and does not scroll; its header and footer stay visible, its `DialogBody` scrolls, a 1 px `border-default` line is drawn above the footer, and the scrim does not scroll

#### Scenario: A short dialog

- **WHEN** the content of a dialog fits
- **THEN** nothing scrolls and there is no line above the footer

#### Scenario: A form inside

- **WHEN** a `form` holding a `DialogBody` with fields and a `DialogFooter` is the child of the box
- **THEN** the body and the footer are `space-4` apart, as the blocks of the box are

### Requirement: The close button

Every type except `token` SHALL have in its header an `IconButton` with the Lucide `x` icon (`CloseIcon`), 28 x 28 (`size-control-s`), `radius-control`, accessible name "Close" and a tooltip with the same text (the rule of `IconButton`), which calls `onClose`. `token` SHALL have no close button.

#### Scenario: Close

- **WHEN** a `connect` dialog is open and the person presses the button named "Close"
- **THEN** `onClose` is called once

#### Scenario: The token dialog

- **WHEN** a `token` dialog is rendered
- **THEN** it has no button named "Close" and no `x` icon

### Requirement: The five types

The `type` SHALL decide the role, the close rules and the initial focus, and nothing else about the shell (the seven types of this table; the alert types `report`, `webhook` and `webhook-secret` belong to `alert-components`):

| type | role | Escape | scrim click | initial focus |
| --- | --- | --- | --- | --- |
| `confirm` | `alertdialog` | closes | closes | Cancel |
| `danger` | `alertdialog` | closes | closes | Cancel |
| `connect` | `dialog` | closes | closes while `dirty` is false (see below) | the first field |
| `upload` | `dialog` | closes | closes while `dirty` is false | the first field (the file control) |
| `token` | `dialog` | does nothing | does nothing | the `Copy` button when present, else the primary button of the footer |
| `list` | `dialog` | closes | closes | the "Close" button |
| `share` | `dialog` | closes | closes | the checked `Radio` of the mode |

All seven SHALL be `aria-modal="true"` and `tabIndex={-1}`, and `aria-describedby` SHALL name the text that explains the dialog when `describedBy` is given (`confirm`, `danger` and `token` give it). An element with `data-autofocus` inside the box SHALL take the initial focus before the rule above. `onClose` SHALL be required for every type except `token`, which does not accept it. "Cancel" means the first button of the footer, which is Cancel in `confirm`, `danger`, `connect` and `upload`. `list` has no footer and no dirty state: the scrim closes it, and its initial focus is the "Close" button, the first control in the box. `share` has no Cancel and no dirty state (every change is sent when it is made, so there is nothing to lose; its footer holds Copy link and Done, and the source access dialog only Done): the scrim and Escape close it, and its initial focus is the checked radio of the mode, the first field in the box; Escape while its `ComboboxMenu` or a level list is open closes that first (it took the key), and a second Escape closes the dialog.

#### Scenario: Roles

- **WHEN** a dialog of each type is rendered
- **THEN** `confirm` and `danger` have `role="alertdialog"`, `connect`, `upload`, `token`, `list` and `share` have `role="dialog"`, and each has `aria-modal="true"` and a name

#### Scenario: Focus of a destructive dialog

- **WHEN** a `danger` dialog opens
- **THEN** focus is on its Cancel button, not on the "Close" button and not on the danger button

#### Scenario: Focus of a form

- **WHEN** a `connect` dialog opens
- **THEN** focus is on the first field, not on the "Close" button

#### Scenario: Focus of a list

- **WHEN** a `list` dialog opens
- **THEN** focus is on its "Close" button

#### Scenario: Focus of a share dialog

- **WHEN** a `share` dialog opens on a restricted dashboard
- **THEN** focus is on the radio "Only people on the list", not on the "Close" button

#### Scenario: Focus of the token dialog

- **WHEN** a `token` dialog with no `Copy` button opens
- **THEN** focus is on "Done"

#### Scenario: Escape

- **WHEN** Escape is pressed in a `danger`, `confirm`, `connect`, `upload`, `list` or `share` dialog with no menu open inside it
- **THEN** `onClose` is called once, and in a `token` dialog it is not closed

### Requirement: Closing and focus

Escape SHALL close an open dialog (those types that close on it) from anywhere on the page, not only with focus inside: one `keydown` listener on the document, not handled twice; an overlay inside the dialog that took the key first (a menu: `preventDefault`) keeps it; and with stacked dialogs only the topmost closes. A click on the scrim SHALL close a dialog only when it is a click: the press and the release both on the scrim, so a drag that ends there does not. For `confirm` and `danger` the scrim click SHALL close. For `connect` and `upload` it SHALL close only while `dirty` is false (the form holds no typed value and no chosen file: the caller sets `dirty`); once the person has typed or chosen a file, a click on the scrim SHALL do nothing, so a stray click does not lose their input, while Escape, the "Close" button and Cancel still close. A `token` dialog SHALL be closed only by its own button. Focus SHALL stay inside the box (Tab and Shift+Tab wrap) and SHALL return to the element that had it when the dialog opened, at once on close and not after the fade. Nothing behind the dialog SHALL be clickable (the scrim stacks above the top bar, the chat button and the inspector).

#### Scenario: A pristine form and the scrim

- **WHEN** a `connect` dialog with `dirty` false is open and the scrim is clicked
- **THEN** `onClose` is called once

#### Scenario: A form with typed values and the scrim

- **WHEN** the person types a name in a `connect` dialog (`dirty` is true) and clicks the scrim
- **THEN** the dialog stays open with the name, and Escape then closes it

#### Scenario: A drag that ends on the scrim

- **WHEN** the press is inside the box and the release is on the scrim
- **THEN** nothing closes

#### Scenario: The token dialog

- **WHEN** a `token` dialog is open and Escape is pressed or the scrim is clicked
- **THEN** it stays open

#### Scenario: Escape without focus inside

- **WHEN** a dialog is open and focus is on `document.body`
- **THEN** Escape calls `onClose` once

#### Scenario: Stacked dialogs

- **WHEN** two dialogs are open and Escape is pressed
- **THEN** only the topmost closes

#### Scenario: Focus returns

- **WHEN** a dialog opened from a button closes
- **THEN** focus is on that button at once

#### Scenario: Tab wraps

- **WHEN** focus is on the last control of the box and Tab is pressed
- **THEN** focus moves to the first control of the box

### Requirement: Footer

`DialogFooter` SHALL be a row, `space-2` apart, `space-1` of extra padding above it (20 px above the buttons), right-aligned, holding the buttons in this order: Cancel (`secondary`) first and the main action last (`primary`, or `danger` for the confirm button of a `danger` dialog). `connect` MAY give a `start` slot: a ghost `Button` with the `plug-zap` icon (`PlugZapIcon`) at the left end with the free space between it and the other buttons (the place of "Test connection"); the other buttons stay at the right. `token` SHALL have the primary button only (no Cancel). A dialog SHALL show at most one `primary` or `danger` button. The buttons are `Button` of size `m` (32 px). A confirm button SHALL be disabled only while its request is in flight or while the dialog waits for something it needs, never because a field is empty.

#### Scenario: Order and side

- **WHEN** a `danger` dialog with "Cancel" and "Delete dashboard" is rendered
- **THEN** both buttons are at the right end of the footer, "Cancel" before "Delete dashboard" in the DOM and on screen, `space-2` apart, and "Delete dashboard" is the `danger` variant

#### Scenario: The left slot

- **WHEN** a `connect` footer has `start` "Test connection" (ghost), "Cancel" and "Connect"
- **THEN** "Test connection" is at the left end and "Cancel" then "Connect" at the right end

#### Scenario: The token footer

- **WHEN** a `token` dialog is rendered
- **THEN** its footer has one button, "Done", `primary`, at the right end

#### Scenario: Test connection has a plug-zap icon

- **WHEN** a `connect` footer has `start` "Test connection"
- **THEN** the button is ghost and its children are `PlugZapIcon` and "Test connection"

### Requirement: Motion of a dialog

A dialog SHALL appear and disappear as `widget-animations` says (the scrim fades in and the box scales from 0.98 to 1 while fading in over `--motion-duration-slow` with `--motion-ease-enter`; it disappears over `--motion-duration-fast` with `--motion-ease-exit`) and as `reduced-motion` says (only a fade, over `--motion-duration-fast`, nothing scales). The callers unmount `Dialog` themselves, so on unmount `Dialog` SHALL clone its element as it does in the app today: the clone is marked closed, inert and hidden from assistive technology, takes no focus or click, keeps the values of its fields, and is removed when its animation ends (or after 300 ms); where nothing animates there is no clone. The motion rules move from the frontend stylesheet to `dialog.css` unchanged.

#### Scenario: A dialog opens

- **WHEN** a dialog opens
- **THEN** the scrim fades in and the box scales from 0.98 to 1 over `--motion-duration-slow`, and focus moves into the box at once

#### Scenario: A dialog closes

- **WHEN** a dialog is unmounted
- **THEN** a copy of it fades out over `--motion-duration-fast`, is not in the accessibility tree and cannot be focused or clicked, and is gone when the animation ends

#### Scenario: Reduced motion

- **WHEN** the person prefers reduced motion and a dialog opens
- **THEN** the scrim and the box only fade, over `--motion-duration-fast`, and nothing scales

### Requirement: The danger dialog

A `danger` dialog SHALL be for something that deletes or revokes. Its title SHALL name the action and the thing in curly quotes, "Delete “<name>”?" or "Revoke “<name>”?" (U+201C and U+201D around the name as the person wrote it, never straight quotes). Its body SHALL be one paragraph in `body` text (13/20, `text-muted`) in which the name of what goes, when the body names it, is in `body-strong` (Medium 13/20) and `text-default`, set in a `strong` element, and SHALL end with the sentence "This can’t be undone." (U+2019). Its main button SHALL be the `danger` `Button` and SHALL say what happens ("Delete dashboard", "Revoke token", "Delete source and 2 dashboards"). The paragraph SHALL be what `aria-describedby` names. Focus starts on Cancel.

- A dashboard: title "Delete “<title>”?", body "The dashboard and its version history will be deleted. This can’t be undone." (no name in it, so no `strong`), button "Delete dashboard". When the dashboard has alerts or reports (`jobs-api`, "Job counts for the delete dialogs"), the first sentence SHALL name them after the version history: "The dashboard, its version history, 2 alerts and 1 report will be deleted." ("… its version history and 2 alerts will be deleted." or "… its version history and 1 report will be deleted." when only one kind exists; "1 alert", "2 alerts", "1 report", "2 reports"; a count of zero is left out). The app SHALL start reading the counts when the ⋯ menu that holds Delete dashboard opens (a card on the Dashboards page, the dashboard page), and after the click on Delete dashboard the dialog SHALL wait for them at most 500 ms. Once the dialog is shown its text SHALL NOT change: counts that arrive after it opened are dropped. With no alerts or reports, or when the read failed or had not arrived in 500 ms, the body is the sentence above unchanged.
- An API token: title "Revoke “<name>”?", body "Apps and scripts using **<name>** will lose access immediately. This can’t be undone.", button "Revoke token".
- A source: see `source-delete-cascade`.

#### Scenario: A dashboard

- **WHEN** the person opens the delete dialog of the dashboard "Q3 sales"
- **THEN** it is an alert dialog named "Delete “Q3 sales”?", the paragraph reads "The dashboard and its version history will be deleted. This can’t be undone.", the footer holds "Cancel" then the `danger` button "Delete dashboard", and Cancel has focus

#### Scenario: A dashboard with alerts and a report

- **WHEN** the dashboard has 2 alerts and 1 report and the person opens its delete dialog
- **THEN** the paragraph reads "The dashboard, its version history, 2 alerts and 1 report will be deleted. This can’t be undone."

#### Scenario: A dashboard with one alert

- **WHEN** the dashboard has 1 alert and no report
- **THEN** the paragraph reads "The dashboard, its version history and 1 alert will be deleted. This can’t be undone."

#### Scenario: The counts cannot be loaded

- **WHEN** the count request fails, or has not answered 500 ms after the click on Delete dashboard
- **THEN** the dialog opens with the paragraph "The dashboard and its version history will be deleted. This can’t be undone." and the delete works as before

#### Scenario: Counts arrive late

- **WHEN** the dialog opened at 500 ms with today’s text and the counts arrive a moment later
- **THEN** the paragraph does not change

#### Scenario: A token

- **WHEN** the person presses "Revoke nightly"
- **THEN** an alert dialog "Revoke “nightly”?" opens with "Apps and scripts using nightly will lose access immediately. This can’t be undone.", "Cancel" then the `danger` button "Revoke token", and Cancel has focus

#### Scenario: Curly quotes

- **WHEN** a name is `5" screens`
- **THEN** the title is `Delete “5" screens”?` and the name in a body that has one (the token's) is unchanged

### Requirement: The confirm dialog

A `confirm` dialog SHALL be for a decision that is not destructive: a title that asks, a body paragraph in `body` text that says what follows (`aria-describedby`), "Cancel" first and the main action last as a `primary` button.

#### Scenario: The privacy question

- **WHEN** an admin turns "Send sample values to the model" on while the model is remote with the target "api.example.test"
- **THEN** an alert dialog "Send sample values to api.example.test?" opens with "Sample values will be sent to api.example.test.", the footer holds "Cancel" then the `primary` button "Turn on", and Cancel has focus

#### Scenario: Information only

- **WHEN** a dialog only shows information (Version history)
- **THEN** it is not a `confirm`: it is a `list` dialog (see "The list dialog"), because a `confirm` always asks a decision and has a footer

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

### Requirement: The connect and upload dialogs

`connect` and `upload` SHALL be forms: the header with the title and the "Close" button, the fields as `FormField` blocks `space-4` apart, a form-level `Notice` where the form has one, and the footer (Cancel first, the main action last, the `start` slot where there is one). Until `connect-postgres-structured` and `replace-csv-source` land they SHALL hold the fields that the app has today (Connect PostgreSQL: Key, Name, Connection URL, Schema, the currency select, the help text and the statement; Upload CSV: the file, Key, Name, the currency select, the help text), and the title SHALL stay "Connect PostgreSQL" and "Upload CSV". The main button SHALL be "Connect" and "Upload", `type="submit"` of the form. A form's failure `Notice` SHALL stay where it is today (at the top of the form) until those changes say otherwise.

#### Scenario: Connect

- **WHEN** the Connect PostgreSQL dialog is open
- **THEN** it is a `dialog` named "Connect PostgreSQL" 480 px wide, with a "Close" button, the present fields, and a footer with "Cancel" then the `primary` button "Connect"

#### Scenario: Upload

- **WHEN** the Upload CSV dialog is open
- **THEN** it is a `dialog` named "Upload CSV" 480 px wide, with a "Close" button, and a footer with "Cancel" then the `primary` button "Upload"

#### Scenario: Pristine and typed

- **WHEN** the Connect dialog is open with no typed value and the scrim is clicked
- **THEN** it closes; with a typed Name it does not

### Requirement: Notice

The design system SHALL provide `Notice` `{ tone?, title?, role?, children }`, an inline message in a page, a dialog or a panel (not a toast, not a widget state), with the tones `info` (default), `success`, `warning` and `error`. It SHALL be a row, top-aligned, `space-2` apart, `space-2` above and below and `space-3` at the sides, on `surface-sunken`, with `radius-control` and a 2 px left edge in the tone colour as its only border and no shadow. The first child SHALL be a 16 px (`size-icon`) Lucide icon in the tone colour, decorative (`aria-hidden`): `info` `circle-alert`, `success` `check`, `warning` `triangle-alert`, `error` `circle-alert`. The text column SHALL take the free width and break long words, with the optional `title` first (`body-strong`, `text-default`) and the message below it (`body`, `text-muted`), stacked, not on one line. The text SHALL stay `text-default` and `text-muted` in every tone: the tone colour is only the edge and the icon, and no tone is shown by colour alone because the icon differs (`info` and `error` share an icon and differ by the edge, the role and the words). A `Notice` SHALL have no close button and no action, and no outer margin (the container's gap spaces it). It SHALL have `role="status"` for `info` and `success` and `role="alert"` for `warning` and `error`; `role="none"` MAY be passed for text that is part of the page and present on load (it then has no role), and `status` or `alert` MAY be passed to override the tone's role for a reason stated at the call site. The icon SHALL add no text to the notice: its text content is the title and the message.

#### Scenario: The four tones

- **WHEN** one `Notice` of each tone is rendered with a title and a message
- **THEN** `info` has the icon `circle-alert`, `success` `check`, `warning` `triangle-alert` and `error` `circle-alert`, each on `surface-sunken` with a 2 px left edge and the icon in its tone colour, the title above the message

#### Scenario: Roles

- **WHEN** one `Notice` of each tone is rendered
- **THEN** `info` and `success` have `role="status"`, `warning` and `error` have `role="alert"`

#### Scenario: Text content

- **WHEN** `<Notice tone="error">Could not connect.</Notice>` is rendered
- **THEN** the alert's text content is exactly "Could not connect."

#### Scenario: Static text

- **WHEN** `<Notice role="none">The list is cut.</Notice>` is rendered
- **THEN** it has no role and the same look as an `info` notice

#### Scenario: No title

- **WHEN** a `Notice` has no `title`
- **THEN** only the message is shown, in `body` and `text-muted`, aligned with the icon's top

#### Scenario: Inside a dialog

- **WHEN** a `Notice` is the child of a `Dialog`
- **THEN** it is `surface-sunken` on the `surface-popover` box, takes the full width of the box and is `space-4` from the blocks around it

### Requirement: Colours of the Notice

The Notice SHALL use these colours and no other: `surface-sunken` (fill), `text-default` (title), `text-muted` (message), and for the edge and the icon `icon-muted` (`info`), `status-success` (`success`), `status-warning` (`warning`) and `status-error` (`error`). `status-success` and `status-warning` are not in the designer's token export yet (their values equal `data-semantic-favourable` and `data-semantic-threshold` in both themes). Until they are, `notice.css` SHALL read them as `var(--color-status-success, var(--data-semantic-favourable))` and `var(--color-status-warning, var(--data-semantic-threshold))`, in two named custom properties, each with a comment `TODO(token-export)` that the fallback is removed when the export has the tokens. A test SHALL fail when the export has either token and the fallback is still in `notice.css`. The stylesheet SHALL contain no colour literal, and the token export SHALL NOT be edited by hand. The pairs below SHALL be checked from the token files in both themes by `contrast.test.ts`: text at least 4.5:1 (`text-default` and `text-muted` on `surface-sunken`) and non-text at least 3:1 (each tone colour on `surface-sunken`, and `icon-muted` on `surface-popover` for the "Close" icon).

#### Scenario: Both themes

- **WHEN** the contrast test runs for the light and the dark theme
- **THEN** each pair meets its limit; a token change that breaks one fails the test and names the pair (measured today: text 14.5:1 and 7.4:1 light, 14.6:1 and 8.7:1 dark; the tone colours 7.4, 4.8, 4.3 and 5.1:1 light and 8.7, 7.1, 8.2 and 6.2:1 dark)

#### Scenario: No literals

- **WHEN** `notice.css` and `dialog.css` are scanned
- **THEN** they have no colour literal, no `opacity` and no duration or `cubic-bezier` literal, and a size literal only in named custom properties (the two widths, the 2 px edge)

#### Scenario: The fallback cannot go stale

- **WHEN** the token export gains `color.status-success`
- **THEN** the test that reads `notice.css` fails until the fallback is removed

### Requirement: A danger menu item has its icon on the right

`MenuItem` with `tone="danger"` SHALL draw its `icon` after the label, at the right end of the row (the label takes the free width, the icon is last, `space-2` apart), with the label and the icon in `status-error`; a `MenuItem` of the default tone keeps its icon before the label. A highlighted or focused danger item keeps the `surface-sunken` fill, and there is no selected state.

#### Scenario: Order

- **WHEN** a menu holds "Delete dashboard" with `icon={<TrashIcon />}` and `tone="danger"`
- **THEN** in the DOM and on screen the label comes first and the `trash-2` icon last, both in `status-error`

#### Scenario: Other items

- **WHEN** a default-tone item has an icon
- **THEN** the icon is before the label

### Requirement: Stories and checks

`Dialog` and `Notice` SHALL have Storybook stories: `Dialog` shows every type (`confirm`, `danger`, `connect`, `upload`, `token`, `list` and `share`) both on its own and over the scrim with page content behind it, with the `list` dialog (Version history) in its states A to D (a single version, many days, restoring, restore failed) and `VersionRow` in its states (current, restorable, restoring, disabled, long name), with the `share` dialog in the states of "The share dialog" (restricted, open, source is restricted, picking a person, change failed, role limits, level menu, and the source access dialog) and `GrantRow`, `Combobox`, `ComboboxMenu`, `MenuSection`, `MenuMessage`, `Radio` and `RadioOption` in their states, and `Notice` shows every tone with and without a title, with a long message and inside a dialog; both in the light and the dark theme through the toolbar. `MenuItem`'s danger item is in the existing `Menu` story. The story data SHALL NOT hold a value that looks like a real secret (the token is `pnl_example0000`-like text). The `a11y` job SHALL stay green without allowlist entries for a code defect, the layout check (four widths, both themes) SHALL stay green with a dialog open at 375 px and with a notice at every width, and `storybook.test.ts` (every exported component has a story) SHALL pass.

#### Scenario: Every type and tone

- **WHEN** the Storybook build is listed
- **THEN** there are stories for the seven dialog types (the `list` dialog in the states A to D, the `share` dialog in its states) and the four notice tones, each in the light and the dark theme, and the dialogs are also shown over the scrim

#### Scenario: The gates

- **WHEN** `pnpm check`, the `a11y` job and the layout check run
- **THEN** they pass without a new allowlist entry for a code defect

### Requirement: Every dialog and notice of the app uses them

The frontend SHALL have no `Dialog`, `Notice` or `ConfirmDelete` of its own markup: `src/ui` SHALL export the design-system `Dialog`, `DialogFooter`, `TokenValue` and `Notice` (screens import only from `src/ui`), and `ConfirmDelete` as a thin wrapper that builds a `danger` dialog (the title, the paragraph, the `danger` button, the error `Notice`, Cancel first). The twelve dialogs SHALL be: Connect PostgreSQL (`connect`), Upload CSV (`upload`), delete source, delete dashboard (the list and the dashboard page) and revoke token (`danger`), the privacy question of Settings and the restrict confirmation of a source (`confirm`), Version history (`list`, no footer), Share and source access (`share`) and token created (`token`). The old rules `.dialog`, `.backdrop`, `.dialog-list` (kept only if the source deletion list still uses it), `.notice*` and the dead `.notice li span` rule SHALL be removed from `ui.css`.

The `Notice` tones SHALL be renamed: `danger` to `error`, `warn` to `warning`, `info` and `success` unchanged. Every use SHALL be `error` except these: `info` (default): "The list is cut: the source has more tables than are shown." (`role="none"`, as now); `success`: "Settings saved." (twice); `warning`: "Your request and schema are sent to <target>." on Settings (`role="none"`: it is page text present on load and was `status` before, never an alert), the "The dashboard changed in the meantime..." notes in the canvas settings and history (an `alert` now: they follow a person's action), and, inside the source deletion dialog, "The dashboards changed. Check the list and confirm again." (an `alert` now: the dialog's content changed). "Loading sources..." is a loading state, not a message: it SHALL be a `p` with `role="status"`, not a `Notice`. The roles that change are those of `warn` (was `status`, now `alert`, except where `role="none"` is stated).

#### Scenario: One implementation

- **WHEN** `packages/frontend/src` is searched
- **THEN** it has no `className="backdrop"`, `className="dialog"` or `notice-` markup, and `Dialog`, `Notice` come from the design system

#### Scenario: The tones

- **WHEN** the frontend source is searched for `tone="danger"`, `tone="warn"` and the `warn` or `danger` members of the note types
- **THEN** none is found, and every `Notice` has one of `info`, `success`, `warning` and `error`

#### Scenario: Error text

- **WHEN** a failed load shows "The sources could not be loaded."
- **THEN** it is a `Notice` with `role="alert"` whose text content is exactly that sentence

#### Scenario: The remote model

- **GIVEN** `model.location` is `remote` and `allowRemote` is true
- **THEN** Settings shows the warning "Your request and schema are sent to <target>." and the screen has no `alert`

#### Scenario: The dialogs

- **WHEN** each of the twelve dialogs is opened in a test
- **THEN** its role, name, buttons in order and initial focus are those of the tables above, and none has the old class names

### Requirement: Colour literals in the dialog and notice code

A test SHALL read `dialog.css`, `notice.css` and the dialog and notice parts of `ui.css`, if any remain, and fail for a hex colour, `rgb(`, `rgba(`, `hsl(` or a named colour. A test SHALL also fail for a `var(--...)` that the token export or the data export does not define, except the two named fallbacks of "Colours of the Notice".

#### Scenario: A literal

- **WHEN** a stylesheet of the two components contains `#fff`
- **THEN** the test fails and names the file and the line

### Requirement: A menu item can have a leading icon

`MenuItem` SHALL take an optional `leadingIcon`, a 16 px icon before the label in every tone, in `icon-muted` (`status-error` in the `danger` tone), for menus where each item is a type (Add source: "CSV file", "PostgreSQL", "MySQL or MariaDB"). It SHALL be off by default and SHALL NOT change `icon`: a menu without `leadingIcon` SHALL render exactly as before, including the right-hand icon of a danger item. It SHALL be `aria-hidden`.

#### Scenario: A type menu

- **WHEN** a menu holds "CSV file" with `leadingIcon={<FileTextIcon />}`, "PostgreSQL" and "MySQL or MariaDB" with `leadingIcon={<DatabaseIcon />}`
- **THEN** each row shows its icon before the label in `icon-muted`, and the items keep role `menuitem` and their names

#### Scenario: Danger

- **WHEN** a danger item has `leadingIcon` and `icon={<TrashIcon />}`
- **THEN** the leading icon is first, the label next, the trash last, all in `status-error`

#### Scenario: Off by default

- **WHEN** an item has `icon` and no `leadingIcon`
- **THEN** it renders as before: `icon-default` before the label, or last in the danger tone

### Requirement: The list dialog

`Dialog` with `type="list"` SHALL be a dialog that shows a list the person can read and act on, used by Version history only. It SHALL be 480 px wide (the width of `connect`, never wider than the scrim's content box, so on a phone it is full width with 16 px margins), `role="dialog"`, `aria-modal="true"`, named by its title (`aria-labelledby`), with a header (the title "Version history" and the "Close" `IconButton`, the only button named "Close") and no footer. `onClose` is required. Escape and a click on the scrim SHALL close it (it has no `dirty` state), and the initial focus SHALL be on the "Close" button, which SHALL NOT open its tooltip (see `tooltip`, "A dialog’s focus moves do not open a tooltip"). Everything between the header and the bottom of the box SHALL be one `DialogBody` with a maximum height of 372 px (a named custom property in `dialog.css`: the number has no token); the body SHALL scroll when its content is taller, and the box SHALL never scroll as a whole ("Dialog shell"). Because there is no footer, no line is drawn at the end of the body.

The body SHALL hold, top to bottom, `space-4` apart: an optional `Notice` (see "Restore"), then one group per day. A group SHALL be a column with `space-1` between its parts: the day label, then the rows. The day label SHALL be in the `label` text style in `text-subtle`: "Today", "Yesterday", then the date as "15 Nov" (the day, then the English short month), with the year ("15 Nov 2025") when the year is not the current one; the day is the day of the version's time in the viewer's time zone, the same zone as the time in the row's meta. The rows SHALL be on `surface-sunken` with `radius-control`, with `space-1` (4 px) padding above the first row and below the last. The groups SHALL be `space-4` apart. Days SHALL be newest first and the rows inside a day newest first. While the list loads the body SHALL show the `Skeleton`, and when it cannot be loaded the error `Notice` "The history could not be loaded." (both as today), with no rows.

Restore SHALL have no confirmation step. A restore is a request that writes a new version, so the state before it stays one click away in the same list. Pressing "Restore" SHALL send the restore of that version (`POST /dashboards/:id/revert`). While it runs, the button of that row SHALL read "Restoring…" and be disabled, every other "Restore" SHALL be disabled, the dialog SHALL stay open, and Escape and the scrim SHALL still close it (the request is not cancelled by closing). When it succeeds, the dialog SHALL show the list again with the new version as the current row at the top (or in place of the restore row that was there, see below), and the dashboard behind the dialog SHALL show the restored version. The list SHALL keep its scroll position: the rows the person was looking at stay where they are on screen (the body is not scrolled to the top, and a row added above does not push them away), and the body SHALL NOT scroll at all when it was at the top. Focus SHALL move to the "Close" button, because the button that was pressed is gone. When it fails, the first block of the `DialogBody`, above the list, SHALL be an error `Notice` with the title "Couldn’t restore this version" and the message "The dashboard wasn’t changed. Check your connection and try again." (U+2019); the list and the other rows SHALL stay usable, and the `Notice` SHALL be removed when the next restore starts. A dashboard always has at least one version (`dashboard-versions`), so there is no empty state. With one version the list has only its row, the current one, and no "Restore".

The row of the version that was restored SHALL show the text "Restored" where its "Restore" button was (see "Version row"), and a restore of that version SHALL NOT be possible again. "Restored" SHALL be drawn from the server's answer, not from the dialog's memory: the versions list says it (`restoredUnchanged`, see `dashboard-versions`), so it is still there when the dialog is closed and opened again, and after a reload. It SHALL turn back into the "Restore" button as soon as the dashboard has changed in any way: a new version (a save, an edit, an AI turn, a restore of another version that does not replace this restore row), and also a change that adds no version, such as moving or resizing a widget, which saves the layout into the current version (issue 922). The list SHALL be read again whenever the dialog opens, so it shows the state of that moment. Several restores in a row SHALL leave one restore row at the top: when the dashboard has not changed since the last restore, a restore of another version replaces the restore row at the top (`dashboards-api`, "Versions and revert") instead of adding one, so the list shows one "Restored the version from …" row, for the version restored last, and "Restored" on the row of that version only. Any other new version in between, and any change of the dashboard in between, makes the next restore add a new row as before.

A person who holds less than `edit` on the dashboard (`access.level` of the dashboard view is `view`) SHALL see the list with no "Restore" button in any row; the "Current" and "Restored" words stay, and the right area of every row keeps its 84 px, empty where there is no "Restore". `POST /dashboards/:id/revert` needs `edit` on the dashboard (`dashboards-api`, "Versions and revert"; `resource-access`), so "edit" is the level this rule uses.

In the light and the dark theme the dialog SHALL use tokens only: `surface-popover`, `surface-sunken`, `border-default`, `border-strong`, `text-default`, `text-muted`, `text-subtle`, `icon-muted`, `space-*` and `radius-*`, with no colour, length or radius literal except the named custom properties (the 372 px, the 84 px right area of a row).

#### Scenario: A single version (state A)

- **GIVEN** a dashboard with one version
- **WHEN** Version history opens
- **THEN** a `dialog` named "Version history" 480 px wide (158 px high in the designer's frame) shows one group "Today" with one row that has the word "Current" and no "Restore", there is no footer and no empty state, and focus is on "Close"

#### Scenario: Many days (state B)

- **GIVEN** versions on today, yesterday, 15 Nov and a day of an earlier year
- **WHEN** Version history opens
- **THEN** the groups are labelled "Today", "Yesterday", "15 Nov" and the date with the year ("15 Nov 2025"), newest first, the rows inside each day newest first, `space-4` apart, the first row of the first group is the current one, every other row has "Restore", the body is 372 px high and scrolls, the box does not scroll as a whole, and no line is drawn under the body

#### Scenario: Restoring (state C)

- **WHEN** the person presses "Restore" on a row and the request is still running
- **THEN** that row's button reads "Restoring…" and is disabled, every other "Restore" is disabled, the dialog is open, and Escape closes it

#### Scenario: A restore that works

- **WHEN** the restore succeeds
- **THEN** no confirmation was asked, the list shows a new current row at the top whose text reads "Restored the version from <date>, <HH:mm>", the buttons are enabled again, and the dashboard behind shows the restored version

#### Scenario: Restore failed (state D)

- **WHEN** the restore fails
- **THEN** the first block of the body is an error `Notice` "Couldn’t restore this version" with the message "The dashboard wasn’t changed. Check your connection and try again.", the list below it is unchanged and every "Restore" is enabled; when "Restore" is pressed again the `Notice` is gone while it runs

#### Scenario: A holder below edit

- **GIVEN** a person whose `access.level` on the dashboard is `view`
- **WHEN** Version history opens
- **THEN** the rows are listed with no "Restore" button, the current row still has "Current", and the right area of every row is still 84 px wide, so the `meta` of the current row and of the other rows ends at the same place, in one column

#### Scenario: A phone

- **WHEN** the viewport is 375 px wide
- **THEN** the box is 343 px wide, nothing scrolls horizontally, and every row keeps its text to two lines at most, with the meta and "Restore" whole on the first line

#### Scenario: Both themes

- **WHEN** the dialog is rendered in the light theme (states A to D: Figma nodes 575:15023, 575:15040, 575:15057, 575:15074) and in the dark theme (577:17405, 577:17474, 577:17593, 577:17676)
- **THEN** it uses only the tokens above in both, and its stylesheets have no colour literal

#### Scenario: Restored takes the place of the button

- **GIVEN** a list with rows for versions 5 (current), 4, 3 and 2
- **WHEN** the person presses "Restore" on version 3 and the restore succeeds
- **THEN** a new current row "Restored the version from <date>, HH:mm" is at the top, the row of version 3 reads "Restored" in `label` and `text-muted` in the 84 px right area where the button was (the same look and place as "Current"), the rows of versions 4 and 2 keep their "Restore" buttons, and "Current" is on the top row only

#### Scenario: The list keeps its place

- **GIVEN** the list is scrolled so that the row of version 3 is in view
- **WHEN** the restore of version 3 succeeds
- **THEN** the body is not scrolled to the top, the row of version 3 is on screen where it was, and it has "Restored" in place of its button

#### Scenario: Focus goes to Close

- **WHEN** the restore succeeds and the pressed button is gone
- **THEN** focus is on the "Close" button, and not on the page behind the dialog

#### Scenario: Restored after reopening

- **GIVEN** version 3 was restored and the dashboard has not changed since
- **WHEN** the person closes Version history and opens it again, or reloads the page and opens it
- **THEN** the row of version 3 still reads "Restored", with no "Restore" button

#### Scenario: Any change brings the button back

- **GIVEN** version 3 was restored and its row reads "Restored"
- **WHEN** the dashboard changes in any way (a widget is edited, a widget is moved or resized, an AI turn is applied) and Version history is opened
- **THEN** the row of version 3 has the "Restore" button again

#### Scenario: Several restores in a row

- **GIVEN** version 3 was restored and the dashboard has not changed
- **WHEN** the person restores version 2
- **THEN** the list has one restore row at the top, "Restored the version from <date of version 2>, HH:mm", the row of the first restore is gone, the row of version 2 reads "Restored", and the row of version 3 has the "Restore" button again

#### Scenario: Another version in between

- **GIVEN** version 3 was restored, then a widget was edited (a new version)
- **WHEN** the person restores version 2
- **THEN** a new restore row is added at the top and the earlier restore row stays

#### Scenario: A holder below edit sees Restored

- **GIVEN** a person whose `access.level` is `view`, and a dashboard whose current version restored version 3 and has not changed
- **WHEN** Version history opens
- **THEN** the row of version 3 reads "Restored", no row has a button, and the right areas are 84 px wide

### Requirement: Version row

The design system SHALL provide `VersionRow` `{ text, meta, current?, restored?, onRestore?, restoring?, disabled? }`, one version of a dashboard in the `list` dialog. It SHALL be a row at least 44 px high, `space-3` at its sides and 12 px (`space-3`) above and below, the same for one line and for two, its parts `space-2` apart. The meta and the right area SHALL stay on the first line of the text and be centred on it, so in a row of two lines they are at the top. A 1 px `border-default` line SHALL be drawn on top of every row except the first in its group. The parts, left to right:

- the `text`, in `body` and `text-default`, taking the free width, on up to two lines and ending with "…" when it does not fit in two (the row grows with its text: it is 44 px high for one line and 64 px for two; the designer’s decision of #921, which replaces the one line of 21 Nov). When it is still cut, its full text is the tooltip, shown as `tooltip` defines it (a long text wraps there), on hover of the row and when focus the person moved is inside the row (the "Restore" button); a text that fits has no tooltip;
- the `meta`, in `label` and `text-subtle`, never truncated and never wrapped;
- at the right, a fixed-width area, the same width in every row: 84 px, the width of the Restore button (a named custom property). In it, right-aligned, there is either, when `current` is true, the word "Current" in `label` and `text-muted`, aligned to the right edge of the area with `space-2` of padding, or, when `restored` is true and the row is not current, the word "Restored" in `label` and `text-muted`, with the same alignment, padding and 84 px area as "Current" (and no button, whatever `onRestore` is), or, when the row is not current, not restored and `onRestore` is given, a `ghost` `Button` of size `s` with the Lucide `undo-2` icon and the label "Restore", or, when the row is not current, not restored and has no `onRestore` (a holder below `edit`), nothing. The area keeps its width when it is empty, so the `meta` of every row ends at the same place, in one column, whatever the row has at the right.

`restoring` SHALL make the button read "Restoring…", without the `undo-2` icon, and be disabled; the button SHALL then be 78 px wide, so it fits the 84 px right area; `disabled` SHALL disable the button. Exactly one row of a list is current: the newest, and at most one row is restored (the version the restore row at the top restored; "Current" wins if both are set). The words are text, not controls. `VersionRow` SHALL use the tokens of "The list dialog" and no literal.

The `meta` SHALL say who and when, "<actor> · HH:mm" (24-hour time in the viewer's time zone): the actor is "AI" for a version an AI request wrote (the reasons `generate` and `edit`), "You" for a version the viewer wrote, and otherwise the actor's label; a version with no actor shows only the time. The `text` SHALL be the version's `change` or `request` text, worded as the widget's History list words it (`history` in `messages.ts`; for a request, what the person typed: see `widget-inspector`, "The history text of an AI refine"), except for these two, which say what happened: a version whose `change` has `action` "undo" (a widget's Undo) reads `Undid "<field>"`, the field named as the History list names it ("Title" for `title`, "Sort" for `sort`, "Which change is good" for `polarity`, "Which change is good, <alias>" for `polarity:<alias>`), or `Undid the AI edit` when the `change` has no `field`; and a version made by the Restore button, a `revert`, reads "Restored the version from <date>, HH:mm", the date always written as a plain date ("15 Nov", with the year when it is not the current one, as the day label writes a date: "15 Nov 2025"), never "Today" or "Yesterday", or "Restored an earlier version" when the list does not say which version it restored. An Undo never reads "Restored the version from …". The meta of an Undo is the actor's, like any other version's ("You · HH:mm" for the viewer's own): "AI" is only for the reasons `generate` and `edit`.

#### Scenario: The parts

- **WHEN** a `VersionRow` with `text` "Sorted “Revenue by country” largest first", `meta` "AI · 14:02" and `current` is rendered
- **THEN** the row is 44 px high, shows the text, the meta and "Current" in the 84 px right area, and has no button

#### Scenario: A row that can be restored

- **WHEN** a `VersionRow` has `onRestore` and is not current
- **THEN** a ghost `s` button "Restore" with the `undo-2` icon is at the right; pressing it calls `onRestore` once

#### Scenario: Restoring and disabled

- **WHEN** `restoring` is true, and when `disabled` is true
- **THEN** the button reads "Restoring…" without the `undo-2` icon, is 78 px wide (inside the 84 px area) and is disabled in the first case, and is disabled with its label "Restore" in the second

#### Scenario: A long name

- **WHEN** the `text` is longer than the room it has
- **THEN** it takes up to two lines and ends with "…" when it needs more, the row grows to fit them (64 px for two lines, with the same 12 px above and below as a one-line row), the `meta` and the "Restore" button stay on the first line, the `meta` is whole, and the tooltip with the full text, wrapped, appears on hover and when the "Restore" button of that row has focus from the keyboard

#### Scenario: The divider

- **WHEN** a group has three rows
- **THEN** the first has no line on top and the second and third have a 1 px `border-default` line on top

#### Scenario: Who and when

- **WHEN** versions are shown that an AI request wrote, that the viewer saved, that "Ana" saved, and one with no actor
- **THEN** their metas read "AI · 14:02", "You · 13:58", "Ana · 13:40" and "13:12"

#### Scenario: A restored version

- **WHEN** a version restores the one of 15 Nov at 14:02
- **THEN** its text reads "Restored the version from 15 Nov, 14:02"

#### Scenario: Restored today

- **WHEN** a revert restored a version created today, 21 Nov, at 14:02
- **THEN** the text reads "Restored the version from 21 Nov, 14:02", not "Restored the version from Today, 14:02"

#### Scenario: An undo

- **WHEN** a version has the `change` `{ widgetId: "w1", action: "undo", field: "title" }`, and another has `{ widgetId: "w1", action: "undo" }`, both saved by the viewer at 14:02
- **THEN** their texts read `Undid "Title"` and `Undid the AI edit`, their metas read "You · 14:02", and neither reads "Restored the version from …"

#### Scenario: A restore without its version

- **WHEN** a `revert` version has no restored version in the list (it was written before the list said which)
- **THEN** its text reads "Restored an earlier version"

#### Scenario: A year that is not this one

- **WHEN** the restored version is from the year before
- **THEN** the text reads "Restored the version from 15 Nov 2025, 14:02"

#### Scenario: A restored row

- **WHEN** a `VersionRow` has `restored` and `onRestore`, and is not current
- **THEN** the word "Restored" is at the right in `label` and `text-muted`, aligned and padded as "Current", there is no button, the row is 44 px high and its `meta` ends at the same place as in the other rows

### Requirement: An open menu is in the top layer

The popover of the design-system `Menu` SHALL be shown in the browser's top layer while it is open, as a `popover="manual"` element shown with `showPopover()` and hidden with `hidePopover()`, so no stacking context, `z-index` or clipping ancestor of the page can cover or cut it (a row of a list, a widget frame, a scroll box). It SHALL stay in the DOM where it is (a child of the `Menu`), so focus, the keyboard and closing on a click outside are unchanged. Since the top layer ignores the page's positioning, its place SHALL be set from the trigger's box with `position: fixed`: `space-1` (4 px) below the trigger, its right edge on the trigger's right edge for `align="end"` and its left edge on the trigger's left edge for `align="start"`; when it does not fit below the trigger within the viewport and fits above, it SHALL open `space-1` above the trigger instead. It SHALL follow the trigger on scroll and resize while open. Its enter and exit motion are those of "Menus and popovers" (`widget-animations`). Where the Popover API is missing (a test DOM), the menu SHALL show as before, in the page. A list SHALL NOT raise the `z-index` of a row or a cell to put a menu above the rows below it.

#### Scenario: A row menu over the rows below

- **GIVEN** the Alerts page with five `AlertRow`s
- **WHEN** the ⋯ of the first row is opened
- **THEN** its menu is in the top layer (`:popover-open` matches it), every item of it is visible and can be clicked, and the ⋯ buttons of the rows below do not show through it

#### Scenario: The last row of a long page

- **GIVEN** a list whose last row is near the bottom of the viewport
- **WHEN** its ⋯ is opened
- **THEN** the menu opens above the trigger, inside the viewport

#### Scenario: Keyboard

- **WHEN** a menu opened from the keyboard is in the top layer
- **THEN** its first item has focus, the arrows move between the items, and `Escape` closes it and returns focus to the trigger, as before

### Requirement: Dialog type currency

`Dialog` SHALL take `type="currency"` (Figma 617:24338), used by the Currency dialog of `sources-screen`: 440 px wide (`size-dialog`), `role="dialog"`, a form with `dirty` like `upload` (Escape, Close and Cancel close it; the scrim only while `dirty` is false), initial focus on the element with `data-autofocus` (the currency trigger, a `button` that "the first field" would not find), Cancel first and the primary action last in the footer.

#### Scenario: The currency type

- **WHEN** a `currency` dialog with a `data-autofocus` trigger is opened, made dirty, and its scrim is clicked
- **THEN** it has `role="dialog"`, `aria-modal="true"`, a width of 440 px at 1440 px and of the viewport less 32 px at 375 px, focus started on the trigger, and the scrim click did not close it; Escape then closes it

#### Scenario: Stories

- **WHEN** the Storybook a11y check (axe) and the layout check run over the `currency` dialog story in the light and the dark theme
- **THEN** both pass with no new allowlist entry

### Requirement: The share dialog

`Dialog` with `type="share"` SHALL be the dialog of who can open a dashboard (Share) and of who can use a source (source access). It SHALL be 480 px wide (never wider than the scrim's content box), `role="dialog"`, `aria-modal="true"`, named by its title, with the header of "Dialog shell" (the title and the "Close" `IconButton`), one `DialogBody` and a footer. `onClose` is required; Escape and a click on the scrim SHALL close it, and its initial focus is the checked radio of the mode ("The five types"). It has no `dirty` state: each change is sent when it is made, and closing the dialog loses nothing.

The body SHALL hold, top to bottom, `space-4` apart:

1. An optional error `Notice` (a change that failed; see `access-screens`), the first block when present.
2. The mode: a `fieldset` whose `legend` is the heading ("Who can open it" for a dashboard, "Who can use it" for a source; `label` text style, `text-muted`) and two `RadioOption`s, "Everyone in Paneloom" and "Only people on the list", each with its description, `space-3` apart.
3. While the mode is "Only people on the list": the heading "Add people or groups" (`label`, `text-muted`) and under it, `space-2` apart, a row with the `Combobox` (the free width) and, for a dashboard only, the `LevelSelect` of `form-components` for new grants (named "Level for new people and groups", "Can view" chosen first), `space-2` between them.
4. The list: a heading (`label`, `text-muted`; "People with access" in the restricted mode, "People on the list" in the open mode), then the rows, `GrantRow`s on `surface-sunken` with `radius-control`, each row after the first with a 1 px `border-default` line on top; under the list, `space-2` below, one line in `label` and `text-muted` (see `access-screens` for the texts). With no row (a source with no grant, an open dashboard with no grant) the list SHALL be left out with its heading.

The footer SHALL hold, for a dashboard, the `secondary` button "Copy link" (the design-system `CopyButton`, with the `copy` icon before its text) at the left and the `primary` `Button` "Done" at the right; for a source only "Done" at the right. "Done" SHALL close the dialog. The footer has no Cancel: nothing is pending.

Every colour, length, radius and text style SHALL be a token (`surface-popover`, `surface-sunken`, `border-default`, `border-strong`, `text-default`, `text-muted`, `text-subtle`, `icon-muted`, `space-*`, `radius-*`); the 480 px of the box is a named custom property in `dialog.css`.

#### Scenario: Restricted (Figma 512:14135 light, 512:14244 dark)

- **WHEN** the share dialog of "Revenue overview" is rendered in the restricted mode with an owner and four grants
- **THEN** it is a `dialog` named "Share “Revenue overview”" 480 px wide, the body has no error `Notice`, the fieldset "Who can open it" with "Only people on the list" checked, "Add people or groups" with the combobox and the level select showing "Can view", "People with access" with five rows on `surface-sunken`, the line under the list, and the footer holds "Copy link" at the left and "Done" at the right

#### Scenario: Open (Figma 512:14353)

- **WHEN** the same dialog is rendered in the open mode with one `manage` grant
- **THEN** "Everyone in Paneloom" is checked, there is no "Add people or groups" row, the list is headed "People on the list" and holds one row and no owner row

#### Scenario: A source

- **WHEN** the dialog is rendered for a source (Figma 589:22009 light, 589:22120 dark)
- **THEN** the fieldset is "Who can use it", the add row has the combobox and no level select, the rows have no level select, there is no owner row, no line under the list about a link, and the footer holds only "Done"

#### Scenario: Focus and keys

- **WHEN** the dialog opens, and the person presses Escape
- **THEN** focus is first on the checked radio, and Escape closes the dialog when no menu inside it is open

#### Scenario: A phone

- **WHEN** the viewport is 375 px wide
- **THEN** the box is 343 px wide, the add row and every `GrantRow` keep their parts on one line with the name cut by an ellipsis, and nothing scrolls horizontally

### Requirement: GrantRow

The design system SHALL provide `GrantRow` `{ kind, name, caption?, variant, level?, onLevel?, onRevoke?, busy? }`, one principal in the list of a `share` dialog. It SHALL be a row 44 px high (taller when a caption wraps, never cut), `space-3` at its sides and `space-2` above and below, its parts `space-2` apart and centred vertically:

- the icon of the principal's kind, 16 px, `icon-muted`, `aria-hidden`: `user` for a person, `users` for a group, `key-round` for an API token;
- a column with the name in `body` and `text-default` (one line, an ellipsis, the full name in a tooltip when cut) and, when given, the caption under it in `label` and `text-muted` (one line, an ellipsis);
- at the right, by `variant`:
  - `owner`: the word "Owner" in `label` and `text-muted`; no select, no revoke;
  - `grant`: the `LevelSelect` of `form-components` (named "Level for <name>") and, `space-2` after it, an `IconButton` with the `x` icon (`CloseIcon`) named and tooltipped "Remove <name>"; on a source, where there is one level, there is no select and the `IconButton` alone;
  - `self`: the caller's own grant (`self: true` in the grants answer, `resource-access`): the level as text ("Can view", "Can edit", "Can manage"; nothing on a source) in `label` and `text-muted`; no select, no revoke. The API refuses a change of one's own grant, so the row offers none.

While `busy` (a change of this row is being sent) the select and the `IconButton` SHALL be disabled. `GrantRow` SHALL be a `div` in a list (`role="listitem"` inside a `role="list"` named by the list heading), not a table row.

#### Scenario: The three variants (Figma 512:13947)

- **WHEN** a `GrantRow` of each variant is rendered for "Finn Larsen", a person
- **THEN** the `owner` row shows the `user` icon, "Finn Larsen" and "Owner"; the `grant` row shows the select "Level for Finn Larsen" and the button "Remove Finn Larsen"; the `self` row shows "Can manage" as text and no button

#### Scenario: Kinds

- **WHEN** rows for a person, a group "finance" and a token "CI exports" are rendered
- **THEN** their icons are `user`, `users` and `key-round`, each `aria-hidden`

#### Scenario: A caption

- **WHEN** a row has the caption "Limited to view by their role"
- **THEN** it is under the name in `label` and `text-muted`, and the row is still 44 px high

#### Scenario: A long name

- **WHEN** the name is wider than the room it has
- **THEN** it is cut on one line with an ellipsis, the select and the button stay whole, and the full name is in a tooltip on hover and on focus within the row

#### Scenario: Busy

- **WHEN** a row is `busy`
- **THEN** its select and its "Remove" button are disabled

### Requirement: Menu sections and messages

The design system SHALL provide `MenuSection` `{ label, children }` and `MenuMessage` `{ kind: "empty" | "loading", children }` for menus whose items fall into groups or that can be empty or loading (the `ComboboxMenu` of `form-components`).

- `MenuSection` SHALL be a group (`role="group"`, named by its label) whose label is a row 28 px high, `0 space-3` padding, in the `label` text style and `text-subtle`, above its items; two sections SHALL be `space-1` apart. The label is not an item: the arrow keys skip it.
- `MenuMessage` SHALL be a row 32 px high, `0 space-3` padding, `control` text style in `text-muted`, that is not an item (the arrow keys skip it): `kind="empty"` shows its text only; `kind="loading"` shows the `loader-circle` icon (16 px, `icon-muted`, turning, still under reduced motion as `LoaderCircleIcon` already is) before the text, and SHALL be in a `role="status"` region so the text is read once.

#### Scenario: Sections (Figma 510:13798)

- **WHEN** a menu holds a section "People" with two items and a section "Groups" with one item and an "Add group “fin”" item
- **THEN** the labels "People" and "Groups" are `label` and `text-subtle` and not items, and ArrowDown from the last person moves to "finance"

#### Scenario: Empty and loading (Figma 510:13806)

- **WHEN** a `MenuMessage` `empty` says "No people match “xyz”." and a `MenuMessage` `loading` says "Searching…"
- **THEN** the first is plain `text-muted` text, the second has the turning `loader-circle` before its text inside a `status` region, and neither can be focused or chosen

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
