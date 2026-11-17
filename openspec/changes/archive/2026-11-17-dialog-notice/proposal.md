## Why

The designer drew `Dialog` (five types) and `Notice` (four tones) in Figma on 2026-11-17 (file `W4Mo7g2KGL29K7iuzp0V5u`, page "Components": Dialog frame `383:4235`, Notice frame `384:4179`, with examples over the scrim in both themes). The app draws both itself in `packages/frontend/src/ui/index.tsx` and `ui/ui.css` (`Dialog`, `ConfirmDelete`, `Notice`), and the two differ from her design in ways she named. The design system has neither component, so Storybook, the a11y job and the contrast tests do not cover them. The owner asked to build them now. This change is spec only: it fixes what the two components are, what the five dialog types share and where they differ, and which dialog and notice of the app moves onto them, so the implementation can be checked.

### Her words (the source, verbatim)

From her message of 2026-11-17 (the lines about the animated logo in the same message are not part of this change):

> Dialog і Notice вже у Figma. Dialog має п'ять типів: confirm, danger, connect, upload, token. Notice має чотири тони: info, success, warning, error. Є приклади поверх scrim у світлій і темній темах.
>
> Коли переробиш діалог видалення на цей компонент, мають зникнути ці розходження: кнопки праворуч, Cancel перший, головна дія остання; × у шапці; назва в тексті жирна. У MenuItem danger іконка кошика має бути праворуч.

English: Dialog and Notice are already in Figma. Dialog has five types: confirm, danger, connect, upload, token. Notice has four tones: info, success, warning, error. There are examples over the scrim in the light and dark themes. When you rebuild the delete dialog on this component, these differences must disappear: buttons on the right, Cancel first, the main action last; an × in the header; the name in the text is bold. In a danger MenuItem the trash icon must be on the right.

The component descriptions in Figma (read from the file, not from a picture; the values are in `design.md`) that this change follows:

> Dialog: a modal over surface-scrim for a decision or a short form. surface-popover, 1 px border-strong, radius-widget, shadow-popover, padding space-5, gap space-4. Header: title (title / text-default) + Close (IconButton x); Esc and the scrim close it too, except type=token. Footer: actions on the right, space-2; Cancel (secondary) first, the main action last; focus goes to Cancel on open for destructive dialogs, to the first field for forms. ... Width 440, forms 480; on phones full width with 16 px margins. Motion: scrim fades in (slow), dialog fades + scales 0.98 to 1 (slow, enter); closing fast, exit; reduced motion: fade only. In code: shadcn Dialog / AlertDialog (danger).

The two descriptions are verbatim, in the language they are written in the Figma file.

> Notice: an inline message inside a page, dialog or panel: a test result, a partial build, a setting that limits AI. Not a toast, not a widget state (widgets use StateMessage). surface-sunken, radius-control, padding space-2 / space-3, 2 px left edge in the tone colour; icon 16 in the tone colour, title body-strong / text-default (optional), message body / text-muted. Colour is never the only signal: each tone has its own icon. ... In code: role=status (info, success) or role=alert (warning, error).

## What Changes

- **Design system**: a new `Dialog` with the five types `confirm`, `danger`, `connect`, `upload` and `token` (one shell, a header with the title and an `x` `IconButton` named "Close", a column of content, a right-aligned footer with Cancel first and the main action last; per-type width, role, close rules, initial focus and footer), `DialogFooter` (with a left slot for a ghost action) and `TokenValue` (the read-only mono value on `surface-sunken`); a new `Notice` with the four tones `info`, `success`, `warning`, `error` (`surface-sunken`, `radius-control`, a 2 px left edge and a 16 px icon in the tone colour, an optional title, no close button, no actions, `role` `status` or `alert` by tone). `MenuItem` with `tone="danger"` puts its icon on the right. The behaviour that exists in the frontend today (focus trap, Escape from anywhere for the topmost dialog, focus back to the opener, the exit fade by a clone) moves into the design system unchanged, so Storybook shows the real thing.
- **Frontend**: every dialog and every notice of the app moves onto them: nine dialogs (Connect PostgreSQL, Upload CSV, delete source, delete dashboard on the list and on the dashboard page, Version history, token created, revoke token, the privacy question in Settings) and the 30 `Notice` uses on screens and in the chat and canvas, plus the one inside `ConfirmDelete`. The delete dialogs get her fixes (Cancel first, the danger button last and on the right, an `x` in the header, the name in bold in the text, curly quotes in the title, "This can't be undone."). The Notice tones are renamed (`danger` to `error`, `warn` to `warning`) and `warning` becomes `role="alert"`.
- **Rules she did not draw or that conflict with a decision already taken** are decided in `design.md` and listed under "To confirm": a click on the scrim of a form dialog with typed values; the two missing tokens `status-success` and `status-warning`; the list of dashboards in the source deletion dialog; the token dialog's phasing; the Version history dialog, which is none of her five types.
- **Not here**: the fields, buttons and flows she drew into `connect`, `upload`, `token` and `confirm` that the app does not have today (no Key, Host + Port, Test connection, a replace-file flow, role and expiry in the token dialog). They are decided in `connect-postgres-structured`, `replace-csv-source`, `token-expiry-default` and `form-components`; this change gives those dialogs her shell and footer with the **current** fields.

## Capabilities

### New Capabilities

- `dialog-notice`: the `Dialog` and `Notice` components and `MenuItem`'s trailing danger icon in the design system, and where the frontend uses them.

### Modified Capabilities

- `source-delete-cascade`: "Deletion dialog" (title, text, footer, close rules) and "Danger styles" (the icon of a danger menu item is on the right).
- `frontend-components`: "Frontend uses the design-system components" (dialogs and notices are no longer the frontend's own).

## Impact

- `packages/design-system` (`src/Dialog.tsx`, `src/Notice.tsx`, `src/Menu.tsx`, `src/icons.tsx` if an icon is missing, `src/styles/dialog.css`, `src/styles/notice.css`, `src/styles/menu.css`, `src/styles.css`, `src/index.ts`, tests), `packages/storybook` (stories `Dialog`, `Notice`, a `Menu` story), `packages/frontend` (`ui/index.tsx`, `ui/ui.css`, `screens/Sources.tsx`, `Access.tsx`, `Dashboards.tsx`, `dashboard-header.tsx`, `Settings.tsx`, `SignIn.tsx`, `SourceOverview.tsx`, `Dashboard.tsx`, `chat/panel.tsx`, `canvas/settings.tsx`, `canvas/history.tsx`, tests), `docs/design-system.md`, `docs/ui.md`, `CHANGELOG.md`.
- No dependency is added (Lucide icons are already used). No token is added or edited: the token export is the designer's. Two colours the Notice needs are not in it yet (see `design.md`).
- No API, no data and no model call changes.

## Out of scope

- The fields and flows of `connect-postgres-structured`, `replace-csv-source`, `token-expiry-default` (see above); the FileDrop `error` variant drawn inside the zone (decided in `form-components`/`replace-csv-source`).
- A toast, a snackbar, a `Notice` with a close button or an action (she drew none).
- The "Dashboard built." box (build progress already lives in the chat).
- Editing the token export or the Figma file.
