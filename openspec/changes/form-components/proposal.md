## Why

Designer round 7, point 11 ("Нові компоненти у Figma") adds the form components of the design system: a text field with an error state, a password field, a field wrapper with a hint or an error line, a switch and a file drop zone for Upload CSV, with five new icons. The design system has no form controls today. The frontend draws its own `TextInput`, `TextArea`, `SelectInput` and `Checkbox` in `packages/frontend/src/ui/index.tsx` and `ui.css` (3 px outline for focus, `radius-widget`, an error paragraph under the field), the Upload CSV dialog uses a bare `<input type="file">`, the connection URL and the sign-in token are `type="password"` inputs with no way to check what was typed, and the two data-privacy settings are checkboxes behind a Save button. The owner decided to build them now. The Button `danger` variant, `MenuItem` `tone="danger"`, `MenuDivider` and the icons `trash-2`, `sun` and `moon` are already built (change `source-delete-cascade`, app navigation) and are not part of this change. This change is spec only: it fixes what the components are and where they replace what exists, so the implementation can be checked.

### Her words (the source, verbatim)

The lines of point 11 this change implements, each with an English rendering. Everything under "What Changes" follows from them; what she did not say is listed as a decision in `design.md` and, where it needs her, under "To confirm with her".

> **TextField `state=error`**: межа `status-error`, без кільця.

English: TextField `state=error`: the border is `status-error`, no ring.

> **PasswordField**: як TextField, значення замасковане, IconButton `eye` / `eye-off` («Show password» / «Hide password»).

English: PasswordField: like TextField, the value is masked, an IconButton `eye` / `eye-off` ("Show password" / "Hide password").

> **FormField**: підпис (`label` / `text-muted`), поле, один рядок підказки (`text-subtle`) або помилки (`circle-alert` + `status-error`), gap `space-2`.

English: FormField: the label (`label` / `text-muted`), the field, one line of hint (`text-subtle`) or of error (`circle-alert` + `status-error`), gap `space-2`.

> **Switch** 28 × 16: off — `surface-sunken` з межею `border-control`, on — `accent-fill`. Для налаштувань, що застосовуються одразу; Checkbox лишається для форм.

English: Switch 28 × 16: off is `surface-sunken` with a `border-control` border, on is `accent-fill`. For settings that apply at once; Checkbox stays for forms.

> **FileDrop** для Upload CSV: пунктир `border-control`, стани default, dragover (межа `icon-default`, фон `accent-wash`), uploading (файл, прогрес, Cancel), error (що не так і як виправити, без кодів на кшталт `csv_malformed`).

English: FileDrop for Upload CSV: a dashed `border-control` outline, states default, dragover (border `icon-default`, background `accent-wash`), uploading (the file, progress, Cancel), error (what is wrong and how to fix it, no codes such as `csv_malformed`).

> Іконки: `trash-2`, `eye`, `eye-off`, `upload`, `file-text`, `sun`, `moon`.

English: Icons: `trash-2`, `eye`, `eye-off`, `upload`, `file-text`, `sun`, `moon`.

> Toast у MVP не робимо.

English: No toast in the MVP.

## What Changes

- **Design system** (`packages/design-system`), each with states, tokens only, a11y and a reduced-motion rule, a story in both themes and tests:
  - `TextField`: a 32 px text input (`size-control-m`, `radius-control`, `border-control`) with `state` `default` or `error`. In `error` the border is `status-error` and there is no outer ring; the focus indication of an error field is a 2 px `status-error` border (decision, see design).
  - `PasswordField`: a `TextField` that masks its value (`type="password"`) with an `IconButton` `eye` / `eye-off` named "Show password" / "Hide password" (the name swaps, no `aria-pressed`). The reveal is never kept: it ends when focus leaves the field, on submit and on unmount. `autoComplete` is a required prop.
  - `FormField`: the label, one control and exactly one line under it: the hint (`text-subtle`) or the error (`circle-alert` icon + `status-error` text), never both; `space-2` between them. It wires `id`, `htmlFor`, `aria-describedby` and `aria-invalid`.
  - `Switch`: 28 x 16, off `surface-sunken` with a `border-control` border, on `accent-fill`; a native checkbox with `role="switch"`, so Space, the label and `disabled` are the browser's. The thumb moves over `--motion-duration-fast` with `--motion-ease-standard`; with reduced motion it jumps.
  - `FileDrop`: a dashed `border-control` drop zone for one file with a real "Choose file" button inside (a visually hidden native file input behind a label), states `default`, `dragover`, `selected`, `uploading` (file name, indeterminate progress, Cancel) and `error`; a polite live region announces every state change.
  - Icons `eye`, `eye-off`, `upload`, `file-text`, `circle-alert` (Lucide), as named components like the existing ones. `trash-2` already is (`TrashIcon` renders Lucide `Trash2`), and `sun` and `moon` exist, so nothing to add for them.
