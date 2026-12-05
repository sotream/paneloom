## Decisions

### Designer decisions (issues #528 https://github.com/sotream/paneloom/issues/528 and #527 https://github.com/sotream/paneloom/issues/527)

**Decision: `SettingsRow` layout (#528 item 1).** The control comes first, in a fixed 88 px column, centred on the first line of the label; label and help to the right. A segmented control (Theme) sits under the help. Paddings 16 vertical, 12 horizontal, 16 between the column and the text. The same on narrow screens; it does not stack.
Why: none stated beyond the design.
Rejected: none stated.

**Decision: hover and click (#528 item 2).** Rows with a switch have a hover (`surface-hover`, `radius-widget`) and a click anywhere on the row toggles. Rows with a status or a value have no hover.
Why: none stated.
Rejected: none stated.

**Decision: saving (#528 item 3).** No "Settings saved." Notice; the switch state is the confirmation. On failure the switch goes back and the row shows the error line in place of its help (circle-alert, `status-error`, as `FormField`): "The setting was not saved and is unchanged. Use the switch to try again." (`SETTING_NOT_SAVED` changes to this; the switch is the only retry). While the retry runs the line goes away; on success nothing shows. A 400 (`SETTINGS_INVALID`) gets a line without "try again". Only that row; no Notice under the list.
Why: the switch state already says it; repeating will not help on a 400.
Rejected: none stated.

**Decision: General (#528 items 4-5).** Theme is a `SettingsRow` with the segmented control. The "Model" section with its visible `h2` goes away from General.
Why: none stated.
Rejected: none stated.

**Decision: Data & privacy heading and intro (#528 item 6).** Heading "What goes to the model" (style `heading`) with the intro "Claude Sonnet 5.5 by Anthropic, a remote service at api.anthropic.com. Everything marked Sent goes there." It replaces the visible `h2` "Where your data goes", the separate Model row and the remote warning Notice. No warning colour for a remote model; the error Notice when a remote model is not allowed (`MODEL_ALLOW_REMOTE`) stays.
Why: none stated.
Rejected: the warning Notice and warning colour for an allowed remote model.

**Decision: one list (#528 item 7).** One list instead of the bullet list plus the block of switches: Request text (Always sent), Table and column names (Always sent), Sample values (switch), Category values (switch), Row counts and data checks (switch), Query results (Never sent), Hidden columns (N columns). Each help paragraph moves into its row.
Why: none stated.
Rejected: the bullet list plus a separate block of switches.

**Decision: non-admins (#528 item 8).** The same list with "Sent" / "Not sent" instead of switches and the note "Only an admin can change what is sent."
Why: none stated.
Rejected: none stated.

**Decision: hidden-columns textarea (#528 item 9, #527 item 6).** The "Columns to hide" textarea stays only until #527; then the read-only row "Hidden columns · N columns" with the help "Their values are never sent. Hide a column in View data of its source."
Why: the column is hidden where it is seen.
Rejected: the textarea (after #527).

**Decision: access token dialog (#528 item 10).** The create form moves into a dialog: Token name (with help), Role as three `RadioOption`s with descriptions (as in the Share dialog), Expires as a Select, 90 days by default, the exact date under it ("Expires on 4 Mar 2027."). Expiry options longer than the token you are signed in with are disabled with a hint, instead of the `expires_after_parent` error after Create.
Why: the error came only after Create.
Rejected: the inline form and the error after Create.

**Decision: token list (#528 items 11-12).** A table like Webhooks: Name (+ "Created <date>") · Role · Expires (date or "Never") · Last used · a quiet "Revoke" (ghost, size s), always visible. No ⋯ menu: Revoke is the only action. Revoked and expired tokens: every cell `text-subtle`, the end state with its date in Expires ("Revoked 27 Nov 2026", "Expired 1 Dec 2026"), no action, sorted last.
Why: Revoke is the only action.
Rejected: the ⋯ menu.

**Decision: tokens empty state and copy (#528 items 13-14).** `EmptyState` "No access tokens yet" + description + primary "Create token", no illustration (as Webhooks); no other create button while empty. "access tokens" everywhere (the empty text says "API tokens" today).
Why: none stated.
Rejected: none stated.

**Decision: Webhooks (#528 items 15-17).** The visible `h2` "Webhooks" becomes visually hidden. With no allowed host: info Notice "Webhooks are off on this server · To turn them on, set WEBHOOK_ALLOWED_HOSTS on the server and restart it." and no "Add webhook" button (the dialog says "on an allowed host: ." today); an editor's Notice asks an admin instead. No webhooks yet: `EmptyState` "No webhooks yet", allowed hosts in the description, "+ Add webhook".
Why: the dialog hint was empty with no host.
Rejected: none stated.

**Decision: Activity (#528 items 18-19).** The dashboard filter becomes the design-system Select; duplicates get secondary text (e.g. creation date). The table header background spans the whole row, including the chevron column.
Why: the native select lists duplicate names ("Sales overview" twice, "Untitled dashboard" three times).
Rejected: the native select.

**Decision: no nullable marker (#528 item 20).** The "Nullable" column goes, and no "not null" either. The model still gets `nullable`.
Why: CSV tables are created without `NOT NULL` and Postgres views are always nullable, so the schema says nothing there; in Postgres tables what is rare depends on the framework. Showing the real share of empty values is a later idea.
Rejected: "not null" marker.

**Decision: View data columns (#528 item 21, #527 item 1).** Column · Hide from model · Type · Sample values; Type in mono, muted. "Hide from model" is next to the name.
Why: the eye does not travel across the row to reach it.
Rejected: none stated.

**Decision: who hides (#528 item 22, #527 items 2-3).** Admin: a switch in the row; on = hidden from the model; muted name and "Hidden" instead of sample values; a click on the row toggles nothing. Editor and viewer: a "Hidden" label on hidden rows only; the header reads "Hidden from model".
Why: a privacy setting should not flip by accident.
Rejected: toggling on a click of the row.

**Decision: built-in pattern (#528 item 23, #527 item 4).** Columns hidden by the `SENSITIVE` pattern (always on): admins see the switch on and disabled; editors and viewers "Always hidden". The reason "Always hidden: the name looks like a password, token or card number." shows in the sample values column, or in a tooltip on the label when sample values are off.
Why: the pattern also catches names like `card_type`, so the reason matters.
Rejected: none stated.

**Decision: headings (#528 item 24).** CSV: no heading above the only table. PostgreSQL: a heading per table with its name; mark `view`, not `table`.
Why: none stated.
Rejected: none stated.

**Decision: Show sample values (#528 item 25).** A compact switch above the tables. When sample values are off in Settings it is disabled with a hint. Admin: "Turn on Sample values in Data & privacy to see them here." (with a link). Editor and viewer: "Sample values are off on this server. An admin can turn them on in Data & privacy." No switch for viewers.
Why: none stated.
Rejected: none stated.

**Decision: saving a hide toggle (#527 item 5).** As in Settings: the switch applies at once; on failure it goes back and an error line runs under the whole row, starting at the column name: "The setting was not saved and is unchanged. Use the switch to try again." A second row with `colspan` under the failed one, so it works with or without the sample values column.
Why: none stated.
Rejected: none stated.

**Related: widths and layout.** Table column widths follow #854; page layout, the tab bar and where the tab's main action goes ("Create token", "Add webhook") follow #855. Neither is respecified here.

## Engineering decisions

- Hiding a column from View data uses the existing `PUT /api/v1/settings` (admin only) with the full `redactColumns`; no new route and no write to a source. The client sends the list it last read; two admins editing at once is last write wins, as for the other settings.
- The switch writes `<table>.<column>`. Turning it off removes `<column>`, `<table>.<column>` and `*.<column>`, so a legacy bare entry is removed too.
- The schema answer gains `hiddenBy` (`setting` or `pattern`) because the client must not copy the `SENSITIVE` pattern. `redacted` stays.
- `GET /session` gains `expiresAt` for the expiry limit in the create-token dialog.
- The `SettingsRow` error line is `role="alert"` (a failed save is announced after the action while focus stays on the switch), unlike `FormField`.
- The Event filter of Activity stays native: #528 names only the dashboard filter.

## Open questions

1. Item 26 / #527 item 7 (the designer asks the owner): the hidden-columns list is one list per server. With the switch writing `table.column`, hiding `orders.email` hides it in every source with an `orders` table. Specced as the MVP default; the alternative is a list that knows the source (`source.table.column`, a store and API change).
2. "N columns" in the Hidden columns row counts list entries (`*.email` is one), not columns actually hidden; pattern-hidden columns are not counted. OK?
3. Non-admins do not get `redactColumns`, so the row "Hidden columns" is not shown to them (item 8 says "the same list"). OK, or should the API give a count?
4. Copy not given: intro for a local model; help of Request text, Table and column names and Query results (specced as none); Token name help text; role descriptions in the create dialog; the hint on disabled expiry options; "Never expires." under Expires; "Never" for an unused token; the description of "No access tokens yet"; the description of "No webhooks yet" (specced as "Only these hosts are allowed on this server: <hosts>."); the 400 line without "try again" (specced as "The setting was not saved and is unchanged.").
5. The `ghost` Button requires an icon; which icon "Revoke" has is not stated.
6. How a `view` is marked next to the heading (specced as a muted "view"), and whether MySQL sources get the PostgreSQL headings (specced: every non-CSV source).
7. Figma frames were not opened for this spec; sizes beyond her text (heights, icon sizes) come from the tokens.
