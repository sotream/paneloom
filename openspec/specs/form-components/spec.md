# form-components Specification

## Purpose
TBD - created by archiving change form-components. Update Purpose after archive.

## Requirements

### Requirement: Form icons

The design system SHALL export the icons `EyeIcon`, `UploadIcon` (`upload`), `FileTextIcon` (`file-text`) and `CircleAlertIcon` (`circle-alert`) next to the existing ones, with the same props (`size` default 16, `className` default `pl-icon`) and `aria-hidden="true"`; the button or text around an icon carries the name. `UploadIcon`, `FileTextIcon` and `CircleAlertIcon` are the Lucide icons of their names. `EyeIcon` is the Lucide `eye` in a `<g>` under a mask with a separate slash, and takes `shown`: with it the slash is drawn, without it (the default) erased. There SHALL be no `EyeOffIcon` (Lucide `eye-off` has a broken outline). `TrashIcon` SHALL stay Lucide `trash-2` and `MoonIcon` and `SunIcon` SHALL stay as they are; no other icon SHALL be drawn by hand.

#### Scenario: The new icons

- **WHEN** `UploadIcon`, `FileTextIcon` and `CircleAlertIcon` are rendered
- **THEN** each is an `svg` of 16 px with `aria-hidden="true"` and the class `pl-icon`, and it is the Lucide icon of its name

#### Scenario: The eye

- **WHEN** `EyeIcon` is rendered, and then with `shown`
- **THEN** it is a 16 px `svg` with `aria-hidden="true"` and the class `pl-icon pl-eye pl-gesture--eye`, whose `<g>` holds the Lucide `eye`, with `data-shown` "false" and then "true"

#### Scenario: The existing icons

- **WHEN** `TrashIcon`, `MoonIcon` and `SunIcon` are rendered
- **THEN** they are the Lucide `trash-2`, `moon` and `sun`

### Requirement: TextField

`TextField` SHALL render a native `input` (type `text` by default; `email`, `url`, `number` and `search` allowed; never `password`, see `PasswordField`) as one 32 px box (`size-control-m`) with `radius-control`, a 1 px `border-control` border, `surface-default` fill, `text-default` text in the `control` text style, `text-subtle` placeholder and `space-3` padding at the sides. It SHALL take `state` (`default` or `error`, default `default`), forward its `ref` and every native input attribute, and take every colour, size, radius and space from the exported variables. States: hover changes the border to `icon-muted`; focus shows the focus ring of the Button (a 2 px gap in `var(--ring-offset, var(--color-surface-canvas))`, then a 4 px `accent-fill` ring) on `:focus-visible` only; `disabled` is the native attribute and shows `border-default` border, transparent fill and `text-subtle` text, never opacity, and does not react to hover. With `state="error"` the border SHALL be `status-error` and there SHALL be no outer ring, with or without focus. An error field in focus SHALL show a 2 px `status-error` border, made with an inset shadow so the box does not change size; an error field not in focus has the 1 px border. `state="error"` SHALL set `aria-invalid="true"`; the error SHALL also be perceivable without colour through the error line of `FormField` (the `circle-alert` icon and the text). Under reduced motion the colour and border changes keep their fade over `--motion-duration-fast`, as for every control.

#### Scenario: Default and states

- **WHEN** a `TextField` is rendered in each of default, hover, focus (by keyboard) and disabled
- **THEN** its height is `var(--size-control-m)`, its radius `var(--radius-control)`, its border `var(--color-border-control)` (hover `var(--color-icon-muted)`), the keyboard focus shows the 2 px gap and the 4 px `accent-fill` ring, and the disabled field has no `opacity` and its text is `text-subtle`

#### Scenario: Error

- **WHEN** a `TextField` has `state="error"`
- **THEN** it has `aria-invalid="true"` and the border `var(--color-status-error)`, and no outer `box-shadow`, with and without focus

#### Scenario: Error in focus

- **WHEN** an error `TextField` is focused by keyboard
- **THEN** its border is 2 px `var(--color-status-error)` (an inset shadow of 1 px over the 1 px border), its outer size is the same as without focus, and no `accent-fill` ring is shown

#### Scenario: The ring follows `:focus-visible`

- **WHEN** a default `TextField` is focused
- **THEN** the ring is drawn by the `:focus-visible` rule only (a browser matches it for a text input also after a click), never by `:focus`

### Requirement: FormField

`FormField` SHALL render, in one column with `space-2` between the parts: a `label`, the control and one message line. The label SHALL use the `label` text style in `text-muted`; its `htmlFor` SHALL be the control's `id`. `FormField` SHALL take `label`, `help`, `error`, `required` and `optional`, and `children` as a function that receives `{ id, "aria-describedby", "aria-invalid", "aria-required", state }` to spread on the control, so the wiring never depends on cloning. The message line SHALL be one paragraph: when `error` is a non-empty string it SHALL show the `circle-alert` icon (16 px, `status-error`) and the error text in `status-error`, and the hint SHALL NOT be shown; otherwise, when `help` is given, it SHALL show the hint in `text-subtle`; otherwise there SHALL be no line and no `aria-describedby`. The line SHALL have an `id` that `aria-describedby` names; the error line SHALL NOT have `role="alert"` and SHALL NOT be a live region (the field gets focus on submit, and its description is read then, see "Validation timing"), with one exception: the error line of a field whose control is a `FileDrop` SHALL have `role="alert"` ("FileDrop"); `aria-errormessage` SHALL NOT be used (it is not reliably read). `error` SHALL set `state="error"` and `aria-invalid="true"` in the values given to the control, an empty string and `undefined` SHALL NOT. A field that must be filled in SHALL be passed `required` (`aria-required="true"`, no asterisk, no colour); a field that may be left empty SHALL be passed `optional`, which appends " (optional)" to the label text (so it is in the accessible name); a field that always has a value, such as a select with a default, SHALL be passed neither. A message SHALL be at most one paragraph and SHALL end in a full stop.

#### Scenario: A hint

- **WHEN** a `FormField` has `label` "Key" and `help` "Lowercase letters, digits, underscore, up to 32."
- **THEN** the label is a `label` for the control, the line under the control is `text-subtle` with no icon, and the control's `aria-describedby` is the id of that line

#### Scenario: An error replaces the hint

- **WHEN** the same field gets `error` "Use up to 32 lowercase letters, digits or underscores, starting with a letter."
- **THEN** the line shows the `circle-alert` icon and the error text in `status-error`, the hint is not in the DOM, the control has `aria-invalid="true"` and `state="error"`, and `aria-describedby` names the error line

#### Scenario: Never both

- **WHEN** a `FormField` is rendered with both `help` and `error`
- **THEN** exactly one message paragraph is in the DOM, the error one

#### Scenario: Not a live region

- **WHEN** an error appears on a `TextField`, `PasswordField` or `Switch` field
- **THEN** the error line has no `role` and no `aria-live`, and no element has `aria-errormessage`

#### Scenario: A FileDrop field

- **WHEN** an error appears on a field whose control is a `FileDrop`
- **THEN** the error line is the one element with the text, it has `role="alert"`, `aria-describedby` of the group and of the input names it, and no element has `aria-errormessage`

#### Scenario: Required and optional

- **WHEN** a field is `required`, another is `optional` and a third has neither
- **THEN** the first has `aria-required="true"` and the label text unchanged, the second's accessible name ends in "(optional)", and the third has neither

#### Scenario: Spacing

- **WHEN** a `FormField` with a line is rendered
- **THEN** the gap between label, control and line is `var(--space-2)`

### Requirement: PasswordField

`PasswordField` SHALL be a `TextField` whose value is masked: a native `input type="password"`, never a text input styled with CSS. It SHALL take every prop of `TextField` except `type`, SHALL require `autoComplete` with no default (`current-password` for a password that is being entered, `new-password` for one that is being chosen, `off` for a secret that is not an account password such as a connection URL or an access token), SHALL set `spellCheck={false}`, `autoCapitalize="off"` and `autoCorrect="off"`, and SHALL show an `IconButton` inside the field at its right end (28 px, `space-1` from the edge, the input's right padding making room for it) with the accessible name "Show password" while the value is masked and "Hide password" while it is shown; the name swaps and the button carries `aria-pressed` (the eye is a real toggle, and the sign-in screen's eye is this one). The icon is one `eye` with a separate slash across it (the line `m2 2 20 20`, a path with `pathLength="1"`), not the Lucide `eye-off`, whose outline is broken: showing the value draws the slash and hiding it erases it backwards, over `var(--motion-duration-fast)` with `var(--motion-ease-standard)` (at once under reduced motion), with a gap beside it that is a mask, so it is the button's own colour in every state. While the slash is hidden its whole dash, round caps included, is outside the path, so nothing is drawn (a zero-length dash would leave a dot). The hover gesture is a blink, once: the eye's outline closes and opens (it scales in y to a thin line and back about its centre), with the rules of the icon gestures (hover or keyboard focus of the button, `var(--motion-duration-gesture)`, `@media (hover: hover)`, none when disabled, none under reduced motion) and the toggle rule of `controls` (no replay while the pointer or focus is still on the button after a press). A `noun` prop (default "password") SHALL replace the word in both names ("Show token"). The button is a tab stop after the input. Showing the value SHALL change the input to `type="text"` and nothing else. The reveal SHALL NOT be kept: it ends (back to `type="password"`) when focus moves to an element outside the field and its button, when the enclosing form is submitted, and when the component unmounts; it is component state only and SHALL NOT be written to storage, the URL or any attribute. The value SHALL NOT be in the DOM anywhere but the input's own value: not in a label, a tooltip, a message, a `title`, a `data-` attribute or a live region.

