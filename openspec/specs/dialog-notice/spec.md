# dialog-notice Specification

## Purpose
TBD - created by archiving change dialog-notice. Update Purpose after archive.

## Requirements

### Requirement: Dialog shell

The design system SHALL provide `Dialog` `{ type, title, onClose, dirty?, describedBy?, role?, children }`, a modal over the scrim, with one shell for all five types. The scrim SHALL fill the viewport, be `surface-scrim` (a token; light 40 % of `text-default`, dark 60 % black), stack at `--z-modal` and centre the box. The box SHALL be `surface-popover`, with a 1 px `border-strong` border, `radius-widget`, `shadow-popover` (`effect-shadow-popover`), `space-5` padding on all sides and `space-4` between its blocks (a column), `text-default` text and `--ring-offset` set to `surface-popover`. Its width SHALL be 440 px for `confirm`, `danger` and `token` and 480 px for `connect` and `upload`, never wider than the scrim's content box (the scrim has `space-4` padding, so on a phone the box is full width with 16 px margins). When the content is taller than the viewport the box SHALL scroll as a whole (`max-height: 100%`). The header SHALL be a row, `space-2` apart, with the title taking the free width and the close button at the right end. The title SHALL be an `h2` in the `title` text style (Medium 14/20) in `text-default`; it names the dialog (`aria-labelledby`). A `form` that is a direct child of the box SHALL be a column with the same `space-4` gap, so the fields and the footer inside it are laid out like the box's own blocks. Every length, colour, radius, shadow, text style, duration and curve SHALL be a token variable; the widths 440 and 480 and the stacking number have no token and SHALL be named custom properties in `dialog.css`.

#### Scenario: The box

- **WHEN** a `Dialog` of type `danger` is rendered in the light theme
- **THEN** its box is 440 px wide with the padding, gap, border, radius and shadow above, its title is an `h2` named by the dialog, and the scrim behind it is `surface-scrim`

#### Scenario: Widths

- **WHEN** one dialog of each type is rendered
- **THEN** `confirm`, `danger` and `token` are 440 px wide and `connect` and `upload` 480 px

#### Scenario: A phone

- **WHEN** the viewport is 375 px wide
- **THEN** the box is 343 px wide (full width with 16 px margins) and nothing scrolls horizontally

#### Scenario: A tall dialog

- **WHEN** the content is taller than the viewport
- **THEN** the box is not taller than the viewport and scrolls, and the scrim does not

#### Scenario: A form inside

- **WHEN** a `form` holding fields and a `DialogFooter` is the child of the box
- **THEN** the fields and the footer are `space-4` apart, as the blocks of the box are

### Requirement: The close button

Every type except `token` SHALL have in its header an `IconButton` with the Lucide `x` icon (`CloseIcon`), 28 x 28 (`size-control-s`), `radius-control`, accessible name "Close" and a tooltip with the same text (the rule of `IconButton`), which calls `onClose`. `token` SHALL have no close button.

#### Scenario: Close

- **WHEN** a `connect` dialog is open and the person presses the button named "Close"
- **THEN** `onClose` is called once

#### Scenario: The token dialog

- **WHEN** a `token` dialog is rendered
- **THEN** it has no button named "Close" and no `x` icon

### Requirement: The five types

The `type` SHALL decide the role, the close rules and the initial focus, and nothing else about the shell:

| type | role | Escape | scrim click | initial focus |
| --- | --- | --- | --- | --- |
| `confirm` | `alertdialog` (`dialog` when given `role="dialog"`, for a dialog that asks nothing) | closes | closes | Cancel |
| `danger` | `alertdialog` | closes | closes | Cancel |
| `connect` | `dialog` | closes | closes while `dirty` is false (see below) | the first field |
| `upload` | `dialog` | closes | closes while `dirty` is false | the first field (the file control) |
| `token` | `dialog` | does nothing | does nothing | the `Copy` button when present, else the primary button of the footer |