- **Frontend** (`packages/frontend`): the screens import the new components through `src/ui`. The source connection form, the Upload CSV form and the token form use `FormField` with `TextField` and, for the connection URL, `PasswordField`; the sign-in token field becomes a `PasswordField`. `SelectInput` and `TextArea` keep their native element inside `FormField` with the shared field style. A validation policy applies to every form: errors appear on blur (format) or on submit (empty), say what is wrong and how to fix it, never show a code, and on submit focus goes to the first invalid field. The submit button of these forms is no longer disabled by invalid or empty input, only while busy.
- **Settings, Data & privacy**: "Send sample values to the model" and "Send category values" become Switches that apply at once (`PUT /api/v1/settings` with the saved other values); "Columns to hide" stays a textarea with its own button. No screen uses `Checkbox` afterwards; it stays exported for forms.
- **Upload CSV**: `FileDrop` replaces the bare file input. Errors are plain language, chosen from the table in `design.md` by the failure and its reason; the table lists every error the upload can return.
- **Backend** (additive): the `422 csv_invalid` answer carries `reason` (the loader's error code) and, for malformed rows, `row`, so the frontend can tell the failures apart without reading the message. Status codes, other fields and limits do not change.
- **Path fixes** (this pull request only, not part of the capability): `openspec/specs/conformance/spec.md` points at `openspec/specs/` instead of the archived `add-skeleton-and-container` folder, and `packages/evals/test/cases.test.ts` reads the living `openspec/specs/eval-harness/spec.md` instead of the archived `add-model-layer` one.

## Capabilities

### New Capabilities

- `form-components`: the five components and the icons, and where the frontend uses them (validation policy, the connection and token forms, the switches, the upload zone and its error table).

### Modified Capabilities

- `source-screens`: "Connect PostgreSQL" and "Upload a CSV" (field errors instead of a disabled button, the file drop zone, the messages).
- `settings-screen`: "Sample values and hidden columns" (two switches that apply at once, the textarea keeps a button).
- `sources-api`: "Upload a CSV" (the `reason` and `row` fields of `csv_invalid`).

## Impact

- `packages/design-system` (`src`: five components, five icons, `styles/form.css`; `index.ts`; tests; `docs/design-system.md`), `packages/storybook` (stories `TextField`, `PasswordField`, `FormField`, `Switch`, `FileDrop`), `packages/frontend` (`ui/index.tsx`, `ui/ui.css`, `Sources.tsx`, `Access.tsx`, `Settings.tsx`, `SignIn.tsx`, `messages.ts`, tests), `packages/backend` (`api/sources.ts`, OpenAPI, test), `docs/ui.md`, `docs/api.md`, `CHANGELOG.md`.
- No dependency is added: the icons are in `lucide-react`, which the design system already uses.
- No token is added or changed. The only literals are the Switch's geometry (28 x 16 and its thumb), which the designer gave in pixels and which have no size token.

## Out of scope

- `Dialog`, `Notice`, navigation, the dashboard card and the chat panel (she sends them later); `Toast` (none in the MVP).
- A design-system `Select`, `TextArea` or `Checkbox` (not in point 11): they keep their native element, styled like a `TextField` by CSS only.
- Real upload progress in bytes (see design), drag and drop of more than one file, previews of the file's rows, and any change to what the loader accepts.
- Dirty data (point 10) and the Figma file itself.
