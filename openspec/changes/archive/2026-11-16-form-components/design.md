## Context

The design system (`packages/design-system`) has Button, IconButton, Menu and the widget parts; every colour, size, radius, space, text style, duration and curve comes from the token variables, and a test fails on a colour or a motion literal. Hover and focus are CSS (`:hover`, `:focus-visible`); disabled is the native attribute and changes colour only. The focus ring is one shape: a 2 px gap in `var(--ring-offset, var(--color-surface-canvas))`, then a 4 px `accent-fill` ring (`controls.css`, `--pl-ring`). Under `prefers-reduced-motion: reduce` only motion is removed (transform, width, clip-path, top; the small audit fixes PR #208 deleted the global opacity-only rule): colour, background, border and shadow changes keep a short fade over `--motion-duration-fast`.

The frontend draws its own forms. `packages/frontend/src/ui/index.tsx` has `TextInput`, `TextArea`, `SelectInput` and `Checkbox` (each a `div.field` with a label, the control, a `p.help` and a `p.field-error`), styled in `ui/ui.css` (`.field input`: `radius-widget`, `border-control`; the global focus style is a 3 px `accent-fill` outline). The places that matter:

- `Sources.tsx` `ConnectForm`: Key (with `KEY_HELP` as its error while the pattern fails), Name, Connection URL (`type="password"`, `autocomplete="off"`), Schema, the currency select; "Connect" is disabled until Key, Name and URL are valid. `UploadForm`: a `TextInput type="file"`, Key, Name, the currency select, a `Notice` "Uploading..." with "Cancel upload", "Upload" disabled until a file, a valid key and a name exist. Failures are one `Notice` (`errorText` maps status or code to a sentence).
- `Access.tsx` `NewToken`: "Token name", two selects, "Create token" disabled while the name is empty. `SignIn.tsx`: "Access token", `type="password"`, `autocomplete="off"`.
- `Settings.tsx` `SettingsBody` (admin): the checkboxes "Send sample values to the model" and "Send category values" and the textarea "Columns to hide" in one form with "Save settings" and one `PUT /api/v1/settings` for all three. `General` has the theme as radios.

The design system has `TrashIcon` (Lucide `Trash2`, which is `trash-2`), `MoonIcon`, `SunIcon`; it has no eye, upload, file or alert icon. Button `danger`, `MenuItem` `tone="danger"` and `MenuDivider` are built.

## Decisions

### 1. Where the components live

Five components and five icons in `packages/design-system/src` (`TextField.tsx`, `PasswordField.tsx`, `FormField.tsx`, `Switch.tsx`, `FileDrop.tsx`; icons in `icons.tsx`), one stylesheet `styles/form.css` imported in `styles.css` (classes `pl-field`, `pl-textfield`, `pl-password`, `pl-switch`, `pl-filedrop`, `pl-field-native`), exports in `index.ts`, and one story file each. No dependency is added (`lucide-react` has `Eye`, `EyeOff`, `Upload`, `FileText`, `CircleAlert`). The frontend keeps its thin `ui` wrappers so a screen reads `<TextInput label help error ... />` as today; they are built from the design-system parts.

### 2. TextField and the focus of an error field

Base per the existing control tokens: height `size-control-m` (32 px), `radius-control`, a 1 px `border-control` border, fill `surface-default`, `control` text style, `space-3` side padding, placeholder `text-subtle`. Hover: border `icon-muted` (not drawn by her; see "To confirm"). Focus: the Button's ring. Disabled: as a secondary Button's disabled (`border-default`, no fill, `text-subtle`).

`state=error` is hers: border `status-error`, no ring. That leaves the question of what a keyboard user sees in an error field. A field whose focus looks the same as its error state without focus fails WCAG 2.4.7 (Focus Visible), and the caret is not a reliable indicator. Options considered:

1. Keep the accent ring in error too. Safest for focus, but it contradicts her "no ring" and the red border would be hidden behind an orange ring.
2. No indication in focus. Rejected: fails 2.4.7.
3. The border stays `status-error` and becomes 2 px while focused, no outer ring.

Decision: option 3. The 2 px is made with an inset shadow of 1 px in `status-error` over the 1 px border (`box-shadow: inset 0 0 0 1px var(--color-status-error)`), so the box does not grow and nothing shifts. It honours "no ring" (nothing is drawn outside the border) and gives focus a visible change that is not colour (thickness). Contrast of the border is 5.8:1 on `surface-default` in both themes (see the table). **To confirm with her**, because it is a thickness cue only; the fallback is option 1.

The error must also be perceivable without colour: the red border is never the only signal. `FormField` shows the `circle-alert` icon and the text, and the control has `aria-invalid="true"` and `aria-describedby` naming the error line.

### 3. PasswordField

A native `input type="password"`, not a text input masked by CSS (`-webkit-text-security`), so assistive technology and the browser treat it as a password. The eye button: the name and the icon swap ("Show password" with `eye`, "Hide password" with `eye-off`); `aria-pressed` is not added, because a pressed state plus a changing name is read twice ("Hide password, pressed"). `IconButton` already shows the name as its tooltip. A `noun` prop changes the word for a field that is not a password ("Show token"); her names stay the default.

The reveal never persists: it is React state of the component, reset when focus leaves the field and its button (`focusout` with a `relatedTarget` outside), on submit and on unmount; it is never written anywhere. Autocomplete is a required prop with no default, so each place decides: `current-password` for a password being entered, `new-password` for one being chosen (neither exists in the app today), `off` for the connection URL and the sign-in token, which are secrets but not account passwords: a password manager must not offer to save or fill them. The value is never put anywhere but the input's value: not in the name of the button, the tooltip, a message or a live region; a test checks the DOM text for a canary. Spell check, auto-capitalise and auto-correct are off.

The eye button sits inside the field at the right (28 px in the 32 px box), after the input in tab order; the input's right padding makes room. The field has no `overflow: hidden`, so the button's focus ring is drawn over the field border.

### 4. FormField

`FormField` is a column with `space-2` between the label, the control and the message line. It takes a function as its child and gives it `{ id, "aria-describedby", "aria-invalid", "aria-required", state }`; the alternative, cloning the child, hides the wiring and breaks for wrapped controls. Rules:

- One line: the error replaces the hint, never both (hers). The error text must therefore carry the rule the hint stated ("Use up to 32 lowercase letters, digits or underscores, starting with a letter." says again what "Lowercase letters, digits, underscore, up to 32." said).
- `aria-describedby` names the line that is shown. `aria-errormessage` is not used: support in screen readers is uneven. The error line is not `role="alert"` and not a live region. An alert on blur interrupts what the screen reader says about the field the person just moved to. What is read instead: on submit, focus moves to the first invalid control and its description (the error) is read with its name and "invalid entry". For a field the person left, the error is read when they return to it. The one case where an error appears with no focus move is a failure of a field by the server; focus moves to that field too (see 7).
- Required marker: most fields of the app's forms are required, so the exception is marked. No asterisk and no colour (an asterisk needs a legend and is announced "star"). A field that must be filled has `aria-required="true"`; a field that may be left empty has " (optional)" in its label text, so it is in the name; a field that always has a value (a select with a default) has neither. The forms are `noValidate`: the browser's own bubbles are not used, the messages are ours.
- The label is a real `label` bound by `htmlFor`; for a `FileDrop` it is bound to the file input.

### 5. Switch

A native `<input type="checkbox" role="switch">` with `appearance: none`, drawn with CSS (the thumb is `::before`). This gives Space, the label, `disabled`, `name` and form behaviour from the browser and the checked state exposed as a switch's, so no `aria-checked` is added (a second attribute that can disagree with the real state is the usual defect of a button-based switch). Enter does nothing, as in the ARIA switch pattern. Geometry: 28 x 16 including the 1 px border, thumb 10 px, 2 px inside, travel 12 px; these are the only literal sizes and are named properties in `form.css` because they are hers in pixels and no size token matches (the controls' tokens are 28 and 32 px high, none is 16).