All five SHALL be `aria-modal="true"` and `tabIndex={-1}`, and `aria-describedby` SHALL name the text that explains the dialog when `describedBy` is given (`confirm`, `danger` and `token` give it). An element with `data-autofocus` inside the box SHALL take the initial focus before the rule above. `onClose` SHALL be required for every type except `token`, which does not accept it. "Cancel" means the first button of the footer, which is Cancel in `confirm`, `danger`, `connect` and `upload`; a `confirm` dialog that has no footer (information only) puts the initial focus on the "Close" button.

#### Scenario: Roles

- **WHEN** a dialog of each type is rendered
- **THEN** `confirm` and `danger` have `role="alertdialog"`, `connect`, `upload` and `token` have `role="dialog"`, and each has `aria-modal="true"` and a name

#### Scenario: Focus of a destructive dialog

- **WHEN** a `danger` dialog opens
- **THEN** focus is on its Cancel button, not on the "Close" button and not on the danger button

#### Scenario: Focus of a form

- **WHEN** a `connect` dialog opens
- **THEN** focus is on the first field, not on the "Close" button

#### Scenario: Focus of the token dialog

- **WHEN** a `token` dialog with no `Copy` button opens
- **THEN** focus is on "Done"

#### Scenario: Escape

- **WHEN** Escape is pressed in a `danger`, `confirm`, `connect` or `upload` dialog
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

### Requirement: The confirm dialog

A `confirm` dialog SHALL be for a decision that is not destructive: a title that asks, a body paragraph in `body` text that says what follows (`aria-describedby`), "Cancel" first and the main action last as a `primary` button. Where the dialog asks nothing and only shows information (Version history), it SHALL be `confirm` with `role="dialog"` and no footer: the "Close" button, Escape and the scrim close it, and focus starts on the "Close" button, the first control in the box.

#### Scenario: The privacy question

- **WHEN** an admin turns "Send sample values to the model" on while the model is remote with the target "api.example.test"
- **THEN** an alert dialog "Send sample values to api.example.test?" opens with "Sample values will be sent to api.example.test.", the footer holds "Cancel" then the `primary` button "Turn on", and Cancel has focus

#### Scenario: Information only

- **WHEN** Version history is open
- **THEN** it is a `dialog` named "Version history" with the list, a button named "Close" in the header (the only button named "Close"), no footer, and the focus is on that button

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

`Dialog` and `Notice` SHALL have Storybook stories: `Dialog` shows every type (`confirm`, `danger`, `connect`, `upload`, `token`, plus the information-only `confirm`) both on its own and over the scrim with page content behind it, and `Notice` shows every tone with and without a title, with a long message and inside a dialog; both in the light and the dark theme through the toolbar. `MenuItem`'s danger item is in the existing `Menu` story. The story data SHALL NOT hold a value that looks like a real secret (the token is `pnl_example0000`-like text). The `a11y` job SHALL stay green without allowlist entries for a code defect, the layout check (four widths, both themes) SHALL stay green with a dialog open at 375 px and with a notice at every width, and `storybook.test.ts` (every exported component has a story) SHALL pass.

#### Scenario: Every type and tone

- **WHEN** the Storybook build is listed
- **THEN** there are stories for the five dialog types and the four notice tones, and the dialogs are also shown over the scrim

#### Scenario: The gates

- **WHEN** `pnpm check`, the `a11y` job and the layout check run
- **THEN** they pass without a new allowlist entry for a code defect

### Requirement: Every dialog and notice of the app uses them

The frontend SHALL have no `Dialog`, `Notice` or `ConfirmDelete` of its own markup: `src/ui` SHALL export the design-system `Dialog`, `DialogFooter`, `TokenValue` and `Notice` (screens import only from `src/ui`), and `ConfirmDelete` as a thin wrapper that builds a `danger` dialog (the title, the paragraph, the `danger` button, the error `Notice`, Cancel first). The nine dialogs SHALL be: Connect PostgreSQL (`connect`), Upload CSV (`upload`), delete source, delete dashboard (the list and the dashboard page) and revoke token (`danger`), the privacy question of Settings (`confirm`), Version history (`confirm`, `role="dialog"`, no footer) and token created (`token`). The old rules `.dialog`, `.backdrop`, `.dialog-list` (kept only if the source deletion list still uses it), `.notice*` and the dead `.notice li span` rule SHALL be removed from `ui.css`.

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

- **WHEN** each of the nine dialogs is opened in a test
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