#### Scenario: Masked by default

- **WHEN** a `PasswordField` is rendered with the value `pw-canary`
- **THEN** the input has `type="password"`, `autocomplete` as passed, and the button's name is "Show password"

#### Scenario: Reveal and hide

- **WHEN** the button is pressed, and then pressed again
- **THEN** the input is `type="text"`, the button is named "Hide password" with `aria-pressed="true"` and the slash drawn, and then the input is `type="password"` again with "Show password", `aria-pressed="false"` and the slash erased; the input keeps its value and focus returns to the button

#### Scenario: The reveal does not last

- **WHEN** the value is shown and focus moves to the next field, and in another run the form is submitted, and in a third the component unmounts and mounts again
- **THEN** in each case the field is masked

#### Scenario: Focus inside the field does not end it

- **WHEN** the value is shown and focus moves from the input to the button and back
- **THEN** the value stays shown

#### Scenario: The value is only in the input

- **WHEN** the value `pw-canary` is typed and shown and hidden
- **THEN** `document.body.innerHTML` does not contain `pw-canary` except through the input's `value` property, and no attribute of any element holds it

#### Scenario: Autocomplete is required

- **WHEN** a `PasswordField` is written without `autoComplete`
- **THEN** the type check fails

#### Scenario: The noun

- **WHEN** `noun` is "token"
- **THEN** the names are "Show token" and "Hide token"

#### Scenario: Blink on hover

- **WHEN** the pointer enters the eye button on a device with hover
- **THEN** the eye's outline runs the blink once; after a press it does not run again until the next hover or focus; a disabled field, and reduced motion, have none

### Requirement: Switch