Colours (hers for the track): off `surface-sunken` with `border-control`, on `accent-fill`. Not hers, so decided: the thumb is `border-control` when off (3.0:1 on the track in light, 3.6:1 in dark; the state is also the position, so colour is not the only signal), `text-on-accent` when on (4.6:1 and 6.2:1 on `accent-fill`); the on border is `accent-fill`; the off hover is a border of `icon-muted`; disabled follows the Button (`surface-inverse-disabled` for on, `border-default` for off, no opacity). The label is the `label` style in `text-muted`, like a FormField's label, to the right of the track; a hint under it is `text-subtle`.

Motion: the thumb's `transform` and the colours of track and border change over `--motion-duration-fast` with `--motion-ease-standard`, the same as the checkbox row of the motion table. Under reduced motion `transform` never animates (`reduced-motion` spec), so the thumb is at its place at once; the colours of track and border keep their fast fade (only movement is removed under reduced motion).

Switch is not a `Checkbox` replacement: a switch takes effect when toggled, a checkbox is saved with a form's button (hers).

### 6. FileDrop

Operable without a pointer is the main requirement. A drop zone alone is not a control, so the control is a native `input type="file"` (kept in the layout but visually hidden, not `display: none`, so it is focusable and exposed) with its `label` drawn as a secondary Button. Enter and Space on a focused file input open the chooser in every browser, so the "Choose file" button is the fallback and the keyboard path in one element. The zone itself is `role="group"` named by the field's label and described by the line under it. Only one file: no `multiple`; if more than one is dropped, `onFiles` still receives all of them and the screen rejects with "Drop one file at a time", rather than the zone silently taking the first (the person would upload a file they did not mean). The zone does not validate; the screen does, so the messages stay in the frontend's `messages.ts` with the rest of the text.

