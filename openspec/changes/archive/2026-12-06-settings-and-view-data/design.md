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

**Decision: Data & privacy heading and intro (#528 item 6).** Heading "What goes to the model" (style `heading`) with the intro "Claude Sonnet 5.5 by Anthropic, a remote service at api.anthropic.com. Everything marked Sent goes there." (local model: see the copy decision below) It replaces the visible `h2` "Where your data goes", the separate Model row and the remote warning Notice. No warning colour for a remote model; the error Notice when a remote model is not allowed (`MODEL_ALLOW_REMOTE`) stays.
Why: none stated.
Rejected: the warning Notice and warning colour for an allowed remote model.

**Decision: one list (#528 item 7).** One list instead of the bullet list plus the block of switches: Request text (Always sent), Table and column names (Always sent), Sample values (switch), Category values (switch), Row counts and data checks (switch), Query results (Never sent), Hidden columns (N columns). Each help paragraph moves into its row.
Why: none stated.
Rejected: the bullet list plus a separate block of switches.

**Decision: non-admins (#528 item 8).** The same list with "Sent" / "Not sent" instead of switches and the note "Only an admin can change what is sent."
Why: none stated.
Rejected: none stated.

**Decision: hidden-columns textarea (#528 item 9, #527 item 6).** The "Columns to hide" textarea stays only until #527; then the read-only row "Hidden columns · N columns" (help as in the decision on N below).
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

**Decision: one hidden-columns list per server (#528 item 26, #527 item 7, the owner's answer via the designer).** One list for the server, as now, matching `column`, `table.column` or `*.column` with no source. The switch in View data writes `table.column`, so hiding `orders.email` hides it in every source that has an `orders` table.
Why: fine for the MVP: it hides more, not less.
Rejected: a list that knows the source.

**Decision: what "N columns" counts (#528 question 2).** N counts the entries of the list; columns hidden by the pattern are not counted. The help reads "Their values are never sent. Hide a column in View data of its source. Columns whose names look like passwords, tokens or card numbers are always hidden too."
Why: after #527 the switch writes `table.column`, so an entry is almost always one column. Counting the real columns would mean reading the schema of every source.
Rejected: a real count across all sources.

**Decision: non-admins and Hidden columns (#528 question 3).** The API returns non-admins the count only, without names. Everyone sees the row "Hidden columns · N columns".
Why: editors are the ones who will ask why the model does not see a column, and item 8 says non-admins see the same list. A count says nothing about the data.
Rejected: not showing the row to non-admins.

**Decision: copy (#528 question 4).**
- Intro for a local model, built like the remote one: "{model} through {provider}, on this machine at {target}. Everything marked Sent stays on this machine." Example: "llama3.1:8b through Ollama, on this machine at localhost:11434. …". Not "by Ollama": Ollama does not make the model.
- Help: Request text "What you type in Ask AI."; Table and column names "With column types, so the model can write queries."; Query results "The model never sees the rows a query returns."
- A 400 under a row: "The setting was not saved and is unchanged." Trying again would not help, so no "try again".
- Token name help: "So you can tell tokens apart later, e.g. "Nightly export"."
- Roles in the create dialog (from `roles.ts`; the Share dialog has no role descriptions): Viewer "Opens dashboards and runs their widgets, exports included. Changes nothing."; Editor "Also creates, changes and shares dashboards, and manages alerts and reports."; Admin "Everything, including sources, settings, Activity and access tokens."
- Hint on a disabled expiry option: "Longer than your own token, which expires on 4 Mar 2027." The reason shows in the menu, before Create.
- Under Expires with "No expiration": "Never expires. Revoke it when it's no longer needed."
- Last used for a token never used: "Not used yet".
- "No access tokens yet": "Access tokens let a script or another service use this server, with a role you choose."
- "No webhooks yet": "Alerts and reports can post to a webhook. Only these hosts are allowed on this server: {hosts}."
Why: "Not used yet" and not "Never": the same row can have "Never" in Expires, and two "Never"s with different meanings side by side read badly.
Rejected: "by Ollama"; "Never" for an unused token.

**Decision: Revoke icon (#528 question 5).** `ban` (Lucide). If it is not in the icon set yet, add it the same way as the others (it is not: task 2.2).
Why: it says "access closed" most directly, and next to the label "Revoke" it does not read as blocking a person.
Rejected: `trash-2` (a revoked token stays in the list, it is not deleted); `circle-x` (reads as close or delete); `link-2-off` (reads as disconnecting an integration); `log-out` (reads as signing yourself out); a ghost button without an icon (that would change the design-system rule).

**Decision: `view` and MySQL (#528 question 6).** A muted "view" after the table name in the heading: plain text, `text-subtle`, the heading's size. MySQL sources get the same headings as PostgreSQL: every source that is not CSV.
Why: it is a fact about the table, not a state.
Rejected: a `Badge`: it reads as a state you can click or that has just changed.

**Related: widths and layout (reconciled with main).** Table column widths follow #854 (`page-table-widths`, in main); page layout, the tab bar and where the tab's main action goes ("Create token", "Add webhook") follow #855 (`page-layout-inset`, `app-navigation`). Neither is respecified here. This change only changes what #854 names after the redesign: View data has no Nullable column (delta `page-table-widths`, every scenario name kept). Because `page-layout-inset` also modifies "The Webhooks tab", the delta here is built on its text (tab bar action, "The action is in the tab bar" and its other scenarios kept) with the off Notice and the empty state added; whichever change archives second must be rebased on the first. "Create token" as a dialog and its entry points are `page-layout-inset`'s ("Create token is the action of the Access tokens tab"); the delta here adds the fields, copy and expiry limits.

## Engineering decisions

- Hiding a column from View data uses the existing `PUT /api/v1/settings` (admin only) with the full `redactColumns`; no new route and no write to a source. The client sends the list it last read; two admins editing at once is last write wins, as for the other settings.
- The switch writes `<table>.<column>`. Turning it off removes `<column>`, `<table>.<column>` and `*.<column>`, so a legacy bare entry is removed too.
- The schema answer gains `hiddenBy` (`setting` or `pattern`) because the client must not copy the `SENSITIVE` pattern. `redacted` stays.
- `GET /session` gains `expiresAt` for the expiry limit in the create-token dialog.
- `GET /settings` gains `redactColumnsCount` for every role (non-admins get the count, never the names).
- The `SettingsRow` error line is `role="alert"` (a failed save is announced after the action while focus stays on the switch), unlike `FormField`.
- The Activity table header background is `surface-sunken`, the same as the `th` of the app's other tables.
- `PUT /api/v1/settings` keeps the stored `redactColumns` when the field is omitted. The Settings switches omit it (a tab opened before View data hid a column cannot bring the old list back); View data and any list editor send the full list.
- `GET /api/v1/dashboards` returns `createdAt` for the duplicate-title text of the Activity filter.
- The Event filter of Activity stays native: #528 names only the dashboard filter.

## Open questions

1. Figma frames were not opened for this spec; sizes beyond her text (heights, icon sizes) come from the tokens. All questions to the designer (#528 items 2-6, #527 item 7) are answered above.