`Switch` SHALL render a native `input type="checkbox"` with `role="switch"` and `appearance: none`, drawn as a track of 28 x 16 px (including its 1 px border) with a round thumb of 10 px that is 2 px inside the track, and its label. Off: the track is `surface-sunken` with a `border-control` border and the thumb is `icon-muted`. On: the track is `accent-fill` with an `accent-fill` border and the thumb is `text-on-accent`. The state SHALL also be shown by the position of the thumb (left off, right on), never by colour alone. The label SHALL be a `label` element bound to the input, in the `label` text style and `text-muted`, to the right of the track at `space-2`; an optional `help` line (`text-subtle`) under the label SHALL be named by `aria-describedby`. Clicking the label toggles the switch. The key is Space (the browser's own); Enter does nothing. `checked` and `onChange` are those of a controlled checkbox; the state is exposed to assistive technology by the browser as the checked state of a switch, and no `aria-checked` attribute is added. Hover over an off track changes its border to `icon-muted`; focus shows the focus ring of the Button around the track on `:focus-visible`; `disabled` is the native attribute: the off track is transparent with a `border-default` border and thumb, the on track is `surface-inverse-disabled` with a `surface-default` thumb, the label is `text-subtle`, and there is no opacity. The thumb and the track colours SHALL change over `--motion-duration-fast` with `--motion-ease-standard`; under `prefers-reduced-motion: reduce` the thumb SHALL NOT move gradually (it is at its place at once), as `reduced-motion` requires for `transform`. A switch is for a setting that takes effect when it is toggled; a value that is saved with a form's button uses a checkbox.

#### Scenario: Off and on

- **WHEN** a `Switch` is rendered unchecked and checked
- **THEN** it has `role="switch"`, the track is 28 px wide and 16 px high, the unchecked one has the `surface-sunken` fill, a `border-control` border and its thumb on the left, and the checked one the `accent-fill` fill and its thumb on the right

#### Scenario: Keyboard

- **WHEN** the switch is focused by keyboard and Space is pressed, and then Enter
- **THEN** Space toggles it and calls `onChange`, Enter does neither, and the focus ring of the Button is shown

#### Scenario: The label

- **WHEN** the label text is clicked
- **THEN** the switch toggles, and `getByRole("switch", { name })` finds it by the label text; with `help` its accessible description is the help text

#### Scenario: Disabled

- **WHEN** a `Switch` is `disabled`
- **THEN** it is a native disabled input, it does not toggle on click, has no `opacity`, and its label is `text-subtle`

#### Scenario: Motion

- **WHEN** a switch is toggled with normal motion
- **THEN** the thumb's transform and the track's colours transition over `var(--motion-duration-fast)` with `var(--motion-ease-standard)`; with `prefers-reduced-motion: reduce` the thumb has no transition of `transform` and the state is shown at once

### Requirement: FileDrop

`FileDrop` SHALL be a drop zone for one file. It SHALL be a `div` with `role="group"` named by the label of its `FormField` and described by the hint or error line, a 1 px dashed `border-control` border, `radius-widget`, `surface-default` fill and `space-6` padding, and it SHALL contain a native `input type="file"` (with `accept`, and never `multiple`) that is visually hidden but not `display: none`, and the `label` of that input, drawn as a secondary Button ("Choose file", size `s`; "Choose another file", `m`, once a file is selected). The input is the one tab stop for choosing a file; Enter and Space on it open the system file chooser, so the zone is fully operable without a pointer; the label shows the focus ring of the Button when the input is focused by keyboard. The `FormField` label SHALL be bound to the input, so its name is the field's label ("CSV file"). The states are: `default` (the `upload` icon in `icon-muted`, the text "Drop a CSV file here, or" in `body-strong` and `text-default`, the button, one under another and `space-2` apart); `dragover` (the border is `icon-default` and the fill `accent-wash`, set while a file is dragged over the zone; the border stays dashed); `selected` (the `file-text` icon, the file name in `text-default` cut with an ellipsis, the size in `text-subtle`, the button "Choose another file"); `uploading` (the `file-text` icon, the file name, an indeterminate progress bar of 2 px with the look and keyframes of the widget's progress bar, `role="progressbar"` with `aria-label` "Uploading <name>" and no `aria-valuenow`, and a secondary `s` Button "Cancel"); `error` (the border is `status-error`, dashed, and the content is that of `default`; the text of the error is the `FormField` line under the zone, never inside it); and `disabled` (a `border-default` border, `text-subtle` text, the input disabled). `FileDrop` SHALL call `onFiles(files: File[])` with every file dropped or chosen and SHALL NOT decide whether they are acceptable (the screen does, so the messages are the screen's); it SHALL call `onCancel` for Cancel. While it is mounted, a file dropped outside the zone SHALL NOT make the browser open it (`dragover` and `drop` on the window are prevented). A `dragleave` into a child SHALL NOT clear `dragover`. The text of an error SHALL be in one element only, the error line of the `FormField` under the zone, which the group and the input name in `aria-describedby` and which has `role="alert"` so that it is announced once; the component SHALL NOT repeat it anywhere else. A persistent visually hidden live region (`role="status"`, `aria-live="polite"`) inside the component SHALL announce only the changes of state: "<name>, <size>, ready to upload." when a file is selected, "Uploading <name>." when uploading starts and "Upload cancelled." after Cancel; it SHALL never hold the text of an error. The bar under reduced motion SHALL be a full-width bar whose opacity pulses over 2 s, as the widget's; nothing in the zone moves.

#### Scenario: Default

- **WHEN** a `FileDrop` is rendered in `default`
- **THEN** it shows the `upload` icon, the text and a button "Choose file", its border is dashed `var(--color-border-control)`, and its input has `accept` as passed and no `multiple`

#### Scenario: Keyboard

- **WHEN** the user tabs to the zone and presses Enter, and in another run Space
- **THEN** the focus is on the file input (the label shows the Button's focus ring) and each key opens the file chooser; no pointer is needed

#### Scenario: Drag over

- **WHEN** a file is dragged over the zone and then out of it, and over a child element of the zone
- **THEN** while over it the border is `var(--color-icon-default)` and the fill `var(--color-accent-wash)`; after it leaves, and not on moving between children, the default look returns

#### Scenario: Drop

- **WHEN** one file is dropped on the zone, and in another run two files
- **THEN** `onFiles` is called with one file, and with two files; the zone never decides itself

#### Scenario: Dropped beside the zone

- **WHEN** a file is dropped on the page outside the zone while a `FileDrop` is mounted
- **THEN** the drop's default is prevented, so the browser does not navigate to the file

#### Scenario: Uploading

- **WHEN** the state is `uploading` with the file `sales.csv`
- **THEN** the name, a progressbar named "Uploading sales.csv" without a value, and a "Cancel" button are shown, and Cancel calls `onCancel`; under reduced motion the bar does not move

#### Scenario: Error

- **WHEN** the field has an error
- **THEN** the zone's border is `var(--color-status-error)` and dashed, the zone shows the default content with its button, and the message is the error line of the `FormField` below with the `circle-alert` icon and `role="alert"`, the only element that holds the text

#### Scenario: Announcements

- **WHEN** a file is selected, then the upload starts and is cancelled
- **THEN** the status region reads, in turn, "sales.csv, 2 KB, ready to upload.", "Uploading sales.csv." and "Upload cancelled."

#### Scenario: An error is announced once

- **WHEN** an error "That file is larger than 50 MB." is shown
- **THEN** exactly one element in the document holds that text, it has `role="alert"` and is named by `aria-describedby` of the group and the input, and the status region is empty or holds a state announcement, never the error text

### Requirement: Colours and contrast of the form components

Every colour, size (except the Switch geometry), radius, space, text style, duration and curve of the form components SHALL be a token variable; no stylesheet of them SHALL contain a colour literal, an `opacity` or a duration literal. The Switch's 28 x 16 track, 10 px thumb and its 12 px travel SHALL be the only literal sizes and SHALL be named custom properties in one place. The pairs below SHALL be checked from the token files in both themes by a test (`packages/design-system/test/contrast.test.ts`): text at least 4.5:1, non-text at least 3:1.

- `status-error` text on `surface-default`; `text-subtle` hint and `text-subtle` placeholder on `surface-default`; `text-muted` label on `surface-default` (text, 4.5:1).
- `border-control` against `surface-default` (field border, FileDrop outline, Switch track against the page) (non-text, 3:1); `icon-muted` against `surface-sunken` (the off thumb on the off track, 3:1).
- `status-error` against `surface-default` (the error border, the icon) (non-text, 3:1).
- `accent-fill` against `surface-default` (the on track) and `text-on-accent` against `accent-fill` (the on thumb) (non-text, 3:1).
- `icon-default` against the `accent-wash` over `surface-default` (the dragover border) (non-text, 3:1).

#### Scenario: Both themes

- **WHEN** the contrast test runs for the light and the dark theme
- **THEN** each pair above meets its limit; a token change that breaks one fails the test and the pair is named

#### Scenario: No literals

- **WHEN** the stylesheet `form.css` is scanned
- **THEN** it has no colour literal, no `opacity`, no duration or `cubic-bezier` literal, and a size literal only in the Switch's named properties

### Requirement: Stories and checks

Each of `TextField`, `PasswordField`, `FormField`, `Switch` and `FileDrop` SHALL have a Storybook story file that shows every state in a row (and, for `FormField`, the hint, the error, `required` and `optional`; for `FileDrop`, default, dragover, selected, uploading, error, disabled; for `PasswordField`, masked and shown), in the light and the dark theme through the toolbar like the others. The story data SHALL NOT contain a value that looks like a real secret. The `a11y` job (axe over every story in both themes) SHALL stay green without new allowlist entries for a code defect, and the layout check (four widths, both themes) SHALL stay green. `packages/storybook/test/storybook.test.ts` (every exported component has a story, no colour or URL in a story) SHALL pass.

#### Scenario: Every state has a story

- **WHEN** the Storybook build is listed
- **THEN** there are stories for the five components with the states above

#### Scenario: The gates

- **WHEN** CI runs for the implementation
- **THEN** the `a11y` job and the layout check pass, and no allowlist entry was added for a missing name, role or label

### Requirement: Validation timing

Every form of the frontend that uses `FormField` SHALL follow one policy. A format error of a value that is not empty (for example a host that holds `postgres://`, or a port that is not a number from 1 to 65535) SHALL appear when the field loses focus the first time, and then be re-evaluated on every change, so it disappears as soon as the value is valid; nothing SHALL be reported while the person is typing a value for the first time. An empty required field SHALL be reported on submit (not on blur of a field the person never filled in), and after that on blur and on change. On submit all fields SHALL be validated; when any is invalid no request SHALL be sent, every error SHALL be shown, and focus SHALL move to the first invalid control in document order (a `FileDrop`'s control is its file input). The submit button SHALL NOT be disabled by missing or invalid input; it is disabled only while a request is in flight. A failure of the server that belongs to one field (a `400 invalid_request` with an issue path such as `/name`, `/host`, `/port`, `/database`, `/user`, `/password` or `/schema`; for a form that still has a key field, a key already used, `409 source_key_taken`) SHALL be shown as the error of that field and move focus to it; a failure that does not belong to one field SHALL stay a `Notice` with `role="alert"` at the top of the form, as today (in the Connect form it is above the buttons, where the designer drew the result of a test). A server error on a field SHALL clear when the person edits that field. Messages SHALL say what is wrong and how to fix it, in sentence case, with a full stop, and SHALL NOT contain an error code, a status, an identifier of the code or the raw text of the server.

#### Scenario: A format error on blur

- **WHEN** the user types `postgres://db` in "Host" and moves to the next field
- **THEN** the Host field shows the error and the hint is hidden; typing `db` clears the error at once

#### Scenario: Nothing while typing

- **WHEN** the user types `p` in the empty "Host" field and has not left it
- **THEN** no error is shown

#### Scenario: Submit with an empty form

- **WHEN** the user presses "Connect" with every field empty
- **THEN** no request is sent, the Name, Host, Database, User and Password fields all show their error, "Connect" was not disabled, and focus is on Name

#### Scenario: A server error that belongs to a field

- **GIVEN** the server answers `400` with an issue at `/host`
- **WHEN** the user presses "Connect"
- **THEN** "Host" shows its sentence, focus is on Host, no top `Notice` is shown, and editing Host clears the message

#### Scenario: A failure that belongs to no field

- **GIVEN** the server answers `422 source_unreachable` with `reason` `other`
- **THEN** a `Notice` with `role="alert"` above the buttons of the form says "The database did not accept the connection. Check the details and try again." and no field is marked invalid

#### Scenario: No codes

- **WHEN** any message of a form is collected in a test
- **THEN** none contains `csv_`, `source_`, a three-digit status or the word "error code"

### Requirement: The connection and token forms use the form components

The Connect PostgreSQL form, the Upload CSV form and the token form of Settings -> Access tokens SHALL be built from `FormField` with `TextField`, `PasswordField`, a native select or textarea (below) and, for the file, `FileDrop`; `src/ui` SHALL export the thin wrappers the screens use, and screens SHALL import only from `src/ui`. In the Connect form "Name" (required), "Host", "Port", "Database" and "User" (required) and "Password" (required, a `PasswordField` with `autoComplete="off"` and `noun` "password", so the names are "Show password" and "Hide password") are fields, and "Schema" (optional) and "CA certificate" (optional, a `TextArea` in a monospace face, shown only while "SSL mode" is "Default" or "Verify full") are fields inside the collapsed "Advanced" section; "SSL mode" is a native select with a value always (its options are in `source-screens`), and the currency select stays a `FormField` with its hint (the content of the form is in `source-screens`). In the token form "Token name" (required) is a `TextField`, and "Role" and "Expires" are native selects with a value always, so they are neither required nor optional. The sign-in field "Access token" SHALL be a `PasswordField` with `autoComplete="off"` and `noun` "token", and the sign-in button keeps its present behaviour. `SelectInput` and `TextArea` SHALL render their native `select` and `textarea` inside `FormField` with the same border, radius, fill, focus ring and error state as `TextField` through the class `pl-field-native` (CSS only); a design-system `Select` and `TextArea` come with the designer's later components. The messages are: Name empty "Enter a name for this source."; Host empty "Enter the host name or IP address of the database server."; Database empty "Enter the name of the database."; User empty "Enter the database user."; Password empty "Enter the password of this user."; Token name empty "Enter a name for the token, so you can tell it apart later."; CA certificate wrong "Paste the certificate in PEM format, starting with -----BEGIN CERTIFICATE-----. It must be smaller than 512 KB."; File missing "Choose a CSV file to upload." The password SHALL be cleared after a failed submit and SHALL never be in the DOM outside its input. The CA certificate is not a secret and keeps its value after a failure, but SHALL NOT be written to a log, a message or an attribute by the app.

#### Scenario: The password field

- **WHEN** the Connect form is open
- **THEN** "Password" is an input with `type="password"` and `autocomplete="off"`, with a button named "Show password" after it

#### Scenario: The secret stays out of the DOM

- **WHEN** the form is submitted with the password `pw-canary`, after the value was shown and hidden
- **THEN** `document.body.innerHTML` does not contain `pw-canary` and the Password input is empty after a failure

#### Scenario: The token form

- **WHEN** "Create token" is pressed with an empty "Token name"
- **THEN** no request is sent, the field shows "Enter a name for the token, so you can tell it apart later." and has focus, and the button was not disabled

#### Scenario: Sign-in

- **WHEN** the sign-in screen is shown in token mode
- **THEN** "Access token" is a `PasswordField` with `type="password"`, `autocomplete="off"` and a button named "Show token"

#### Scenario: Optional and required in the Connect form

- **WHEN** the Connect form is read by role
- **THEN** the textboxes "Schema (optional)" and "CA certificate (optional)" exist, "Name", "Host", "Port", "Database", "User" and "Password" have `aria-required="true"`, and none of the labels has an asterisk

#### Scenario: The CA certificate field

- **WHEN** the Connect form is open with "Advanced" open and SSL mode "Default"
- **THEN** "CA certificate (optional)" is a `textarea` inside `pl-field-native` styling with a monospace face, labelled and described by its hint, and it is not in the document while SSL mode is "Encrypt without verifying" or "Disable"

### Requirement: Settings that apply at once are switches

In Settings -> Data & privacy, for an admin, the rows "Sample values", "Category values" and "Row counts and data checks" SHALL be `SettingsRow`s with `control=switch` (`settings-components`) holding `Switch` components with their present help texts, and each SHALL apply at once: toggling one SHALL call `PUT /api/v1/settings` with `{ includeSamples, categoryValues, qualitySignals }` where the toggled value is the new one and the others are the last saved values, and no `redactColumns` (the server keeps its stored list), and SHALL on `200` update the rows of "What goes to the model" from the answer. A successful save SHALL show nothing (no "Settings saved." Notice): the new switch state is the confirmation. The switch SHALL show the new state at once; on failure it SHALL go back to the saved state and its row SHALL show the error line of `SettingsRow` in place of its help ("The setting was not saved and is unchanged. Use the switch to try again."; a `400`: "The setting was not saved and is unchanged."), only in that row and with no Notice under the list. While the retry runs the line goes away. A toggle made while a save is in flight SHALL be ignored, and focus SHALL stay on the switch. The "Columns to hide" textarea and "Save hidden columns" are gone: the hidden columns are set with the "Hide from model" switch of View data (`source-screens`) and shown read-only in Data & privacy. The General tab's theme choice (three values, kept in the browser) SHALL stay a `SegmentedControl` in a `SettingsRow`, and the currency of a source SHALL stay a select that saves at once. A non-admin SHALL see "Sent" or "Not sent" in place of the switches. Turning a switch ON while the configured model is remote asks for confirmation first (see `settings-screen`, "Turning a privacy switch on with a remote model asks first"); turning it off, or on with a local model, applies at once. No screen SHALL use `Checkbox` afterwards; the frontend `Checkbox` stays exported for forms.

#### Scenario: Toggle sample values

- **GIVEN** `includeSamples` is false and the saved hidden columns are `["email"]`
- **WHEN** the admin turns the "Sample values" switch on
- **THEN** the call is `PUT /api/v1/settings` with `{ includeSamples: true, categoryValues: <saved>, qualitySignals: <saved> }`, the switch is on, no "Settings saved." shows, and the row "Sample values" reads as on after the answer

#### Scenario: The textarea is not sent by a switch

- **GIVEN** the saved hidden columns are `["email"]`
- **WHEN** a switch is toggled
- **THEN** the body has no `redactColumns`, and there is no textarea in the tab

#### Scenario: Failure

- **GIVEN** the `PUT` answers `500`
- **WHEN** the switch is toggled
- **THEN** the switch is back off, its row shows "The setting was not saved and is unchanged. Use the switch to try again." in place of its help, no Notice shows, and focus is still on the switch

#### Scenario: A toggle during a save

- **WHEN** the switch is toggled twice before the first answer
- **THEN** one request was sent

#### Scenario: Hidden columns keep a button

- **WHEN** an admin opens Data & privacy
- **THEN** there is no button "Save hidden columns" and no field for the list; the row "Hidden columns" is read-only

### Requirement: Upload CSV uses the drop zone and says what to do

Upload CSV SHALL use `FileDrop` labelled "File" (required), `accept=".csv,.tsv,text/csv,text/tab-separated-values"`, with the hint "Comma, semicolon or tab separated. Up to 50 MB, 1,000,000 rows and 200 columns. Paneloom keeps a copy: later changes to your file won't show here until you replace it." An error is inside the zone and the hint stays. Choosing or dropping an accepted file SHALL select it and prefill "Name". No `Notice` about the sandbox or formulas SHALL show.

#### Scenario: Choose a file

- **WHEN** the user chooses `sales.csv` with the keyboard-operated button
- **THEN** the zone shows `sales.csv` and its size, "Name" is "Sales" and there is no "Key" field

#### Scenario: Not a CSV

- **WHEN** `report.pdf` is dropped
- **THEN** the zone is in `error` with "That is not a CSV or TSV file. Choose a file that ends in .csv or .tsv. In a spreadsheet, use Save as and pick CSV." and no request is made

#### Scenario: A tab separated file

- **WHEN** `sales.tsv` is chosen, and a file `data.txt` with the type `text/tab-separated-values`, and `data.txt` with the type `text/plain`
- **THEN** the first two are accepted (the zone shows the name and size) and the third is refused with the message of "Not a CSV"

#### Scenario: Two files

- **WHEN** two files are dropped
- **THEN** the zone is in `error` with "Drop one file at a time. Choose the file you want to upload." and neither is kept

#### Scenario: Too large before sending

- **WHEN** a file of 52428801 bytes is chosen
- **THEN** the zone is in `error` with the message for a file above the limit, and no request is made

#### Scenario: The malformed row text

- **WHEN** the table of messages is read for a `csv_malformed` failure with `row` 7
- **THEN** the text starts "Row 7 could not be read. Row 1 is the column names.", mentions comma, semicolon and tab, and does not contain "separated by commas"

#### Scenario: A file the server rejects

- **GIVEN** the server answers `422` `csv_invalid` with `reason` `csv_malformed`, `row` 5 and the file `sales.csv`
- **WHEN** the user presses "Upload"
- **THEN** the zone shows the error for a row with too many values naming row 5 ("Row 5 has more values than the header has columns. ..."), no code is shown, the form keeps its values and focus is on the file button

#### Scenario: Cancel

- **GIVEN** an upload that does not finish
- **WHEN** the user presses "Cancel" in the zone
- **THEN** the request was aborted, the zone is `selected` again, the status region says "Upload cancelled." and no error is shown

#### Scenario: Every error has a message

- **WHEN** the table of messages is checked against the loader's error codes and the statuses of the route
- **THEN** every code that the route can return, and every status listed in the design, has a message, and a code that is not known gets the generic message for a rejected file

### Requirement: Autofill keeps the field's tokens

A text field filled by the browser's autofill SHALL keep the field's own tokens (background `surface-default`, text `text-default`) in light and dark; the browser's yellow or blue fill SHALL NOT show.

#### Scenario: Autofill

- **WHEN** the browser autofills the Password field of the Connect form
- **THEN** the field looks as an unfilled one with the same text colour

### Requirement: The read-only select

A select of the forms (`SelectInput` of `src/ui`) SHALL have a `readonly` state (Figma: Select `state=readonly`) for a value the person sees but cannot change: a focusable text input with `readonly` holding the chosen value's text, not a `select`, so it opens no list. It keeps the label, hint and error links, height, radius, padding and text style of "The native select", and has no chevron, no border, the `surface-sunken` fill and no hover change.

#### Scenario: The read-only field

- **WHEN** a `SelectInput` "Dashboard" is rendered read-only with the value "Shop sales"
- **THEN** it renders an `input` with `readonly` and the value "Shop sales", no `select` and no chevron, a `surface-sunken` background, a border width of 0 and the height `size-control-m`

#### Scenario: Keyboard and screen reader

- **WHEN** the person tabs to the read-only "Dashboard" field and presses Space, Enter, Alt+Down and a letter
- **THEN** the field has focus with the focus ring, no list opens, the value stays "Shop sales", and its accessible name is "Dashboard" with the read-only state exposed

#### Scenario: Pointer

- **WHEN** the read-only field is clicked or hovered
- **THEN** no list opens and its fill stays `surface-sunken`

#### Scenario: Contrast and focus ring

- **WHEN** the read-only field is shown in the light and the dark theme and focused by keyboard
- **THEN** `text-default` on `surface-sunken` is at least 4.5:1 and the focus ring of `pl-field-native` is drawn

### Requirement: The searchable select

`SelectInput` of `src/ui` SHALL take a `searchable` prop (Figma Select `searchable=true`, 615:24168) for one value from a long list: it then takes options as data and renders the design-system `SearchableSelect` (a trigger and its `SelectMenu`, 615:24257) in the same `FormField`. Without `searchable` it is the same select with the plain menu ("The plain select menu"): there is no native `<select>` in the app; with `readOnly` it is "The read-only select". No shadcn, Radix or cmdk is added; it reuses `Combobox`, `ComboboxOption`, `MenuSection`, `MenuMessage` and `useTopLayer`.

#### Scenario: Without searchable, and read-only

- **WHEN** a `SelectInput` is rendered without `searchable`, and another with `searchable` and `readOnly`
- **THEN** the first is the `SearchableSelect` with `search` false of "The plain select menu", and the second is the read-only input of "The read-only select", which opens no menu

#### Scenario: The field's links

- **WHEN** a searchable `SelectInput` "Time zone" is rendered with a hint, and then with an error
- **THEN** the trigger has the `FormField`'s `id` and `aria-describedby` naming the hint, then the error, and `aria-invalid="true"` with the error

#### Scenario: No new dependency

- **WHEN** the `package.json` files and the lockfile are compared with `main` before this change
- **THEN** no package is added

### Requirement: Searchable select props

`SearchableSelect` SHALL be generic, with no time zone knowledge: `options` (`{ value, label, trailing?, description?, title?, terms? }`, in display order), `value`, `onChange`, `valueText` (the trigger text of an option), `suggested` (values shown first, optional), `sectionLabels` (`{ suggested, rest }`), `searchLabel` (placeholder and name of the search field), `noMatch` (the empty text of a query) and `match` (by default: case-insensitively, the label, value or a term contains the query). It SHALL also take, all optional and changing nothing when absent: `actions` (`{ key, label, icon, onSelect }[]`, "Actions under the list of a SelectMenu"), `note` (a string, one line pinned under the search field, "The pinned note and pinned actions"), `placeholder` and `truncate` (`"end"`, the default, or `"middle"`, "A trigger cut in the middle, and a placeholder"). An option's `description` is "Options with a description line"; its `title` is the full text shown as the row's and the trigger's `title` (default none).

#### Scenario: The default match

- **GIVEN** options "Lisbon" (value `Europe/Lisbon`) and "Kyiv" (value `Europe/Kyiv`, terms `["Europe/Kiev"]`) and no `match`
- **WHEN** the person types "KIEV", then "lisb", then "europe/"
- **THEN** "KIEV" lists Kyiv, "lisb" lists Lisbon, and "europe/" lists both in `options` order

#### Scenario: A caller's match

- **GIVEN** a `match` that accepts every option whose `trailing` is "UTC+2"
- **WHEN** the person types "+2"
- **THEN** only the options with the trailing text "UTC+2" are listed

#### Scenario: The new props are optional

- **WHEN** the report dialog's Time zone and the currency select of Sources are opened
- **THEN** they show no description line, no action block and no placeholder, their trigger is cut at the end, and their rows and keys are as before this change

### Requirement: The searchable select trigger

The trigger SHALL be a `button` that looks like the closed plain select (the same component without search) in every state (size, frame, text, chevron, hover, focus, error, disabled) and shows `valueText` of the chosen option with an ellipsis, in the `control` text style of the text fields beside it (decided by the designer on #713; Figma follows the code). While open its border is `accent-fill` with the `open-ring`. It SHALL have `aria-haspopup="listbox"`, `aria-expanded`, `aria-controls` while open, and the name of the label followed by the value. A click, Enter, Space, ArrowDown and ArrowUp open it; disabled, nothing opens.

#### Scenario: The closed trigger looks like the plain select

- **WHEN** a searchable "Time zone" showing "Kyiv · UTC+2" and a plain "Day of month" are rendered side by side, at rest, hovered, keyboard-focused, with an error and disabled, in the light and the dark theme
- **THEN** in each state the two fields have the same height, border, radius, fill, padding, text style and chevron, and the searchable one is a `button` with `aria-haspopup="listbox"`, `aria-expanded="false"` and the accessible name "Time zone Kyiv · UTC+2"

#### Scenario: Open keys

- **WHEN** the person focuses the trigger and presses, on separate openings, Enter, Space, ArrowDown and ArrowUp, and clicks it once
- **THEN** each opens the menu, the trigger has `aria-expanded="true"`, the `accent-fill` border and the open ring, and `aria-controls` names the listbox

#### Scenario: Disabled

- **WHEN** a disabled searchable select is clicked and, focused by script, gets Enter
- **THEN** no menu opens and `onChange` is not called

### Requirement: The SelectMenu popup

The `SelectMenu` SHALL be in the top layer, 4 px below the trigger (above it when there is more room there), as wide as the trigger but at least 280 px and at most the viewport less `space-4` per side, with the surface and motion of `ComboboxMenu`. From the top: a search row, a `MenuDivider`, the `note` when the select has one, then the list, at most 256 px high (8 rows of `size-control-m`), scrolling under the fixed search row and note, and, when the select has `actions`, the pinned action block. The 256 px is the height of the scrolling list only; the note and the actions come on top of it. 280 and 256 px are named custom properties.

#### Scenario: The popup (Figma 615:24169)

- **WHEN** the menu of a 240 px trigger opens with room below it
- **THEN** it is in the top layer 4 px below the trigger, 280 px wide, with `surface-popover`, a 1 px `border-strong` border, `radius-widget`, `shadow-popover` and `space-1` padding top and bottom, and the search row (`size-control-m` high, `SearchIcon` 16 px in `icon-subtle`, the placeholder in `text-subtle`) above a `MenuDivider`

#### Scenario: Eight rows, then scroll

- **GIVEN** the menu holds more than 8 rows
- **WHEN** it opens in a window with room below the trigger
- **THEN** the list is 256 px high and scrolls, the search row and the divider stay at the top while it scrolls, and ArrowDown past the last visible row scrolls the active option into view

#### Scenario: A narrow window

- **WHEN** a dialog with a searchable select is shown 375 px wide and the menu is opened
- **THEN** the menu lies inside the viewport with at least `space-4` on each side, the page has no horizontal scroll, and the trailing texts of its rows are not cut

### Requirement: The SelectMenu search and list

The search field SHALL be the `combobox` (named by `searchLabel`, `aria-expanded="true"`, `aria-controls` the list, `aria-autocomplete="list"`, `aria-activedescendant`), empty and focused on each open. The list is a `listbox` named by the field label (a plain region while it holds only a message). With no query: a section `suggested`, then `rest`, no value twice. With a query: one flat list of matches in `options` order. No match: only `MenuMessage` `empty` with `noMatch`, followed by the action block when the select has `actions` ("Actions under the list of a SelectMenu"); the list is then a `listbox` that holds the actions, and no row is active until an arrow key is pressed.

#### Scenario: Opening

- **WHEN** the menu opens on the value "Europe/Kyiv" with `suggested` `["Europe/Kyiv"]`
- **THEN** focus is in the empty search field "Search time zones" (`role="combobox"`), the list shows the section "Your time zone" with "Kyiv" and then "All time zones" without "Kyiv", and "Kyiv" is active through `aria-activedescendant` and scrolled into view

#### Scenario: Typing filters and changes nothing (Figma 615:24232)

- **GIVEN** the menu is open on the value "Europe/Kyiv"
- **WHEN** the person types "lon"
- **THEN** the list is one flat list of the matching options with no section label, the first match is active, the trigger still shows "Kyiv · UTC+2", and `onChange` has not been called

#### Scenario: No match (Figma 615:24247)

- **WHEN** the person types "xyz" and no option matches
- **THEN** the list shows only "No time zones match “xyz”." (`MenuMessage` `empty`), the list region has no `listbox` role and no option, ArrowDown and Enter change nothing, and the value is unchanged

#### Scenario: A fresh query on each open

- **GIVEN** the person typed "par" and closed the menu with Escape
- **WHEN** the menu is opened again
- **THEN** the search field is empty and the sections are shown

#### Scenario: No match with actions

- **GIVEN** a searchable select with two `actions`
- **WHEN** the person types a query that no option matches
- **THEN** the list is a `listbox` that holds the message and, under a `MenuDivider`, the two actions as options; no option is active, Enter does nothing, and ArrowDown makes the first action active

### Requirement: Options with trailing text and a check

`ComboboxOption` SHALL take `trailing` and `selected` (Figma MenuItem `trailing`, 253:1829). The label truncates; `trailing` follows in `text-subtle`, tabular figures, never truncated; with `selected` defined a 16 px check slot ends the row, `CheckIcon` drawn only when true. `aria-selected` then follows `selected`; the active row is the one `aria-activedescendant` names, in `surface-hover`, and hover makes a row active. Options without the props are unchanged. The check slot and `trailing` SHALL be used only in lists where a row can be selected; action menus, where no row is ever checked, have neither (decided by the designer on #713).

#### Scenario: Trailing text and the check slot

- **WHEN** the rows "Kyiv" `UTC+2` (chosen), "Kolkata" `UTC+5:30` and a row with a label too long for the menu and `UTC−3` are shown
- **THEN** every trailing text is shown whole in `text-subtle` with `font-variant-numeric: tabular-nums`, the long label ends in an ellipsis, the right edges of the trailing texts are at the same x in every row, only "Kyiv" shows the check mark, "Kyiv" has `aria-selected="true"` and the others `aria-selected="false"`

#### Scenario: One highlight

- **GIVEN** the menu is open with "Kyiv" active
- **WHEN** the pointer hovers "Lisbon"
- **THEN** "Lisbon" is the active option named by `aria-activedescendant` and is the only row in `surface-hover`

#### Scenario: Share is unchanged

- **WHEN** the Share picker's `ComboboxMenu` is open with ArrowDown pressed once
- **THEN** its options have no check slot and no trailing text, and the active option has `aria-selected="true"` as before

#### Scenario: Contrast and checks

- **WHEN** the Storybook stories of the searchable select (closed, open on the default content, results, empty, a long label) are checked in the light and the dark theme
- **THEN** `text-subtle` on `surface-popover` and on `surface-hover` is at least 4.5:1, the a11y check (axe) passes with no new allowlist entry, and the layout check passes

### Requirement: Keys and pointer of the searchable select

Focus SHALL stay in the search field while the menu is open. ArrowDown and ArrowUp move the active option as in `Combobox` and keep it in view; Enter chooses it, closes the menu and returns focus to the trigger; Escape closes with no change, returns focus to the trigger and does not reach a dialog; Tab closes with no change. A click on an option chooses it like Enter; a click outside closes with no change. Typing never changes the value. `onChange` is called once, and not for the current value.

#### Scenario: Choosing with the keyboard

- **GIVEN** the menu is open with the flat results of a query
- **WHEN** the person presses ArrowDown and then Enter
- **THEN** the second result was active and is chosen, `onChange` was called once with its value, the menu is closed and focus is on the trigger

#### Scenario: Escape inside a dialog

- **GIVEN** the menu is open inside a `Dialog` and the person has typed "par" and moved the highlight
- **WHEN** the person presses Escape
- **THEN** the menu closes, the value is unchanged, `onChange` was not called, focus is on the trigger and the dialog is still open; a second Escape is the dialog's

#### Scenario: Tab and a click outside

- **WHEN** the menu is open and the person presses Tab, and later opens it again and clicks outside it
- **THEN** each time the menu closes with no change and `onChange` is not called

#### Scenario: Choosing with the pointer

- **WHEN** the person clicks a row
- **THEN** it is chosen, `onChange` is called once with its value, the menu closes and focus is on the trigger

#### Scenario: Choosing the current value

- **WHEN** the person opens the menu and presses Enter on the chosen row
- **THEN** the menu closes and `onChange` is not called

### Requirement: A first option outside the sections

`SearchableSelect` SHALL take an optional `leading` option (`{ value, label }`, Figma 617:24376). With no query it is the first row, above the first section and in none. It is an option like the others: check slot, `aria-selected`, `valueText`, reached by ArrowUp from the first row of the first section, active and in view on opening when it is the value, chosen by Enter or a click. With a query it is never listed, whatever `match` returns. Without `leading` nothing changes.

#### Scenario: First, outside the sections

- **GIVEN** a searchable select with `leading` "None — show plain numbers", `suggested` `["UAH"]` and the value `UAH`
- **WHEN** the menu opens and the person presses ArrowUp once
- **THEN** the first row of the listbox is "None — show plain numbers", it is in no `role="group"`, the group "Suggested" follows it, and after ArrowUp it is the active option

#### Scenario: Not a result

- **WHEN** the person types a query that the label of `leading` contains
- **THEN** the flat results do not include it

#### Scenario: Chosen

- **WHEN** the person opens the menu on another value and presses Enter on the leading row
- **THEN** `onChange` is called once with its value, the trigger shows its `valueText`, and on the next opening it has the check and `aria-selected="true"`

#### Scenario: Time zone unchanged

- **WHEN** the report dialog's Time zone is opened
- **THEN** it has no row before "Your time zone"

### Requirement: Access icons

The design system SHALL export the icons `SearchIcon` (Lucide `search`), `UserIcon` (`user`), `UsersIcon` (`users`), `KeyRoundIcon` (`key-round`), `LockIcon` (`lock`) and `CopyIcon` (`copy`), from the pinned `lucide-react`, each 16 px by default with the `pl-icon` class and `aria-hidden="true"`, like the existing icons of `icons.tsx`. `SearchIcon`, `UserIcon`, `UsersIcon`, `KeyRoundIcon` and `LockIcon` have no hover gesture. `CopyIcon` has the `copy` gesture (the front sheet peels off), which plays when a `Button`, `IconButton` or `MenuItem` around it is hovered or focused; where it is not in a control it stays still. `LoaderCircleIcon` already exists and is reused.

#### Scenario: The icons (Figma 509:13800, 509:13808, 509:13820, 509:13828, 593:22075)

- **WHEN** each new icon is rendered with no props
- **THEN** it is a 16 px `svg` with the class `pl-icon` and `aria-hidden="true"`, drawn from the Lucide icon of its name; `CopyIcon` also has the class `pl-gesture--copy`

#### Scenario: A size

- **WHEN** `LockIcon` is rendered with `size={12}`
- **THEN** it is 12 px

### Requirement: Radio and RadioOption

The design system SHALL provide `Radio`, a native `input type="radio"` drawn as a 16 px circle, and `RadioOption` `{ name, value, checked, onChange, label, description?, disabled? }`, a `Radio` with its label and description, for a choice of one among a few options shown at once. The input SHALL stay native (keyboard, grouping by `name`, the form value and the arrow keys between options of a group are the browser's).

- `Radio`: `appearance: none`, 16 px, a 1 px `border-control` circle on `surface-default`; checked, a filled `accent-fill` circle with a `text-on-accent` dot of 6 px in its centre; on keyboard focus (`:focus-visible`) the focus ring of `TextField`; disabled, `border-default` and, checked, the fill in `text-subtle`, with `cursor: not-allowed`.
- `RadioOption`: a `label` element that holds the `Radio` and a column, `space-2` apart, the radio aligned with the first line; the label text in `body` and `text-default`; the description under it in `label` and `text-muted`, wrapping; at least 56 px high when it has a description. The `Radio` SHALL be described by the description (`aria-describedby`). Disabled, the label text is `text-muted` and the description stays readable (`text-muted`), and a click on it does nothing.
- A group of options SHALL be a `fieldset` with a `legend`; the design system does not add a group component.

Every colour, size and text style SHALL be a token; the 16 px and the 6 px have no token and SHALL be named custom properties in the stylesheet of the radio.

#### Scenario: The states (Figma 512:13861, 512:13901)

- **WHEN** a `RadioOption` is rendered unchecked, checked, focused by keyboard, and disabled in each check state, in the light and the dark theme
- **THEN** each looks as above, the input is an `input type="radio"`, and the a11y check passes with no allowlist entry

#### Scenario: Keyboard

- **GIVEN** two `RadioOption`s with the same `name` in a `fieldset`, the first checked
- **WHEN** focus is on the first and the person presses ArrowDown
- **THEN** the second is checked and has focus, and `onChange` is called once with its value

#### Scenario: Disabled

- **WHEN** the person clicks a disabled `RadioOption`
- **THEN** nothing changes, `onChange` is not called, and its description is still read with the radio

### Requirement: Combobox and ComboboxMenu

The design system SHALL provide `Combobox` `{ label, placeholder, value, onValueChange, open, activeId?, onKeyDown?, children }`, a text field that filters a list shown under it, and `ComboboxMenu`, that list. They follow the ARIA combobox pattern with a listbox popup.

- `Combobox`: a field 32 px high with the look of `TextField` (`border-control`, `radius-control`, `surface-default`, the `control` text style, `text-subtle` placeholder, the same hover, focus and disabled states), the `search` icon (16 px, `icon-muted`, `aria-hidden`) at its left with `space-2` between it and the text. The `input` SHALL have `role="combobox"`, `aria-expanded` (the `open` prop), `aria-controls` naming the `ComboboxMenu`, `aria-autocomplete="list"`, `aria-activedescendant` naming the active option while one is active, and an accessible name (`label`; the visible heading above the field may be that name).
- `ComboboxMenu`: a `role="listbox"` popup under the field, 4 px (`space-1`) below it and as wide as it, with the look of the design-system `Menu` (`surface-popover`, 1 px `border-strong`, `radius-widget`, `shadow-popover`, `space-1` padding top and bottom), in the top layer like an open menu ("An open menu is in the top layer"), at most 320 px high and scrolling past that. Its options SHALL be `role="option"` rows with the look of a `MenuItem` (`size-control-m` high, `0 space-3` padding, the `control` text style, an optional 16 px leading icon in `icon-muted`), `surface-hover` when active; it can hold `MenuSection`s and a `MenuMessage` (`dialog-notice`, "Menu sections and messages").
- Keys, with focus staying in the field: ArrowDown and ArrowUp move the active option (and open the menu when it is closed and has options), skipping section labels and messages; Enter chooses the active option; Escape closes an open menu and, only when it is closed, is left to the dialog; typing changes the value and keeps the menu open. A pointer click on an option chooses it. Choosing SHALL NOT move focus out of the field.

#### Scenario: The field (Figma 509:13853)

- **WHEN** a `Combobox` is rendered empty and filled, at rest and with keyboard focus, in both themes
- **THEN** it is 32 px high with the `search` icon at its left, the placeholder "Search by name, or type a group" in `text-subtle` when empty, and the focus ring of `TextField` when focused

#### Scenario: Results (Figma 510:13807)

- **WHEN** the menu is open with a section "People" holding "Finn Larsen" and "Fiona Chen" and a section "Groups" holding "finance" and "Add group “fin”"
- **THEN** the field has `aria-expanded="true"`, the popup is a `listbox` with four `option`s in two groups, and ArrowDown twice makes "Fiona Chen" active through `aria-activedescendant` while focus stays in the field

#### Scenario: Empty and loading (Figma 510:13861, 510:13881)

- **WHEN** the menu shows a `MenuMessage` `empty` "No people match “xyz”." with the option "Add group “xyz”", and later only a `MenuMessage` `loading` "Searching…"
- **THEN** in the first case ArrowDown makes "Add group “xyz”" active and the message is skipped; in the second there is no option to make active

#### Scenario: Escape

- **GIVEN** a `Combobox` with its menu open inside a dialog
- **WHEN** the person presses Escape once, then again
- **THEN** the first Escape closes the menu and leaves the dialog open, and the second is the dialog's

### Requirement: LevelSelect

The design system SHALL provide `LevelSelect` `{ label, value, onChange, disabled? }`, the level of a grant on a dashboard, drawn as a select whose list is a custom listbox with a check mark (Figma 583:21897), not a native `select`. The options SHALL be "Can view", "Can edit" and "Can manage" (values `view`, `edit`, `manage`); an option MAY have a description, shown as the design-system `Tooltip` of the option on hover and on keyboard focus and given to the option as `aria-describedby`: "Can manage" has "Can edit and share"; "Can view" and "Can edit" have none (the Designer drew one).

- **The button**: 136 px wide, 32 px high, with the look of `TextField` (`border-control`, `radius-control`, `surface-default`, `control` text style, the focus ring), the current option's text and, at the right, `ChevronDownIcon` (16 px, `icon-subtle`); `aria-haspopup="listbox"`, `aria-expanded`, `aria-controls` naming the list, and the accessible name `label` followed by the current level ("Level for Finn Larsen Can edit"). Disabled: `aria-disabled`, `text-muted`, nothing opens.
- **The list**: the `ComboboxMenu` look (`surface-popover`, 1 px `border-strong`, `radius-widget`, `shadow-popover`, `space-1` padding, in the top layer, 4 px below the button and aligned to its right edge, at least 176 px wide), `role="listbox"` with three `role="option"` rows like `ComboboxMenu`'s options; the current option has `aria-selected="true"` and the `CheckIcon` (16 px, `icon-default`, `aria-hidden`) at its right.
- **Keys** (ARIA listbox pattern): on the button, Enter, Space, ArrowDown and ArrowUp open the list with focus on the current option; in the list ArrowDown and ArrowUp move focus (not wrapping), Home and End go to the first and the last, Enter and Space choose the focused option, close the list and return focus to the button; Escape closes it without a change and returns focus to the button (the dialog stays open: the list took the key); Tab closes it without a change. A click on an option chooses it; a click outside closes it. Choosing the current option calls nothing. `onChange` is called once with the new value.

The 136 px and 176 px have no token and SHALL be named custom properties in its stylesheet.

#### Scenario: Level menu (Figma 583:21897, 584:21328)

- **WHEN** the person opens "Level for Finn Larsen" whose value is `edit`
- **THEN** a `listbox` shows "Can view", "Can edit" with a check mark and `aria-selected="true"`, and "Can manage", focus is on "Can edit", and hovering or focusing "Can manage" shows the tooltip "Can edit and share"

#### Scenario: Keyboard choice

- **WHEN** focus is on the closed button with `view`, and the person presses ArrowDown, ArrowDown, Enter
- **THEN** the list opened on "Can view", "Can edit" was chosen, `onChange` was called once with `edit`, the list is closed and focus is on the button

#### Scenario: Escape

- **GIVEN** the list is open inside a dialog
- **WHEN** the person presses Escape
- **THEN** the list closes, nothing changes, focus is on the button, and the dialog is still open

#### Scenario: Disabled

- **WHEN** a `LevelSelect` is disabled and clicked
- **THEN** no list opens and `onChange` is not called

### Requirement: Options with a description line

A `ComboboxOption` SHALL take an optional `description` (Figma MenuItem). The row then shows the label (`body`, `text-default`, at most two lines) over the description (`caption`, `text-subtle`, one line, cut at the end), the check slot centred at the right, at least `size-control-m` high; the list keeps its maximum height and scrolls. A row without `description` is unchanged. `description` and `trailing` SHALL NOT be used together in one list.

#### Scenario: Two lines

- **WHEN** a menu shows the rows "orders.csv" with the description "CSV · 30,534 rows" (chosen) and "CRM" with "PostgreSQL"
- **THEN** each row shows its label in `body` / `text-default` and under it the description in `caption` / `text-subtle`, only "orders.csv" shows the check at the right, and the accessible name of the first is "orders.csv CSV · 30,534 rows"

#### Scenario: Wrapping and the middle cut

- **GIVEN** a 280 px menu
- **WHEN** it shows a row whose label is "monthly_sales_by_region-2024.final.csv", and one whose label is "quarterly_revenue_export_all_regions_final_reviewed_by_finance_2024-Q3_v12.csv"
- **THEN** the first wraps onto two lines at one of `_`, `-` or `.` with no word broken; the second shows two lines with an "…" inside them and ends with "v12.csv", and its `title` is the whole label

#### Scenario: Time zone and currency keep one line

- **WHEN** the Time zone and the currency menus are opened
- **THEN** their rows have one line, the trailing text at the right and no description

#### Scenario: Contrast and checks

- **WHEN** the Storybook stories of a menu with description rows (closed, open, a long label, chosen) are checked in the light and the dark theme
- **THEN** `text-subtle` on `surface-popover` and on `surface-hover` is at least 4.5:1, the a11y check (axe) passes with no new allowlist entry, and the layout check passes

### Requirement: Actions under the list of a SelectMenu

When `SearchableSelect` has `actions`, its `SelectMenu` SHALL end with them: a `MenuDivider`, then one row per action in the given order, with its 16 px icon before the label in `icon-muted` (the `icon` of `ComboboxOption`), the label in the row's text style, no check slot and no trailing text. The block SHALL be pinned at the bottom of the menu, outside the scrolling list, after it and below its divider, so that it stays in view however many options there are. It SHALL be shown with no query, with a query and when nothing matches; it is never filtered by the query. In the `listbox` the actions SHALL be `role="option"` rows in one `role="group"` of their own, with `aria-selected="false"`, reached by ArrowDown from the last option and ArrowUp from the first action. Enter on an active action, or a click on it, SHALL close the menu with no change of the value, not call `onChange`, and then call the action's `onSelect`; focus is then the caller's (a dialog it opens takes it). When the menu holds the actions and no option there SHALL still be a search field, the message and the actions; a select with no options at all is the caller's to avoid. Without `actions` the menu SHALL be unchanged.

#### Scenario: The block

- **WHEN** a searchable select with the options "A", "B" and the actions "Upload CSV…" (`file-text`) and "Connect database…" (`database`) is opened
- **THEN** after "B" there is a divider and the two actions with their icons and no check slot, in one `role="group"`, and the last action is the last row of the list

#### Scenario: Keys

- **GIVEN** the menu is open on "B" with no query
- **WHEN** the person presses ArrowDown, and then Enter
- **THEN** "Upload CSV…" was active, the menu closes, the value is still "B", `onChange` was not called, and the action's `onSelect` was called once

#### Scenario: Kept during a search

- **WHEN** the person types "a", and then "zz"
- **THEN** with "a" the list holds "A" and the two actions, with "zz" the message and the two actions

### Requirement: A trigger cut in the middle, and a placeholder

With `truncate="middle"` the trigger of `SearchableSelect` SHALL show its text on one line cut in the middle when it does not fit: characters in its middle are replaced by "…" so that its start and its end are kept, about as many characters of each, cut again when the trigger's width changes; its `title` SHALL be the chosen option's `title` (the whole text). The accessible name stays the label followed by the whole value text. With `placeholder` and no chosen option the trigger SHALL show the placeholder in `text-subtle`, and its accessible name is the label followed by the placeholder; the placeholder is not an option, not in the list, and cannot be chosen. Without these props the trigger is unchanged ("The searchable select trigger").

#### Scenario: The middle cut

- **GIVEN** a 300 px trigger with `truncate="middle"` whose value text is "quarterly_revenue_export_all_regions_final_reviewed_by_finance_2024-Q3_v12.csv"
- **WHEN** it is rendered, and later the trigger is 200 px wide
- **THEN** each time it shows one line that starts with "quarterly", ends with "v12.csv" and has "…" inside, its `title` is the whole text, and its accessible name ends with the whole text

#### Scenario: The placeholder

- **WHEN** a searchable select "Data source" with `placeholder` "Choose a source" and no value is rendered, and its menu is opened
- **THEN** the trigger reads "Choose a source" in `text-subtle`, its accessible name is "Data source Choose a source", no row of the list is "Choose a source", and no row has the check

### Requirement: A ghost trigger for the searchable select

The searchable `SelectInput` SHALL take an optional `trigger="ghost"` with an optional `leadingIcon`. A ghost trigger SHALL look like a ghost `Button` of size `s` (`size-control-s` high, no border, no fill at rest, `surface-hover` on hover, the focus ring of a button on keyboard focus) and hold, in one line, the leading icon, the value text (`valueText` of the chosen option, cut as `truncate` says) and `chevron-down`. It SHALL have no visible label; its accessible name SHALL be the `label` followed by the value, as for the framed trigger. Everything else (the keys that open it, `aria-haspopup`, `aria-expanded`, `aria-controls`, the `SelectMenu` popup and its placement, the search, the actions) SHALL be those of the framed trigger. Without `trigger` the framed trigger is unchanged. It SHALL have stories in light and dark: at rest, hovered, keyboard-focused, open, and with a long name cut in the middle.

#### Scenario: A ghost trigger

- **WHEN** a searchable select with `trigger="ghost"`, `label="Data source"`, `leadingIcon` the `database` icon and the value "CRM" is rendered
- **THEN** it is a `button` with no border, the icon, "CRM" and a chevron, named "Data source CRM", with `aria-haspopup="listbox"`; it is `size-control-s` high and its fill is `surface-hover` while hovered

#### Scenario: The framed trigger is unchanged

- **WHEN** the "Time zone" searchable select is rendered with no `trigger`
- **THEN** it looks and behaves as before this change

### Requirement: The pinned note and pinned actions

A `SearchableSelect` with `note` SHALL show it as one line pinned directly under the search row and its divider, outside the scrolling list, in `caption` and `text-subtle`, with `space-3` at the left and right (the same inset as the option rows), and no more than one line (cut at the end, with the full text as `title`). It SHALL be shown with no query, with a query and when nothing matches, and it is never filtered. It is not an option: it takes no focus, is not in the key order and is not a `role="option"`; the combobox is described by it (`aria-describedby`). Without `note` the menu is unchanged. The action block ("Actions under the list of a SelectMenu") is pinned in the same way at the bottom: the options scroll between the note and the divider above the actions, and the actions never scroll. The keys, the `listbox` and the `role="group"` of the actions are unchanged: ArrowDown from the last option reaches the first action and the list scrolls the active option into view under the pinned parts. The pinned parts SHALL have stories in light and dark: a note with a short and with a long list, and actions with a long list.

#### Scenario: The note does not scroll

- **GIVEN** a select with the `note` "Dashboards without KPI cards aren't listed." and 20 options
- **WHEN** the menu opens and the list is scrolled to its end
- **THEN** the note is still directly under the search row, `caption` in `text-subtle`, `space-3` from the left edge, and is not a row of the list

#### Scenario: The note with no match

- **WHEN** the person types a query that matches nothing
- **THEN** the note is shown above the empty message

#### Scenario: The note is not an option

- **WHEN** the person presses ArrowDown and ArrowUp through the menu
- **THEN** the note is never active and is not counted as a row

#### Scenario: Actions stay in view

- **GIVEN** a source picker with 30 sources and the actions "Upload CSV…" and "Connect database…"
- **WHEN** the menu opens and the list is scrolled to its middle
- **THEN** the divider and the two actions are at the bottom of the menu, not scrolled, and the list is at most 256 px high above them

#### Scenario: Keys reach pinned actions

- **GIVEN** the menu is open on the last option of a long list
- **WHEN** the person presses ArrowDown
- **THEN** "Upload CSV…" is active though it lies outside the scrolling list, and Enter calls its `onSelect` as before

### Requirement: The plain select menu

Every select of the app SHALL open the design-system `SelectMenu`; no `<select>` element SHALL remain in `packages/frontend` or `packages/design-system` (a test greps for it). A select without `searchable` (`SelectInput` of `src/ui`, the operator and measure selects of the alert form, the "Event" filter of Activity, the SSL mode, the day of the month, the sort setting of the inspector) SHALL render `SearchableSelect` with `search={false}`, the `SelectMenu` variant `content=plain` (Figma PTD-Components, Forms): the surface of the searchable menu (`surface-popover`, `border-strong`, `radius-widget`, `shadow-popover`), without the search row and its divider; rows of `size-control-m` (32 px), the chosen one with the check on the right, the hovered or active row on `surface-hover`; as wide as the trigger and at least 280 px; no cap of 8 rows (that cap exists to make room for the search row): the menu is as tall as the window allows, opens upward when there is more room above, and otherwise shrinks and its list scrolls in a `ScrollArea` (thin scrollbar and the fade over the bottom edge, as in a table). The `<option>` children of `SelectInput` are read as the options; `onChange` gets the value. The keyboard and the screen reader SHALL be those of a native select: the trigger is a `button` (`aria-haspopup="listbox"`) named by the label and the value; ArrowDown, ArrowUp, Home and End move the active row, typing jumps to the first row whose text starts with what was typed (kept for 700 ms; one letter repeated cycles through the rows that start with it) and never filters, Enter (and a space with nothing typed) chooses, Escape closes and gives focus back to the trigger, Tab closes; the list is a `listbox` named by the label and the chosen row is `aria-selected`.

#### Scenario: Activity filter

- **WHEN** the "Event" filter of Settings → Activity (14 rows) is opened
- **THEN** a custom menu shows all 14 rows with no search row and no scrolling in a tall window, the chosen row has the check on the right, and the menu follows the theme in light and dark

#### Scenario: A short window

- **WHEN** a plain select with 14 rows is opened in a window 320 px high
- **THEN** the menu lies inside the window, its list scrolls, and the fade shows over the bottom edge until the end

#### Scenario: Typeahead

- **WHEN** the menu is open and the person types "ex"
- **THEN** the first row that starts with "ex" is active, no row is hidden, and Enter chooses it

#### Scenario: No native select

- **WHEN** the sources of the frontend and the design system are searched for a `<select` element
- **THEN** there is none

### Requirement: The ideas menu popup (1 of 4)

The design system SHALL provide `IdeasMenu` `{ anchor, open, activeId, onActiveChange, onPick, sections, query, status, id }`: the surface of the `SelectMenu` popup without its search row, for a menu whose search is a field outside it.

#### Scenario: The popup

- **WHEN** the menu opens above a 308 px field in the 340 px panel
- **THEN** it is in the top layer 4 px above the field, 308 px wide, with `surface-popover`, a 1 px `border-strong` border, `radius-widget` and `shadow-popover`, and has no search row and no divider

### Requirement: The ideas menu popup (2 of 4)

It is built from `ComboboxMenu`, `MenuSection` and `MenuMessage` and has the look of "The SelectMenu popup": the top layer, `surface-popover`, a 1 px `border-strong` border, `radius-widget`, `shadow-popover`, `space-1` padding top and bottom.

It SHALL be as wide as its anchor (the field), with no minimum of 280 px, and above it, 4 px (`space-1`) from its top edge, flipping below under the rule of `chat-panel` "Accessibility, themes and widths of the ideas menu".

#### Scenario: More than eight rows

- **GIVEN** the menu holds 30 rows
- **THEN** the menu is 378 px high where there is room, and its list scrolls, and ArrowDown past the last visible row scrolls the active row into view

### Requirement: The ideas menu popup (3 of 4)

The menu SHALL be at most 378 px high, border and padding included, and at most the room on its side of the field less `space-4`, whichever is smaller, and its list scrolls past that; the sections have no sticky label.

A row SHALL be a `ComboboxMenu` option with a 16 px leading icon in `icon-muted` (`aria-hidden`), `surface-hover` when active, and its text in `body` (13/20) on one line with an ellipsis.

#### Scenario: Little room above

- **GIVEN** the field is 120 px from the top of the viewport
- **THEN** the menu flips below the field and still lies inside the viewport

#### Scenario: Room for 300 px

- **GIVEN** 316 px between the top of the viewport and the menu's place above the field
- **THEN** the menu is 300 px high and scrolls

### Requirement: The ideas menu popup (4 of 4)

It SHALL have no focus of its own: the field keeps focus and names the active row with `aria-activedescendant`; a `mousedown` on it is prevented.

`status` is `rows`, `loading` (a `MenuMessage` `loading`) or an `empty` message text (a `MenuMessage` `empty`). The message of `empty` and `loading` is in a polite live region; a menu that holds only a message has no `listbox` role.

#### Scenario: Stories

- **WHEN** Storybook is built
- **THEN** `IdeasMenu` has stories in light and dark: with sections, with a flat list of matches, with "No ideas match", with "Loading ideas…", with a long row, with 30 rows, and in a 340 px and a 320 px container

### Requirement: Upload CSV checks the file before sending

A file SHALL be accepted when exactly one is given, its name ends in `.csv` or `.tsv` (any case) or its type is `text/csv` or `text/tab-separated-values`, it is not empty and it is at most 52428800 bytes (the server also limits to 1000000 rows and 200 columns). Otherwise the field SHALL show the error of the first failed check and keep no file.

#### Scenario: Empty file

- **WHEN** a file of 0 bytes named `sales.csv` is chosen
- **THEN** the zone shows the message for an empty file and no file is kept

### Requirement: Upload CSV keeps the form after cancel or failure

Submit SHALL keep the zone `uploading` with a Cancel that aborts; after it the zone SHALL be `selected` with the file, values kept, no error. A failure SHALL follow the table in the design: caused by the file, on the zone; by the server or the name, as the validation policy says. No message SHALL hold a code. A `csv_malformed` with a `row` SHALL say every row uses the same separator (comma, semicolon or tab), not "separated by commas".

#### Scenario: A wrong type at the server

- **GIVEN** the server answers `415`
- **THEN** the zone shows "Only CSV or TSV files can be uploaded. Choose a file that ends in .csv or .tsv." and the form keeps its values

### Requirement: Where a two-line label breaks

The label SHALL break at a space first. It SHALL break after `_`, `-` or `.` only inside a part without spaces that is longer than the line, and elsewhere only when a piece between those is. A label that does not fit two lines SHALL be cut in the middle with "…", again when the width changes. The row's `title` is the option's whole text and its accessible name the whole label and the description.

#### Scenario: A date in a name

- **WHEN** a row's label is "Importer sales net gross 27-12-2026" and does not fit on one line
- **THEN** it breaks at a space and "27-12-2026" stays whole

### Requirement: ComboboxMenu rows keep control text

A `ComboboxMenu` option SHALL have the box of a `MenuItem` (`size-control-m` high, `0 space-3` padding) with its text in `control`, whatever text style `MenuItem` uses. The rows of `IdeasMenu` are the one exception: `body`.

#### Scenario: An option

- **WHEN** a `ComboboxMenu` other than the ideas menu is open
- **THEN** its rows are 32 px high with `control` text

### Requirement: FileDrop while uploading

While uploading, `FileDrop` SHALL have a solid 1 px `border-default` border, and its Cancel SHALL be a ghost button with the `x` icon.

#### Scenario: Uploading

- **WHEN** a file is being uploaded
- **THEN** the border is solid and Cancel is ghost with an x

### Requirement: RadioOption type

The label of a `RadioOption` SHALL be in `body-strong` and its description in `body`.

#### Scenario: A described option

- **WHEN** a `RadioOption` with a description is rendered
- **THEN** the label is `body-strong` and the description `body`

### Requirement: Switch thumb and disabled colours

The thumb of `Switch` SHALL be 12 px, 2 px from the outer edge of the 28 × 16 px track (Figma 377:4092). `disabled`: off, the track is `surface-sunken` with a `border-default` border and the thumb is `border-strong`; on, the track and its border are `border-strong` and the thumb is `surface-default`. This replaces the 10 px thumb and the disabled colours of “Switch”; the rest of it stays.

#### Scenario: Size

- **WHEN** a switch is off and on
- **THEN** the 12 px thumb starts 2 px from the left edge of the track, then ends 2 px from its right edge

#### Scenario: Disabled

- **WHEN** a disabled switch is off and on
- **THEN** the thumb is `border-strong` on `surface-sunken`, then `surface-default` on `border-strong`, with no opacity

### Requirement: FileDrop error inside the zone

In `error` the zone SHALL hold, centred, `circle-alert` in `status-error`, the title “Couldn’t read this file” (`body-strong`), the reason (`label`, `text-subtle`) and the button “Choose another file” (`s`), as Figma 378:4083. With no single file to name (none chosen, several dropped) the reason stands in the title's place and the button is “Choose file”. The reason is the one `role="alert"` and describes the input; the field's hint stays under the zone. This replaces the error of “FileDrop”.

#### Scenario: A bad file

- **WHEN** `report.pdf` is dropped
- **THEN** the zone shows the icon, “Couldn’t read this file”, the reason and “Choose another file”, and the reason is nowhere else on the page

#### Scenario: No file

- **WHEN** Upload is pressed with no file
- **THEN** the zone reads “Choose a CSV file to upload.” with “Choose file”, and no title about reading

### Requirement: FileDrop while a file is over it

While a file is dragged over the zone it SHALL show the `upload` icon in `accent-fill`, “Drop to upload” (`body-strong`) and “Up to 50 MB · comma, semicolon or tab separated” (`label`, `text-subtle`), with no button, in place of its content (Figma 378:4064). The zone's height SHALL NOT change, and the border and fill are those of “FileDrop”.

#### Scenario: Over and out

- **WHEN** a file is dragged over the zone, across its content, and out
- **THEN** the drop text shows the whole time it is over, the content before it is back after, and the zone keeps its height