States, hers first: default; dragover (border `icon-default`, fill `accent-wash`); uploading (file, progress, Cancel); error (what is wrong, how to fix it). Added, because the flow needs it: `selected` (the file is chosen, the person still fills Key and Name and presses Upload; it shows `file-text`, the name, the size and "Choose another file"), and `disabled`. The error text is the FormField line under the zone (with `circle-alert`), the border is `status-error` dashed, and the content is the default one so the person can choose another file at once.

Progress is indeterminate. `fetch` has no upload progress event, and the time after the last byte (parsing the file, creating the schema, inserting the rows) is the longer part for a large file, so a byte-count bar would stand at 100% while the server works. The bar reuses the look and the keyframes of the widget's progress bar (2 px, `accent-fill` on `border-default`; under reduced motion a full-width bar pulsing its opacity over 2 s) and is `role="progressbar"` with a name and no value. Cancel aborts the request as "Cancel upload" does now and returns to `selected`. **To confirm with her** (she wrote "progress").

Live region: one always-present `role="status"` region (polite, visually hidden) inside the component announces a selected file, the start of the upload, a cancel and the error text. When focus is also moved to the zone after a failed submit, the error can be read twice (once as the status, once as the description); accepted, and listed for the screen reader pass in the tasks.

A file dropped beside the zone would make the browser open it and leave the app, losing the form; while a `FileDrop` is mounted `dragover` and `drop` on the window are prevented.

### 7. Validation policy

One policy for every form that uses `FormField` (spec: "Validation timing"). In short: a format error of a non-empty value shows when the field is left, then follows the value; an empty required field shows on submit; on submit nothing is sent while a field is invalid and focus goes to the first invalid control; server errors that belong to a field (`409 source_key_taken`, `400` with an issue path `/key` or `/name`) go to that field and focus it; others stay the top `Notice`. The submit button is disabled only while busy.

This drops "disabled until valid" from the Connect, Upload and Create token forms. A disabled button gives no reason and no way to find out; with it enabled, the same press gives the reasons and puts focus where the first one is. The sign-in screen is not changed (its button stays disabled while the token is empty); only its field becomes a `PasswordField`. **To confirm with the owner**: this changes behaviour that existing tests and specs state.

Messages are fixed English sentences in `messages.ts` (so no raw server text and no URL or SQL reach a screen, as today), each says what is wrong and how to fix it, and none holds a code. The ones of the forms:

| Field | Case | Message |
| --- | --- | --- |
| Key | empty (submit) | Enter a key: lowercase letters, digits and underscores, up to 32. |
| Key | pattern fails (blur, change) | Use up to 32 lowercase letters, digits or underscores, starting with a letter. |
| Key | `409 source_key_taken` | That key is already used. Choose another one. |
| Name | empty (submit) | Enter a name for this source. |
| Connection URL | empty (submit) | Enter the connection URL of the database. |
| Token name | empty (submit) | Enter a name for the token, so you can tell it apart later. |
| CSV file | none chosen (submit) | Choose a CSV file to upload. |
| (form) | `422 source_unreachable` | Could not connect with these details. Check the URL, the role and the schema. |
| (form) | `400`, no field named | Some details are not valid. Check the key and the name. |

### 8. Upload CSV: the errors, and where each comes from

What the route can return, read from `packages/backend/src/api/sources.ts` (`csvRoute`) and `packages/data/src/csv` (`analyze.ts`, `load.ts`). The route turns every `DataError` that is not `csv_too_large` or `connection_failed` into `422 csv_invalid` with the message "The file was rejected (<code>)." The frontend cannot tell the codes apart without reading that message, which is text for logs, so the backend adds `reason` (the code) and `row` (when there is one) to the body (additive; see the `sources-api` change). The limits are the loader's defaults: `maxBytes` 52428800 (50 MB shown), `maxRows` 1000000, `maxColumns` 200, `maxCellBytes` 65536 (64 KB shown). A header-only file is valid (0 rows). `row` counts records with the header as row 1.

