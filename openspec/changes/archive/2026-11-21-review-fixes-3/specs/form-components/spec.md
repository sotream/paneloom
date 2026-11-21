## MODIFIED Requirements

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

### Requirement: FileDrop

`FileDrop` SHALL be a drop zone for one file. It SHALL be a `div` with `role="group"` named by the label of its `FormField` and described by the hint or error line, a 1 px dashed `border-control` border, `radius-control`, `surface-default` fill and `space-4` padding, and it SHALL contain a native `input type="file"` (with `accept`, and never `multiple`) that is visually hidden but not `display: none`, and the `label` of that input, drawn as a secondary `m` Button ("Choose file", "Choose another file" once a file is selected). The input is the one tab stop for choosing a file; Enter and Space on it open the system file chooser, so the zone is fully operable without a pointer; the label shows the focus ring of the Button when the input is focused by keyboard. The `FormField` label SHALL be bound to the input, so its name is the field's label ("CSV file"). The states are: `default` (the `upload` icon in `icon-muted`, the text "Drop a CSV file here, or" in `text-muted`, the button); `dragover` (the border is `icon-default` and the fill `accent-wash`, set while a file is dragged over the zone; the border stays dashed); `selected` (the `file-text` icon, the file name in `text-default` cut with an ellipsis, the size in `text-subtle`, the button "Choose another file"); `uploading` (the `file-text` icon, the file name, an indeterminate progress bar of 2 px with the look and keyframes of the widget's progress bar, `role="progressbar"` with `aria-label` "Uploading <name>" and no `aria-valuenow`, and a secondary `s` Button "Cancel"); `error` (the border is `status-error`, dashed, and the content is that of `default`; the text of the error is the `FormField` line under the zone, never inside it); and `disabled` (a `border-default` border, `text-subtle` text, the input disabled). `FileDrop` SHALL call `onFiles(files: File[])` with every file dropped or chosen and SHALL NOT decide whether they are acceptable (the screen does, so the messages are the screen's); it SHALL call `onCancel` for Cancel. While it is mounted, a file dropped outside the zone SHALL NOT make the browser open it (`dragover` and `drop` on the window are prevented). A `dragleave` into a child SHALL NOT clear `dragover`. The text of an error SHALL be in one element only, the error line of the `FormField` under the zone, which the group and the input name in `aria-describedby` and which has `role="alert"` so that it is announced once; the component SHALL NOT repeat it anywhere else. A persistent visually hidden live region (`role="status"`, `aria-live="polite"`) inside the component SHALL announce only the changes of state: "<name>, <size>, ready to upload." when a file is selected, "Uploading <name>." when uploading starts and "Upload cancelled." after Cancel; it SHALL never hold the text of an error. The bar under reduced motion SHALL be a full-width bar whose opacity pulses over 2 s, as the widget's; nothing in the zone moves.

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
