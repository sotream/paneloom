## Context

The design system (`packages/design-system`) has `Button`, `IconButton`, `Menu`, `CopyButton` and the form components; every colour, size, radius, space, text style, duration and curve is a token variable and a test fails on a colour or a motion literal. The frontend draws `Dialog`, `ConfirmDelete` and `Notice` itself (`packages/frontend/src/ui/index.tsx`, `ui/ui.css`):

- `Dialog` is a `div.backdrop` over a `div.dialog` with an `h2`, a `role` of `dialog` or `alertdialog`, `aria-modal`, `aria-labelledby`, a focus trap, one Escape listener on the document for the topmost dialog (merged in #211), focus back to the opener, and an exit fade made by cloning the unmounted element (`leave`; the callers unmount `Dialog` themselves). It closes on a scrim click only when it is an `alertdialog` (press and release both on the scrim), so a stray click does not lose typed form values. Width `min(36rem, 100%)`, padding `space-6`, no shadow, no close button, buttons in a `div.actions` with the main action first.
- `ConfirmDelete` is an alert dialog with the danger button first and Cancel last (`data-autofocus`), an optional text, children (a list), and an error `Notice`.
- `Notice` is a 1 px bordered box in `surface-default` with the whole text in the tone colour (`info | warn | danger | success`), `alert` for `danger` and `status` for the rest, no icon.

Figma (extraction of 2026-11-17, read from the file) draws the five dialog types and four notice tones. The values this change uses, from the extraction:

| Thing | Value |
| --- | --- |
| Box | `surface-popover`, 1 px `border-strong`, `radius-widget` (6), `shadow-popover` (0 8 24, `#0000000F`), padding `space-5` (20), gap `space-4` (16) |
| Widths | confirm, danger, token 440; connect, upload 480; phones full width with 16 px margins; no max-height drawn |
| Header | row, gap `space-2`, title `title` (Geist Medium 14/20, `text-default`) and the "Close" `IconButton` x 28 x 28 (`size-control-s`, 16 px icon), none on `token` |
| Body | `body` 13/20 `text-muted`; a bold name is `body-strong` (Medium 13/20) `text-default` |
| Footer | row, gap `space-2`, `padding-top: 4` on top of the 16 gap, right-aligned; Cancel (secondary) first, main last; `connect` has ghost "Test connection" at the left; buttons 32 high, `control` text |
| Scrim | `surface-scrim`: light `#17181A66`, dark `#00000099` (both in the export, `--color-surface-scrim`) |
| Notice | row, top-aligned, gap `space-2`, padding 8 / 12, `surface-sunken`, `radius-control` (4), `border-left: 2px solid <tone>`, no other border, icon 16 first, title `body-strong` + message `body` `text-muted` stacked |
| Notice tones | info `circle-alert` `icon-muted`; success `check` `status-success`; warning `triangle-alert` `status-warning`; error `circle-alert` `status-error`; roles status, status, alert, alert |
| Token dialog | "Access token created", no Close, row on `surface-sunken` with `code` text and a `Copy` button, meta line "Role: editor · expires in 90 days", only "Done" |
| MenuItem danger | label and `trash-2` in `status-error`, icon on the right |

## Decisions

### 1. Where the components live and their shape

`Dialog`, `DialogFooter`, `TokenValue` and `Notice` are in `packages/design-system` (`src/Dialog.tsx`, `src/Notice.tsx`, `styles/dialog.css`, `styles/notice.css`, both imported in `styles.css`), so Storybook, the a11y job and the contrast tests cover the real thing. The frontend's focus trap, Escape listener, opener focus and clone-based exit move there **unchanged** (they are decided and tested; the tests move with them). `src/ui` re-exports the four and keeps `ConfirmDelete` as a thin wrapper that composes a `danger` dialog (title, paragraph, error `Notice`, Cancel first and the danger button last), because four screens build the same dialog.

```ts
type DialogType = "confirm" | "danger" | "connect" | "upload" | "token";
Dialog({ type, title, onClose /* not for token */, dirty?, describedBy?, role?: "dialog" /* confirm only */, children })
DialogFooter({ start?: ReactNode, children })   // children: Cancel, then the main action
TokenValue({ value, copyable?, meta? })
Notice({ tone?: "info" | "success" | "warning" | "error", title?, role?: "alert" | "status" | "none", children })
```

Class names are `pl-dialog`, `pl-dialog__scrim`, `pl-notice`; the frontend's `.backdrop`, `.dialog` and `.notice*` and their tests go. `--z-modal` stays the app's one list of layers (`ui.css`); `dialog.css` reads `z-index: var(--z-modal, 40)` so Storybook has a value, and a test checks that the fallback equals the frontend's `--z-modal`.

One shell and a `type` that only decides role, close rules, initial focus and the width, because her description says exactly that and the footers differ only in their buttons, which the caller passes. The alternatives (five components, or a `variant` plus `footer` props the shell renders) either repeat the shell or hide the button order she wants checked; here `DialogFooter` owns order and alignment and the type owns the rest.

A `form` that is a direct child of the box is a column with the same gap (`.pl-dialog > form`), so the form (needed for `Enter` to submit and for `type="submit"`) does not break the box's rhythm. A `display: contents` form was rejected: it drops the form's semantics in some browsers.

### 2. Which of her five types each dialog is

Her types are by purpose. The nine dialogs of the app:

| Dialog | Type | Notes |
| --- | --- | --- |
| Connect PostgreSQL | `connect` | present fields until `connect-postgres-structured` |
| Upload CSV | `upload` | present fields until `replace-csv-source` |
| Delete source | `danger` | `source-delete-cascade` text |
| Delete dashboard (list, and dashboard page) | `danger` | two places, one wrapper |
| Revoke token | `danger` | has its own `Dialog` today; moves to `ConfirmDelete` |
| "Send sample values to <target>?" (Settings) | `confirm` | "Turn on" is `primary` |
| Version history | `confirm`, `role="dialog"`, no footer | not drawn (see 7) |
| Token created | `token` | see 6 |

`confirm` in Figma is "Replace the file of ...?", a flow the app does not have (`replace-csv-source`); the Settings question is a non-destructive decision with a primary action, which is what she describes.

### 3. A click on the scrim: her rule against a decision already taken (To confirm)

**Conflict.** Her description: Esc and the scrim close every type except `token`. The app decided the opposite for forms in #211: only an alert dialog closes on a scrim click, so a click that misses the box does not lose what was typed in Connect or Upload (a typed connection URL is kept nowhere by design: it is even cleared after a failure). She may not have thought about the typed values; the owner decided the app rule.

**Decision (safe default).** `confirm` and `danger` close on the scrim (as today; nothing is typed in them). `connect` and `upload` close on the scrim **only while the form is pristine** (no typed value, no chosen file: the caller passes `dirty`); once there is input, a scrim click does nothing. Escape, the "Close" button and Cancel still close at any time: they are explicit, the person meant to close. `token` never closes except by "Done". This gives her rule wherever it costs nothing and keeps the owner's rule where it does. "Pristine" is exact: every field equals its initial value and no file is chosen (for Upload: after a name is filled in from the file name, the file is chosen, so it is dirty).

Not chosen: asking "Discard what you typed?" on a scrim click. A confirmation of a stray click is a dialog on a dialog and a second Escape question; the silent ignore is the smaller surprise (the dialog does not move, the person sees they missed). Also not chosen: closing on the scrim and keeping the typed values for a second opening: the values would sit in memory with a URL in them after a close, against the app's rule that the secret is cleared.

Escape with typed values stays "closes" (today's behaviour, and hers). **To confirm with her and the owner.**

### 4. Danger dialog text

Her fixes: Cancel first, the main action last and both at the right; an x in the header; "the name in the text is bold". The Figma example adds curly quotes in the title and "This can’t be undone." at the end.

- The name is a `strong` (semantics: it is the important thing) with the `body-strong` style. Tests that query `{ selector: "strong" }` for a row name are scoped in Part 2.
- Title `Delete “<name>”?` with U+201C and U+201D; the name is not escaped or trimmed (a name with a straight quote is shown as typed).
- Dashboard: "This removes **<title>** and its history. This can’t be undone." (the app's sentence, the name in bold, her closing sentence). Token: "Anything using **<name>** stops working at once. This can’t be undone." These are two sentences she did not draw; they keep the app's meaning.
- The danger button keeps its current labels, which already name the consequence the way she wants ("Delete dashboard", "Delete source and 2 dashboards", "Revoke").
- Spacing: one paragraph, so the description for assistive technology is one text.

### 5. The dashboards in the source deletion dialog (To confirm)

Figma draws the titles inline in one bold run ("Shop sales, Delivery time by city"). The app lists up to 100 titles in a list that scrolls after six rows, then "and M more". Her drawing does not say what happens with 30 titles; a bold run of 30 titles in a paragraph is unreadable, and a title may itself hold a comma ("Sales, Q3"), which a comma-separated run cannot tell from two titles.

**Decision.** The inline bold run is used for **up to 5 titles, none containing a comma**; otherwise the existing list (bold rows, six visible then scroll, keyboard reachable, 100 and "and M more"), with "This can’t be undone." after it. Five is the number of titles that fit a 440 px dialog in about three lines at 13 px; it is a constant in the screen code (`INLINE_MAX`). The sentence is the same in both cases. Her drawing is matched exactly for the case she drew (two titles); the app's list is kept for the rest. **To confirm with her**: that she accepts the list beyond 5, and whether 5 is the number she would pick. The previous requirement's scenario "lists 100 titles, then and 30 more" is kept.

The existing sentences "This removes the connection." and "The uploaded data is removed too." are kept (Figma omits them; they say what else goes), placed before "This can’t be undone."

### 6. The token dialog and its phasing

Her title "Access token created" replaces the app's "Token created" (hers, and the same words in `token-expiry-default`: a test and the docs change). Her body "Copy it now and keep it somewhere safe. ..." replaces "Copy the token for <name> now. It is shown only once."; the token's **name** is no longer in the dialog (it is not in hers), which the person set a moment before and sees again in the list behind. Not closable by Escape or the scrim (a behaviour change: today Escape closes it), because the value is shown once and a stray key must not lose it; "Done" is the only way.

The row (`TokenValue`): the value in the `code` style on `surface-sunken`, one line with an ellipsis. A token of 36 characters fits at 12 px mono in 440 px with room for `Copy`; a longer value is cut visually and the whole value is only on the clipboard (never in an attribute; the `roles` rule is that the plaintext is in the DOM only while the dialog is open, and this change adds that it is there once).

**Phasing.** The content of the token dialog (her title and body, the `Copy` button, the line "Role: <role> · expires in <N> days", the wording for a token that never expires) is owned by `token-expiry-default` (spec merged in #217), which says it works on today's `Dialog` until this change lands and uses the `token` type if it lands first. This change owns the shell, the close rules, the layout and the slots, so the two can land in either order:

- **Part 1 (design system)** builds the whole component: `TokenValue` with `copyable` and `meta`, stories with both, tests for both.
- **Part 2 (frontend)** moves the token dialog onto `type="token"` with the content that is on `main` then. If `token-expiry-default` is implemented first, its `Copy` and meta line are carried over as they are and `Copy` takes the initial focus. If not, the dialog has her title and body (the same words in both changes), the value in `TokenValue` without `Copy` and without the meta line, and "Done" with focus; `token-expiry-default` then turns on `copyable` and `meta` and moves the focus to `Copy`.
- The "no Close, Esc and scrim do not close it" rule, which `token-expiry-default` lists as its open question 4 for this change, is decided here.

The design system's existing `CopyButton` is reused for `Copy` (secondary, size `s`, `copy` icon; it turns to `check` and says "Copied"); its status text must not break the 28 px row, which Part 1 checks in a story.

### 7. Version history is none of her five

It is a read-only list with one button. Options: a sixth type (not hers, no drawing); the `confirm` shell with a "Close" footer (two buttons named "Close", the existing test `getByRole("button", { name: "Close" })` would be ambiguous, and the footer button repeats the header's); the `confirm` shell without a footer. **Decision**: `type="confirm"` with `role="dialog"` (it asks nothing, so it is not an alert dialog) and no footer; the "Close" button in the header, Escape and the scrim close it; focus starts on "Close". **To confirm with her**: that a footer-less dialog is acceptable. The alternative (a footer with a lone secondary "Close") is a two-line change.

### 8. Notice

- **Tones and roles** are hers. `warning` becomes `role="alert"` (it was `status` as `warn`). A page-load notice that is static text (`role="none"` exists today for this) must not be an alert: the Settings line "Your request and schema are sent to <target>." (was `warn`, `status`) gets `role="none"`, which keeps the test that the screen has no `alert`.
- **The text content is exactly the message** (the icon is `aria-hidden` with no text), because many tests read `alert.textContent` and compare it with a sentence.
- **No margin.** The old `.notice` had `margin: space-3 0`. The component has none; the container spaces it (a dialog's `space-4`; a screen's own gap). Part 2 checks each of the 30 uses for spacing in the layout check rather than keeping a hidden margin.
- **`title`** is optional and no use in the app passes one today (`heading` was never used). Her examples have titles ("Couldn’t connect") and sentences that say what to do; adding titles to the app's error texts is content work for `connect-postgres-structured` (the test-connection result) and is not done here.
- **"Loading sources..."** is `info` today. A loading state is not "a message"; the Notice description says it is not a widget state, and an `info` icon (`circle-alert`) on "Loading" misleads. It becomes `<p role="status">Loading sources...</p>` (test unchanged: `getByRole("status")`). Not `Skeleton`, which has no live text.
- **"The dashboards changed. Check the list and confirm again."** is `info` today; it appears after the person pressed Delete and the list differs, which is "partly worked, needs a look": `warning` (an alert, so it is announced).

### 9. The two missing tokens (To confirm)

`status-success` (`#1C7347` / `#4CB883`) and `status-warning` (`#A55700` / `#F0A040`) are used by her Notice and are not in `packages/catalog/tokens/export` (the designer owns it; no hand edit). Their values equal `data-semantic-favourable` and `data-semantic-threshold` in both themes (checked). The export's own description of `status-error` says "data colours never enter UI chrome", which this interim breaks for two properties.

**Decision (interim).** `notice.css` defines two named custom properties, `--pl-notice-success: var(--color-status-success, var(--data-semantic-favourable))` and `--pl-notice-warning: var(--color-status-warning, var(--data-semantic-threshold))`, each with a `TODO(token-export)` comment. The CSS fallback means no code change when her next export adds the tokens: the real token wins at once. A test fails if the export has either token while the fallback is still in `notice.css`, so the TODO cannot be forgotten. Considered and rejected: an alias in a design-system stylesheet that *defines* `--color-status-success` (it would shadow the export's variable when it arrives, depending on load order); using the data variables directly with no marker (loses the reason); not shipping the tones until the export (blocks the migration, and the migration of `Notice`'s existing `success` and `warn` uses already uses `data-semantic-*` today). **To confirm with her**: add `status-success` and `status-warning` to the export (aliases of the two data colours or new tokens). Her Figma already references them.

### 10. Sizes with no token

The widths 440 and 480 and the Notice's 2 px edge have no token (the layout row unit is 72 px; `radius-*`, `size-control-*` and `size-icon` cover the rest). They are named custom properties in one rule per stylesheet (`--pl-dialog-width`, `--pl-dialog-width-form`, `--pl-notice-edge`), as the Switch's geometry is, and the "no literal" scan allows a size literal only there. **To confirm with her**: dialog width tokens and a notice edge token in the next export, if she wants them in the system.

### 11. The title is an `h2` in her 14/20 Medium style

She names the style `title` (Geist Medium 14/20), not a heading size. The semantics stay: an `h2` that names the dialog (`aria-labelledby`) so assistive technology still reaches it by heading; the look is `pl-t-title` with no margin. The browser's `h2` size, weight and margin are not used. No confirmation needed; stated so the 14 px is not read as a downgrade of the structure.

### 12. Contrast, measured from the token files

Text pairs at 4.5:1 and non-text at 3:1 (WCAG 1.4.3 and 1.4.11), both themes, in `contrast.test.ts`:

| Pair | Light | Dark |
| --- | --- | --- |
| `text-default` on `surface-sunken` (notice title) | 14.5 | 14.6 |
| `text-muted` on `surface-sunken` (notice message) | 7.4 | 8.7 |
| info: `icon-muted` on `surface-sunken` | 7.4 | 8.7 |
| success: `status-success` on `surface-sunken` | 4.8 | 7.1 |
| warning: `status-warning` on `surface-sunken` | 4.3 | 8.2 |
| error: `status-error` on `surface-sunken` | 5.1 | 6.2 |
| `icon-muted` on `surface-popover` (the "Close" icon) | 9.0 | 7.4 |
| `text-on-accent` on `status-error` (danger button; it and its hover are already tested) | 6.3 | 6.3 |

Every tone passes 3:1 (the lowest, the light `warning`, is 4.3:1). The text of a Notice is never in the tone colour, so no text pair depends on `status-warning`. The success and warning values come from the data tokens until the export has the new ones (decision 9); the test reads whichever exists. `surface-sunken` on `surface-popover` is 1.2:1 in both themes; the box edge of a Notice in a dialog is the 2 px tone colour and the fill, as in her example, so no 3:1 is claimed for the fill itself.

### 13. MenuItem danger: the icon on the right

`MenuItem` renders `icon` after the label when `tone="danger"` and before it otherwise; no new prop (a danger item with a leading icon is not wanted anywhere). The label already has `flex: 1`, so the icon lands last with the row's `space-2` gap. The `.pl-menu-item--danger .pl-icon` rule is unchanged. Stories: the existing `Menu` story (Delete dashboard). The two spec lines that say "trash-2 icon" in `source-delete-cascade` ("Danger styles") say "on the right" now.

### 14. Where a form's failure notice sits

She draws the test-connection result "above the footer". The app puts a form's failure `Notice` at the top of the form (`form-components`, `docs/ui.md`), and focus goes to the first control. No designer rule exists for a failure of the submit; this change does not move them. The test-connection result's place is decided in `connect-postgres-structured`, which will say whether the notice is above the footer for both.

### 15. Existing specs that this leaves alone

`source-screens` "Delete a source" still describes an older dialog ("This removes the connection. Dashboards that use it must be deleted first.", buttons "Delete" and "Cancel") that `source-delete-cascade` already replaced; it is stale before this change and is left to the change that edits that capability (flagged here, not edited). `settings-screen` and `source-screens` ("Connect", "Upload") name buttons and not their order; the new `dialog-notice` capability sets the order, so those requirements stay as they are. `widget-animations` ("Dialog and scrim") and `reduced-motion` are unchanged: the new capability points at them.

### 16. Tests that change in Part 2 (a test may change only the selector or the text it queries; none gets a weaker assertion)

- `dialog-exit.test.tsx` (imports `Dialog` from `ui`): the class names `.backdrop` and `.dialog`; the form scrim test becomes "a pristine form closes, a dirty form does not"; new: a `token` dialog ignores Escape and the scrim; the "Close" button; the z-order test reads the new class.
- `motion.test.tsx` (lines about `.backdrop[data-state="closed"]` in `ui.css`) and `theme.test.ts` (the `.backdrop` exemption of the colour-literal scan): the rules are in `dialog.css`; the design-system motion test reads them there.
- `sources.test.tsx`: the delete dialog's name (`Delete “CRM”?`), the buttons' order, the bold titles (`strong`) and the list threshold; `getByText("CRM", { selector: "strong" })` is scoped to the list row; "The dashboards changed..." is now an alert; the dialogs' "Close" button.
- `access.test.tsx` and `primary-buttons.test.tsx`: "Token created" becomes "Access token created"; the revoke dialog's name `Revoke “nightly”?`; Escape no longer closes the token dialog.
- `dashboards.test.tsx` and `dashboard-header.test.tsx`: `Delete “CRM overview”?`; Version history's "Close" is the header's.
- `settings.test.tsx`: the three close paths (Cancel, Escape, scrim) stay; the remote-allowed notice has no `alert` (`role="none"`).
- Notice tests: every `findByRole("alert")` for a former `danger` is unchanged (`error` is an alert); the former `warn` uses are `warning`, so `canvas`/`history`/`edit-tab` conflict notes are alerts.
- Design system: new `dialog.test.tsx`, `notice.test.tsx`, `contrast.test.ts` additions, `menu.test.tsx` (danger icon last), a CSS-literal and fallback-staleness test.

### 17. Parts that can be separate pull requests

1. **Design system**: `Notice`, `Dialog`, `DialogFooter`, `TokenValue`, `MenuItem` trailing danger icon, styles, stories (every type and tone, both themes, over the scrim), tests, contrast, `docs/design-system.md`. Nothing in the frontend changes; the frontend's own `Dialog` and `Notice` still run.
2. **Frontend**: `src/ui` re-exports, the nine dialogs and 30 notice uses, the tone rename and the role changes, the old CSS removed, the tests, `docs/ui.md`, `CHANGELOG.md`.

## Risks

- Moving the frontend's `Dialog` into the design system moves its tests and the exit clone; the clone works on the DOM of whoever imports it, so Storybook's tests run it too. A regression shows in `dialog-exit` and `motion` tests, which move with the code.
- `warning` as an alert is more intrusive than `status`. Only two dynamic notes and one dialog notice are affected; the static one is `role="none"`.
- A form that holds typed values and ignores a scrim click may confuse a person who expected it to close; Escape and "Close" are always there, and the dialog does not move.
- Titles with commas and the cap of five are heuristics for a display; the count in the button is always exact.
- The interim fallback uses data colours in UI chrome (decision 9); it is two properties in one file and cannot go stale unnoticed.

## To confirm with her

1. **Scrim click on a form** (decision 3): her rule says every type except `token` closes on Esc and the scrim. Proposal: a form (`connect`, `upload`) closes on the scrim only while nothing was typed or chosen; Esc, "Close" and Cancel always close. Fallback: close on any scrim click (loses typed input).
2. **`status-success` and `status-warning`** are not in the token export (decision 9); please add them (aliases of the two data colours are fine). The app reads them with a fallback to the data colours until then.
3. **Several dashboards in the source deletion dialog** (decision 5): inline bold run up to 5 titles; beyond that, the list of bold rows that scrolls. Which number, and is a list acceptable?
4. **Version history** (decision 7): a dialog with no footer, closed by the x, Esc or the scrim. Or a footer with a lone "Close"?
5. **The token dialog without the token's name**: the app showed which token it was; hers does not.
6. **Width tokens** for 440 and 480 and a 2 px notice edge token (decision 10), and the maximum height: the box scrolls as a whole when taller than the viewport; she drew no scrolling.
7. **Danger texts she did not draw**: "This removes <title> and its history. This can’t be undone." and the revoke text (decision 4).

## To confirm with the owner

- The scrim rule for forms (decision 3) is a change of her rule, in the direction of the owner's earlier decision; Escape closing a form with typed values is kept as it is today.
- `Copy` and the meta line in the token dialog come with `token-expiry-default`, as asked (decision 6); the two changes can land in either order.
- `warn` becomes an alert; "Loading sources..." stops being a `Notice`; "The dashboards changed..." becomes a warning (decision 8).
- The stale "Delete a source" requirement of `source-screens` is not touched here (decision 15).