Checks the screen makes before sending (so the person is told at once, with the same words as the server's):

| Check | Where shown | Message |
| --- | --- | --- |
| more than one file | zone | Drop one file at a time. Choose the file you want to upload. |
| not `.csv` and not `text/csv` | zone | That is not a CSV file. Choose a file that ends in .csv. In a spreadsheet, use Save as and pick CSV. |
| 0 bytes | zone | same as `csv_empty` below |
| above 52428800 bytes | zone | same as `413` below |

What the server returns:

| Status, `error` | `reason` | Caused by | Where shown | Message (what is wrong, how to fix it) |
| --- | --- | --- | --- | --- |
| 413 `payload_too_large` | (`csv_too_large`) | file above 50 MB | zone | That file is larger than 50 MB. Remove columns or rows you do not need, or split it into smaller files. |
| 415 `unsupported_media_type` | | not `text/csv` (the app always sends it; another client may not) | zone | Only CSV files can be uploaded. Choose a file that ends in .csv. |
| 422 `csv_invalid` | `csv_empty` | no bytes, or only line breaks | zone | The file is empty. Choose a file whose first line holds the column names. |
| 422 `csv_invalid` | `csv_too_many_rows` | above 1,000,000 data rows | zone | The file has more than 1,000,000 rows. Split it into smaller files, or keep only the rows you need. |
| 422 `csv_invalid` | `csv_too_many_columns` | above 200 header fields | zone | The file has more than 200 columns. Remove the columns you do not need. |
| 422 `csv_invalid` | `csv_cell_too_large` | a cell or a column name above 64 KB | zone | A cell or a column name holds more than 64 KB of text. Shorten it or remove that column. |
| 422 `csv_invalid` | `csv_malformed`, with `row` | unterminated quote, a quote in the wrong place, more values than the header | zone | Row {row} could not be read. Row 1 is the column names. Check that values are separated by commas, that a value with a comma is in quotes, and that every opening quote has a closing one. |
| 422 `csv_invalid` | `csv_malformed`, no `row` | as above | zone | The file could not be read as CSV. Open it in a spreadsheet, look for a stray quotation mark, and save it again as CSV. |
| 422 `csv_invalid` | `csv_invalid_encoding` | a NUL character (not a text file) | zone | The file has characters that cannot be read, so it may not be a text file. Open it in a spreadsheet and save it again as CSV (UTF-8). |
| 422 `csv_invalid` | `permission_denied`, `execution_failed`, `sandbox_is_internal_store`, `dataset_exists`, `dataset_not_found`, `invalid_dataset_id`, `invalid_config` | the server's sandbox, not the file | form `Notice` | The server could not store this file. The file may be fine. Try again, and if it keeps failing ask an admin to check the sandbox database. |
| 422 `csv_invalid` | missing or not known | an older server or a new code | zone | That file could not be read as CSV. Open it in a spreadsheet, check it, and save it again as CSV. |
| 503 `csv_disabled` | | no sandbox variables, or the sandbox database is not reachable (the route uses one code for both) | form `Notice` | CSV upload is not set up on this server. Ask an admin to check the sandbox database settings. |
| 409 `source_key_taken` | | the key | Key field | That key is already used. Choose another one. |
| 400 `invalid_request` | | key or name rejected; `issues[].path` `/key`, `/name` | that field; else form `Notice` | the field's message of the table above; else "Some details are not valid. Check the key and the name." |
| 403 `forbidden` | | not an admin | form `Notice` | Only an admin can add a source. |
| 429 | | rate limit | form `Notice` | Too many requests. Wait a moment and try again. (existing) |
| network (status 0) | | no answer | form `Notice` | The upload did not reach the server. Check your connection and try again. |
| any other | | | form `Notice` | Something went wrong. Try again. (existing) |

The rule behind "zone" and "form": a problem of the file is shown on the zone, where the person chooses another; a problem of the server or the request is a `Notice` and the zone keeps the file, so the person can try again. The `csv_cell_too_large` message does not say which cell (the server does not say). `permission_denied`, `execution_failed` and `connection_failed` are operator problems and are logged by the server today; nothing about them changes. A test iterates `dataErrorCodes` of `@paneloom/data` and fails for a CSV code with no message, so a new code cannot ship unmapped.

### 9. Settings: switch or checkbox, setting by setting

A switch is for a setting that takes effect when toggled; a checkbox for a value saved with a form's button. The API settles which can apply at once: `PUT /api/v1/settings` needs `includeSamples` and `redactColumns` and takes an optional `categoryValues`, so a single toggle sends the saved values of the other two and is a complete, valid request.

| Setting | Today | Decision | Why |
| --- | --- | --- | --- |
| Send sample values to the model | checkbox in a form, saved with "Save settings" | Switch, applies at once | A boolean that stands alone and has nothing to validate; the `PUT` is complete with the saved other values. Turning ON with a remote model asks first (owner's decision of 2026-11-16): the data leaves the machine, so the person confirms "<what> will be sent to <target>"; off and local-on apply at once. |
| Send category values | checkbox in the same form | Switch, applies at once | Same. |
| Columns to hide | textarea in that form | Stays a textarea in its own form, button "Save hidden columns" | Multi-line text with a validation rule; sending it while the person types a half-finished list would hide the wrong columns or fail. |
| Theme (General) | radios, applies at once, kept in the browser | Stays radios | Three choices, not on and off. |
| Currency of a source | select, applies at once | Stays a select | Not a boolean. |

Consequences, so they are decided and not found out later: (a) the two switches take effect without a Save step, on a setting that changes what leaves the machine. The "Where your data goes" lines update from the answer, "Settings saved." is announced, the help text stays visible under the label, and a failure puts the switch back. Turning a switch ON with a remote model asks for confirmation first and everything else applies at once (the owner's decision of 2026-11-16, see the `settings-screen` delta). **Decided by the owner.** (b) The switch shows the new state at once and goes back on failure; toggles during a save are ignored (no queue, no disabled control, so focus is not lost). (c) After this change no screen uses `Checkbox`. It stays exported, as she says "Checkbox stays for forms"; the owner may remove it later, and it keeps its tests.

### 10. Contrast, measured from the token files

Computed from `packages/catalog/tokens/export/color.light.json` and `color.dark.json` (the `accent-wash` over `surface-default`):

| Pair | Use | Light | Dark | Limit |
| --- | --- | --- | --- | --- |
| `status-error` on `surface-default` | error text, icon, border | 5.79 | 5.82 | 4.5 (text), 3 |
| `text-subtle` on `surface-default` | hint, placeholder | 5.47 | 5.24 | 4.5 |
| `text-muted` on `surface-default` | label | 8.36 | 8.13 | 4.5 |
| `border-control` on `surface-default` | field border, drop outline, switch track against the page | 3.44 | 3.39 | 3 |
| `border-control` on `surface-sunken` | the off thumb on the off track | 3.04 | 3.62 | 3 |
| `accent-fill` on `surface-default` | on track | 4.28 | 5.79 | 3 |
| `text-on-accent` on `accent-fill` | on thumb | 4.62 | 6.24 | 3 |
| `icon-default` on `accent-wash` over `surface-default` | dragover border | 14.3 | 11.2 | 3 |

The thinnest margin is the off thumb on the off track in the light theme (3.04:1). That is why the position of the thumb also carries the state, and why the test names the pair. `border-control` on `accent-wash` is below 3:1 (2.98 light), which is why her dragover border is `icon-default`, not `border-control`.

### 11. Frontend wiring

`ui/index.tsx` exports `TextInput` (`FormField` + `TextField`), `PasswordInput` (`FormField` + `PasswordField`), `TextArea` and `SelectInput` (`FormField` + the native element with `pl-field-native`, which gives it the same border, radius, ring and error state; the shapes of the three controls in one form must match), `FileInput` (`FormField` + `FileDrop`) and `Switch`. The old `.field`, `.help` and `.field-error` rules of `ui.css` are removed with the old markup (the `.help` class is still used outside forms and stays). A native `select` and `textarea` are kept because point 11 has no Select or TextArea; they come with her later components.

### 12. Backend

One additive change: the `422 csv_invalid` body gets `reason` (the `DataError` code) and `row`. `ApiError` already carries extra body fields for `dashboards_changed`; `docs/api.md` and the OpenAPI document are updated; a test uploads three bad files and checks the reasons and that no cell is in the body. Nothing else of the route changes.

## Risks

- The error-field focus (2) and the Switch thumb colours (5) are decisions on a design she has not drawn; a change after review is small (one rule each).
- An inset shadow for the 2 px error border and the thumb drawn with `::before` on an input with `appearance: none` work in every supported browser; the story is checked in Chromium by the a11y job only, so a manual check in Safari and Firefox is in the tasks.
- Enabling the submit buttons changes behaviour that tests and specs assert; the modified requirements and the tests move together in the implementation.
- The `reason` field is needed for a good message; without it the frontend would have to read `message`, which is for logs.

## To confirm with her

1. **Focus of an error field.** You say "no ring". Without any change in focus an error field fails WCAG 2.4.7, so the proposal is a 2 px `status-error` border while it is focused (1 px otherwise), nothing outside. Fallback: the usual accent ring also in error.
2. **Switch thumb:** `border-control` when off, `text-on-accent` when on, 10 px, 2 px inside the 28 x 16 track; hover on an off track `icon-muted` border. The off thumb on the off track is 3.04:1 in the light theme.
3. **Hover and disabled of TextField and the Switch** were not drawn: hover border `icon-muted`, disabled like the secondary Button.
4. **FileDrop `selected` state** (file chosen, not yet uploaded) is not in your list; it is needed because Key and Name are filled before Upload. Shown as the file icon, the name, the size and "Choose another file", in the default dashed frame.
5. **FileDrop progress** is indeterminate (the browser gives no upload progress and the server's work follows the last byte). Is that acceptable, or does a percentage matter more?
6. **Error in FileDrop:** the message is the line under the zone, with `circle-alert`, and the zone's dashed border is `status-error`.
7. **Optional marker:** "(optional)" in the label text instead of an asterisk on required fields. The label stays `text-muted`.
8. **Switch label** in the `label` style and `text-muted`, on the right of the track, hint under it in `text-subtle`.
9. **Eye names for a token and a URL:** "Show password" for the connection URL, "Show token" for the sign-in token. Or always "Show password"?
10. **Hint and error text style:** the `caption` style for both lines.
11. **Select and textarea** keep the native element, styled like TextField (same border, radius and ring). Will they get components of their own?

## To confirm with the owner

- Decided on 2026-11-16: the two data-privacy switches apply at once, without a Save step; turning one ON with a remote model opens a confirmation first, off and local-on need none (9).
- The submit buttons of the Connect, Upload and Create token forms are no longer disabled by empty or invalid input (7).
- The backend adds `reason` and `row` to `csv_invalid` (8, 12).
