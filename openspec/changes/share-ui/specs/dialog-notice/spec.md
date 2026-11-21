## MODIFIED Requirements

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

### Requirement: The confirm dialog

A `confirm` dialog SHALL be for a decision that is not destructive: a title that asks, a body paragraph in `body` text that says what follows (`aria-describedby`), "Cancel" first and the main action last as a `primary` button.

#### Scenario: The privacy question

- **WHEN** an admin turns "Send sample values to the model" on while the model is remote with the target "api.example.test"
- **THEN** an alert dialog "Send sample values to api.example.test?" opens with "Sample values will be sent to api.example.test.", the footer holds "Cancel" then the `primary` button "Turn on", and Cancel has focus

#### Scenario: Information only

- **WHEN** a dialog only shows information (Version history)
- **THEN** it is not a `confirm`: it is a `list` dialog (see "The list dialog"), because a `confirm` always asks a decision and has a footer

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

## ADDED Requirements

### Requirement: The share dialog

`Dialog` with `type="share"` SHALL be the dialog of who can open a dashboard (Share) and of who can use a source (source access). It SHALL be 480 px wide (never wider than the scrim's content box), `role="dialog"`, `aria-modal="true"`, named by its title, with the header of "Dialog shell" (the title and the "Close" `IconButton`), one `DialogBody` and a footer. `onClose` is required; Escape and a click on the scrim SHALL close it, and its initial focus is the checked radio of the mode ("The five types"). It has no `dirty` state: each change is sent when it is made, and closing the dialog loses nothing.

The body SHALL hold, top to bottom, `space-4` apart:

1. An optional error `Notice` (a change that failed; see `access-screens`), the first block when present.
2. The mode: a `fieldset` whose `legend` is the heading ("Who can open it" for a dashboard, "Who can use it" for a source; `label` text style, `text-muted`) and two `RadioOption`s, "Everyone in Paneloom" and "Only people on the list", each with its description, `space-3` apart.
3. While the mode is "Only people on the list": the heading "Add people or groups" (`label`, `text-muted`) and under it, `space-2` apart, a row with the `Combobox` (the free width) and, for a dashboard only, the level select for new grants (136 px, the native select of `form-components` with "Can view", "Can edit" and "Can manage", "Can view" chosen first), `space-2` between them.
4. The list: a heading (`label`, `text-muted`; "People with access" in the restricted mode, "Can also manage access" in the open mode), then the rows, `GrantRow`s on `surface-sunken` with `radius-control`, each row after the first with a 1 px `border-default` line on top; under the list, `space-2` below, one line in `label` and `text-muted` (see `access-screens` for the texts). With no row (a source with no grant, an open dashboard with no grant) the list SHALL be left out with its heading.

The footer SHALL hold, for a dashboard, the `secondary` button "Copy link" (the design-system `CopyButton`, with the `copy` icon before its text) at the left and the `primary` `Button` "Done" at the right; for a source only "Done" at the right. "Done" SHALL close the dialog. The footer has no Cancel: nothing is pending.

Every colour, length, radius and text style SHALL be a token (`surface-popover`, `surface-sunken`, `border-default`, `border-strong`, `text-default`, `text-muted`, `text-subtle`, `icon-muted`, `space-*`, `radius-*`); the 136 px of the level select and the 480 px of the box are named custom properties in `dialog.css`.

#### Scenario: Restricted (Figma 512:14135 light, 512:14244 dark)

- **WHEN** the share dialog of "Revenue overview" is rendered in the restricted mode with an owner and four grants
- **THEN** it is a `dialog` named "Share “Revenue overview”" 480 px wide, the body has no error `Notice`, the fieldset "Who can open it" with "Only people on the list" checked, "Add people or groups" with the combobox and the level select showing "Can view", "People with access" with five rows on `surface-sunken`, the line under the list, and the footer holds "Copy link" at the left and "Done" at the right

#### Scenario: Open (Figma 512:14353)

- **WHEN** the same dialog is rendered in the open mode with one `manage` grant
- **THEN** "Everyone in Paneloom" is checked, there is no "Add people or groups" row, the list is headed "Can also manage access" and holds one row and no owner row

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
  - `grant`: the level select (136 px, the native select of `form-components`, accessible name "Level for <name>") and, `space-2` after it, an `IconButton` with the `x` icon (`CloseIcon`) named and tooltipped "Remove <name>"; on a source, where there is one level, there is no select and the `IconButton` alone;
  - `self`: the level as text ("Can view", "Can edit", "Can manage") in `label` and `text-muted`; no select, no revoke.

The options of the level select SHALL be "Can view", "Can edit" and "Can manage" (values `view`, `edit`, `manage`); the option "Can manage" SHALL carry the title "Can edit and share" (the browser's tooltip of an option). While `busy` (a change of this row is being sent) the select and the `IconButton` SHALL be disabled. `GrantRow` SHALL be a `div` in a list (`role="listitem"` inside a `role="list"` named by the list heading), not a table row.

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
