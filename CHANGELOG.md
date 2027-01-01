# Changelog

All notable changes are listed here, in the layout of [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

- **Added (chat):** when the answers to a question of Ask AI cover different rows, each one says what it covers before you pick ("2,096 of 3,044 rows, Jan–Aug"). The rows are counted by the service, never by the model (#1305).
- **Changed (model):** negative money (returns, refunds) stays in a sum or average unless you ask to leave it out; the model asks when one column mixes amounts with and without tax or in two currencies, and marks a mix it builds anyway as low confidence; it no longer says "all" for a filtered query; a column that only gives the unit is grouped by instead of asked about, and an assumption names the table taken when another could answer too (#1259).
- **Fixed (model):** an assumption that says values are shown as stored names its column in `spellings`, and no sentence is written when nothing is left out.
- **Fixed (image labels):** the label `licenses` says `Apache-2.0` instead of `NOASSERTION`, and `base.name` names the base image without a digest that went stale.
- **Changed (deploy examples and docs):** `deploy/k8s` and `deploy/ecs` name the published image of `v0.1.0` by its digest, and the documents say where the image is and how to verify it.
- **Fixed (release pipeline):** the arm64 image is pulled by its own digest, so the check of the second platform no longer stops the release, and the build provenance is attested as SLSA v1, the version BuildKit writes.

## [0.1.0] - 2026-12-23

The first release. Paneloom builds dashboards from a description in words, over your own data, and only ever reads that data.

- **Sources:** PostgreSQL, MySQL and MariaDB through a read-only path, and CSV files in a sandbox database of their own.
- **Building:** an AI model (Ollama, Claude or an OpenAI-compatible service) answers with a structured description, and a validator lets only parts of a fixed catalog through. Dashboards are built in a conversation, edited one widget at a time, versioned and undone. Every number shows the query behind it.
- **Sharing:** sign-in with one shared token or an OpenID Connect provider, the roles viewer, editor and admin, access per dashboard and source, API tokens and an activity log.
- **Alerts and reports:** by email and by signed webhooks.
- **Running it:** one image for `linux/amd64` and `linux/arm64`, non-root and with a read-only filesystem, with examples for Docker Compose, Kubernetes and ECS. The image is signed and carries a software bill of materials and its provenance.

Know before you use it:

- This is an early version by one maintainer: see `docs/support.md`. Sign-in is tested with Keycloak only.
- In `token` mode the shared token is an administrator. Use OpenID Connect or API tokens when more than one person uses the service.
- By default the model gets the request, table and column names, row counts and the distinct values of category columns, never query results. A model outside your network is refused until you allow it. See `docs/security.md`.
- The known gaps are in `docs/threat-model.md`, and what to check before production is in `docs/go-live.md`.

## Before 0.1.0

The development log up to the first release.

### Steady row under the dashboard title (#1248)

- **Fixed:** the row under the title no longer moves when the list of sources loads after the dashboard: it appears with the source's name.

### Limit on failed OIDC sign-ins (`oidc-callback-limit`, #1241)

- **Security:** `/auth/callback` calls the provider for at most `RATE_LIMIT_AUTH_FAILURES` failed sign-ins a minute from one address (10 by default, `0` is off). Before, made-up codes could make the service call the provider without a limit. Requests of people who are signed in are not affected.

### Timing fixes found by CI (#1230)

- **Fixed:** the widgets of a dashboard no longer jump up when it loads before the list of sources ("Loading sources..." is not shown above a drawn dashboard).
- **Fixed:** after a rename with Enter the title takes the focus only when nothing else has it.
- **Fixed:** the minimum interval between model calls (`OPENAI_COMPAT_MIN_INTERVAL_MS`, `ANTHROPIC_MIN_INTERVAL_MS`) counts from when a request leaves.

### Card grid width (`card-grid-wide`, #1190)

- **Changed:** Dashboards and Sources use the window width: no 1200 px frame, the page starts and ends at the inset line (40 px from 1024 px). The card grids have columns of at least 320 px, stretch to fill the row, and stop at five columns. Monitoring, Settings and the source page keep their widths.

### Secret key rotation (`secret-key-rotation`, #1170)

- **Added:** `SECRET_KEY_PREVIOUS` (and `SECRET_KEY_PREVIOUS_FILE`): the old key during a rotation, decrypt only, same checks as `SECRET_KEY`; `deploy/compose.yaml` and `deploy/k8s` pass it (optional).
- **Added:** `paneloom rekey [--dry-run]` re-encrypts the stored source credentials, CA certificates and webhook URLs and secrets under the current key, one row at a time with the service running; it is safe to repeat, prints counts only, and `--dry-run` exits `1` while a value is not under the current key. One `settings` audit entry (actor `cli`) per run that changed something.
- **Added:** the stored format `v2.<key id>.<iv>.<data>`; the start log names the key ids.
- **Changed:** this release is not additive for a rollback: once a `v2.` value is written (a source or webhook destination saved, or `rekey`), older images cannot read it, also old replicas during a rolling update. Rolling back past it means restoring the backup taken before the upgrade.
- **Changed:** new values are written as `v2.`. Existing `v1.` values open as before; there is no migration. Changing `SECRET_KEY` ends every session (everyone signs in again once); see `docs/operations.md`, "Rotating `SECRET_KEY`".

### Token session and sign-out (`token-session-and-signout`, #1171 #1165)

- **Changed:** in `token` mode the browser no longer keeps the API token. The app sends it once to the new `POST /auth/token-login` and holds an `HttpOnly` session cookie (a `sessions` row, a CSRF value, `POST /auth/logout`), like `oidc` mode. Everyone signed in with a token signs in once after the upgrade; the old `paneloom.token` value in `sessionStorage` is removed and never read. Migration `0031` adds `sessions.actor_kind`. A session ends at `SESSION_TTL` or its API token's expiry, at the next request after the token is revoked, and when `AUTH_TOKEN` changes. `SESSION_TTL` is now valid in `token` mode. Bearer clients are unchanged.
- **Changed:** `POST /auth/logout` exists in `token` mode (it answered `404`); `GET` and `HEAD` still answer `404`. Behind the sign-in call, `PUBLIC_URL` unset now means the `Host` header is the app's origin for the `Origin` check.
- **Changed:** a sign-out that fails (`5xx`, any other unexpected answer, a network error) now says "Sign-out did not complete. Try again." and keeps the person on the screen with Sign out available, because the session is still valid. A `401` or `403` answer counts as signed out.

### Security hardening (`security-hardening`, #1166 #1167 #1168 #1169 #1172 #1173)

- **Changed:** `POST /api/v1/tokens` without `expiresInDays` now creates a token that expires in 90 days (it was: never). A token that never expires needs `neverExpires: true`; `neverExpires` with `expiresInDays`, or with any value but `true`, is `400`. Under a minting token that expires, the default is the earlier of 90 days and the parent's expiry, and `neverExpires: true` is `400` `expires_after_parent`. Existing tokens keep their expiry; the Access form sends `neverExpires: true` for "No expiration". The static `AUTH_TOKEN` still never expires.
- **Changed:** under an `https` `PUBLIC_URL` the session cookie is `__Host-paneloom_session` and the sign-in cookie `__Secure-paneloom_login`; the old names are ignored there, so everyone signs in once after the upgrade, and a sign-in that is in progress at the upgrade starts again. Over http the names are unchanged.
- **Changed:** `model.target` (and `cityNames.target`) of `GET` and `PUT /api/v1/settings` is present for an admin only; the settings screen words the intro without it for an editor or a viewer.
- **Added:** `source_host_blocked` (`422`): a data source host that is or resolves to a metadata, link-local, unspecified, multicast or reserved address is refused before any connection (test, register and each pool open). `SOURCE_ALLOWED_NETWORKS` (comma list of CIDR ranges or addresses) narrows the allowed hosts further.
- **Added:** `METRICS_HOST` (an IP address, default the value of `HOST`) and a start-up warning when the metrics listener is not on loopback.
- **Added:** one `warn` log line when requests arrive from a private or loopback address with `x-forwarded-for` while `TRUST_PROXY` is empty.

### Security before public (`security-before-public`)

- **Changed:** an OIDC session is a row in the new table `sessions`; a cookie works only while its row exists, `POST /auth/logout` deletes it, and an operator can end a person's sessions with SQL (`docs/operations.md`). Everyone signs in once after the upgrade. `SESSION_TTL` is at most 86400 (was 604800); a larger value stops the start.
- **Changed:** an alert or report is re-authorized at every claim, recheck and Test from `people.role` and the new `people.groups` (written at each sign-in), on open dashboards too; a creator without a row or below `editor` pauses it (`access_lost`). Migration `0030` backfills `people` from the newest job stamp, so the upgrade pauses nothing for a creator with a stamp. A creator with no role on record (for example a job made before role stamps existed) is paused with "access lost" on its next run, open dashboards included; an admin resumes it with a `PATCH` `{ "enabled": true }` (an admin `PATCH` takes the job over, so the resume lasts). A failed write of a person's role and groups at sign-in now refuses the sign-in.
- **Changed:** `deploy/compose.yaml` requires `PANELOOM_DB_PASSWORD`, `PANELOOM_SANDBOX_WRITER_PASSWORD` and `PANELOOM_SANDBOX_READER_PASSWORD` (no `dev-only` default); the quick start writes them to `deploy/.env`. An install made earlier keeps its old passwords in the volume: put them in `deploy/.env`, or use `ALTER ROLE` (`deploy/README.md`).

### Sign out at the identity provider (`rp-logout-setting`, #534)

- **Added:** the admin setting `rpLogout` (off by default, `oidc` mode), shown in Settings, General as "Sign out at <provider> too". When on and the provider has an `end_session_endpoint`, `POST /auth/logout` answers `200 {"endSession": url}` and the app goes to the provider (`id_token_hint`, `client_id`, `post_logout_redirect_uri=PUBLIC_URL/`; list that address at the provider). Without an endpoint the switch says sign-out ends the Paneloom session only.
- **Changed:** with `rpLogout` on at sign-in, the ID token is sealed in the session cookie (left out above 3 500 bytes); with it off nothing changes. Migration `0029` adds `settings.rp_logout`.

### Snapshot measures (`snapshot-measures`, #1105)

- **Added:** the aggregation `sum_last` (`field`, `dateField`, `alias`): the sum of a field per day, taken on the last day with data of each group (each time bucket, or the whole range with no dimension). Needs `features.windowFunctions`; every measure of the query must be `sum_last` on the same date column, no `hour` bucket (new issue code `invalid_query`). Compiles to nested SELECTs on PostgreSQL and MySQL; the SQL checks accept that shape only.
- **Changed:** a KPI card whose last month is partial shows the last complete month and its change ("vs Sep"); the sparkline ends in a hollow, dashed partial point. The backend reports `partialBuckets` for KPI cards too.
- **Changed (model):** one new prompt rule for snapshot against flow quantities; prompt ids `generate`, `repair`, `edit`, `edit-repair` 195 to 202 and `chat`, `chat-repair` 197 to 204 (171 to 196 were earlier wordings: the first moved Sonnet to `count_distinct` in CRM count cases, the second Haiku to `sum_last` on a table of current values). The size bound moved from 93.5 % to 105 %.
- **Added (evals):** dataset `saas-daily`, 12 cases `sd-*`, checks `agg_is`, `no_last_day_line`, `snapshot_choice_line`, `result_series`. The billed run is not part of this change.

### The handwritten logo (`handwritten-logo`, #1075)

- **Changed:** the design-system `Logo` draws the designer's handwritten wordmark and mark (`full` viewBox `0 0 104 28`, `mark` `0 0 27 28`); the word is `currentColor`, the tips and the mark `#FA6006`. The top bar shows it 28 px high and the top bar and the compact sign-in card set `icon-muted` on its wrapper.
- **Changed:** the favicon is the orange mark alone, one file with no light/dark rule. The README shows the static wordmark (`docs/images/paneloom-light.svg`, `-dark.svg`).
- **Removed:** the Geist P files, the animated P of the README and their hash pins; a new animation is a later change.

### Compare split eval reports (`split-eval-reports`)

- **Changed (evals):** `paneloom-eval compare` takes several before, after and re-run reports (`--record <dir>`, or `--before`, `--after` and `--rerun` repeated; the two-directory form stays), groups them by model, compares the union of the cases of each model and prints one table per model. A model on one side only, a duplicate case id, a different mode for one case and a re-run of a model with no after report are exit 2. `--require-gain` is judged over all models together; drops block per model and case. `--current` requires, per model, every case id of the checkout that is not `offlineOnly`.
- **Added:** `docs/eval-runs/<slug>/record.json` (`before`, `after`, optional `rerun`) names the reports of a record; the older layout stays valid.
- **Changed (CI):** the job `eval-gate` finds `record.json`, checks that its before directories exist on the base commit and its after and rerun directories are the pull request's own, and runs `compare --record`. No model call and no prompt change; the job is not run on GitHub until the repository is public.

### Synonyms of spellings by a model (`value-synonyms-ai`, dirty data part 4, #1017)

- **Added:** after a chat turn that found nothing to decide, a model may suggest that spellings of a city column name the same place (`Kyiv`, `Kiev`, `Київ`). The suggestion is a finding of one group, with the same card, buttons and pick as a code finding, the note "Suggested by AI. These may be the same place.", no `Merge all`, and "(suggested by AI)" at the end of the Activity text; nothing is merged before a person picks, and `Keep separate` is remembered.
- **Added (egress, owner's decision of 2026-11-16):** the one exception to the personal-data list. The values of a text column named `city` go to the model in a request of their own (prompt `synonyms@1`, 512 output tokens, 8 seconds, no repair): only when category values are on, only for a column of at most 20 distinct values (grouped by case, spaces and Unicode form) of at most 64 characters, never from a hidden column, a view or a column unique by the catalog, and with no table name, column name, request text or row count. The answer is read strictly and checked against what was sent; the answers are kept in memory for 60 minutes; a failure is no finding. `docs/spec.md` section 6 names the exception.
- **Added:** `GET /api/v1/settings` returns `cityNames`; Settings shows the line "City names: sent / not sent" that follows the category-values switch (no second switch), and the category-values sentence names the exception. `describeEgress` is unchanged.
- **Added:** `paneloom-eval synonyms`, a suite of 14 cases (and 4 scripted-only) with a report of its own (`kind: "synonyms"`) outside the dashboard gate; `readValues` takes a row limit and the adapters an `uniqueColumns` catalog read.
- **No change of the generate, edit, chat, repair and select prompts.**

### The prompt knows the value rules (`value-rules-in-prompt`, #1017, dirty data part 5)

- **Changed (prompt):** a text column with an active value rule carries `"merged"` in the data block: the names of its rules where the prompt also carries the column's `values`, otherwise `true` (so a `city` or any other personal-looking column leaks no name). Two lines in every system message tell the model to use that name in a filter, a title, a label and a sentence, never to write an assumption about the spellings of such a column, and to name the column of one it writes anyway. The spellings of a rule are never sent. The two lines sit after the table rules and before the signal rules, so no earlier bullet changes its place and the signal group stays last (the first placement, after the assumptions line, cost Haiku 10 of 50 on five direction cases because the polarity bullet moved down; the second, after the signal rules, cost Sonnet crm-leads-per-month 4 of 5 because count_distinct won over "use count"). The key line says `"spellings"` is a key of the widget that carries the assumption (a Sonnet run had put it on the dashboard). After the third measurement the data line says to write no assumption about the spellings of that column at all, not even one saying they are merged (Haiku still wrote one in about 10 % of answers; the words "counted as one" of the third wording moved Sonnet to count_distinct on a unique id, so the sentence says "not even one saying they are merged", example "all spellings of Fern are one value"), and the key line says one `spellings` entry for every assumption about spellings. All eight tables move to `generate` 163 to 170 and chat 165 to 172; every system message is 1 010 characters longer than before the change, nothing was cut, and the size bounds moved (93.5 %, room 22 019 and 2 581). A full Haiku and Sonnet run is pending.
- **Added:** the optional widget key `spellings` (`[{ assumption, column }]`, at most 6), written by the model only for an assumption about spellings.
- **Changed:** Choices hides an assumption that has a `spellings` entry while its column has an active rule; it returns when the rule is removed. Assumptions stored before this change stay listed below the rule row.
- **Added (evals):** `valueRules` on a case, the checks `value_filter_uses_name`, `no_spelling_assumption`, `spelling_assumption_has_column`, `prompt_has` and `prompt_lacks`, and eight `rules-*` cases (126 cases in all).

### HOST sets the listen address (`serve-host`)

- **Added:** `HOST` (an IP address, IPv6 without brackets; default `0.0.0.0`) is the address `serve` listens on, for the API port and the metrics port. A value that is not an IP address fails the configuration with `HOST: must be an IP address`. `healthcheck` and `migrate` ignore it. Docker and the deploy files are unchanged.

### Value variants (`value-variants`, dirty data part 1)

- **Added:** `GET /api/v1/sources/{id}/schema?variants=1` (editor or admin) adds `variants` to a text column of a PostgreSQL, MySQL/MariaDB or CSV source: groups of raw values that differ only in case, white space or Unicode form (`Kyiv`, `kyiv`, `KYIV`, `"Kyiv "`), each with its row count and a suggested name. `Kiev` and `Київ` are not grouped. Nothing is shown in the app and nothing is merged yet.
- **Added:** `IntrospectOptions.variants` in `@paneloom/data`. The groups are found in code, kept in memory for 5 minutes beside the data checks, never stored, logged or sent to a model; the prompts do not change.

### MySQL without TLS on loopback (`mysql-key-retrieval`)

- **Fixed:** with `mysql2` 3.26 a MySQL 8.4 source with `sslmode=disable` could not log in (`caching_sha2_password` full authentication refuses a connection without TLS). The adapter now sets `allowPublicKeyRetrieval` only for `sslmode=disable` on `localhost`, `127.0.0.1` or `::1`. On any other host with `sslmode=disable` the driver's `PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED` is `reason: ssl_required`, and the form text says to use SSL mode Verify full or No verify. The test runner and test helpers set the option for their loopback admin connections.

### Dashboard name set once (`dashboard-name-once`, #943)

- **Changed:** a title in a chat answer renames the dashboard only for the first widget of an "Untitled dashboard", or when both the person's message and the answer contain the new name. Otherwise the title is dropped and the stored name stays. An answer that only changes the name is shown as a message with a fixed sentence, and no version is stored.
- **Changed:** a restore keeps the dashboard's current name. The chat's Undo sends `undoTurn: true` on `POST /api/v1/dashboards/{id}/revert`; it brings back the earlier name only when the undone turn was a rename in the chat.
- **Changed (prompt):** one sentence in the unscoped chat and chat-repair messages says when `title` is set. The chat tables move to `chat` 125 to 132; `generate` and `edit` do not change, and the room bounds move by 98 characters.

### Restore once (`restore-once`, #926)

- **Changed:** restoring the version that the dashboard was just restored from adds no version. Restoring another version replaces the restore row at the top when the dashboard has not changed, so the list holds one restore row. The row reads "Restored" until the dashboard changes, including a move or a resize of a widget.
- **Added:** `GET /api/v1/dashboards/{id}/versions` returns `restoredUnchanged` on the newest entry. `VersionRow` has a `restored` state ("Restored" in the 84 px area, where "Restore" was). After a restore the focus goes to Close and the list keeps its scroll position.

### Widget rows (`widget-rows`, #922)

- **Changed:** widgets sit in rows of one to four, of one height, filling the width; the 6-column grid between 600 and 959 px is gone. A row whose widgets do not fit their minimum widths (KPI card 200 px, charts 300, table 320) is drawn in two or more lines; a KPI card on a line of its own is 160 px high. Saved dashboards are read by the same rules (a row not stored in row form gets the default sizes); reading never changes them. The Dashboards thumbnail draws the same rows.
- **Added:** editors move a widget by dragging its header (or the “Move <title>” grip with the arrow keys) and resize it by the corner square and the gutters (or the separators with the arrow keys; a double click or Enter restores the default). A move or a resize adds no version: `PUT /api/v1/dashboards/{id}/layout` saves it into the current version, guarded by a new `layoutRevision` (on every dashboard view, in every `409 version_conflict` as `currentLayoutRevision`, and optional on `PUT /api/v1/dashboards/{id}`, which the app always sends). Migration `0027` (`dashboards.layout_revision`, no backfill; `0026` is taken by `change-source-in-chat`).
- **Changed:** the layout of a model answer is computed by the code (`modelLayout`, `mergeLayout`): KPI cards in rows of their own, a busy line chart alone, a new widget in the first KPI row with room, beside a lonely chart or in a new last row, a size or a place asked for in the chat applied within the rules. Model answers are checked with `positions: "order"` (no overlap or out-of-grid issue); the validator checks the row bounds (KPI card 2x2, charts and table 3x3, up to 12x8; a stored table up to 12 high). `catalog.v2.json` is unchanged.
- **Changed (prompt):** the catalog description says that widgets sit in rows and gives the row sizes; all eight prompt tables move to `generate` 123 to 130 and chat 117 to 124 (+330 characters each; size bounds 85 %, room bounds 20 900 and 3 700).

### Widget rows: design system (`widget-rows`, #922)

- **Added:** `WidgetShell` `canMove` (a `grip-vertical` button named by `moveLabel`, default “Move <title>”, in the left padding of the header and first in the tab order; shown on header hover with a pointer, on keyboard focus and while `dragging`; the header outside its buttons calls `onMoveStart`), `onMoveKeyDown` and `moveRef` for the canvas’s arrow keys, and `canResize` (the corner square shows on hover with a fine pointer, has a 16 × 16 px hit area, calls `onResizeStart`, cursor `resizeCursor`). Without them the shell is unchanged.
- **Added:** `WidgetDragChip` (Figma 899:5359): the type icon and the title on one line, cut with “…” at 240 px, hidden from assistive technology. `GripVerticalIcon` with its icon-catalogue entry.
- **Added:** `KpiCard` variant `inline`: as `compact`, with the sparkline at the right of the value and the change from a card width of 240 px (a container query) when there is a series.

### Storybook structure (`storybook-structure`, #903)

- **Added:** the Storybook sidebar has the seven groups of the design file after Introduction (Foundations, Actions, Forms, Navigation, Feedback, Widgets, Product). Foundations pages for Colors (light and dark side by side), Typography, Spacing & sizes and the motion tokens, all read from the token export. A Contract page first in KpiCard, LineChart, BarChart, DataTable and Filter, read from the catalog entry.
- **Changed:** Share and Version history stories moved from Dialog to Product; the Checkbox story moved from AlertsPanel to Forms; the illustrations moved from EmptyState to Foundations. The icon-only stories of Chat, Filter, GrantRow, DateFilter and Combobox are removed (Foundations / Icons has every icon). Story ids are unchanged. No change to the prompt or to any catalog entry.

### Change the source in the chat (`change-source-in-chat`, #930)

- **Added:** under the latest answer that is a question or a text, "Source: <name>" and the ghost button "Change source" (while the dashboard has never had a widget). `POST /api/v1/dashboards/{id}/source` moves the dashboard without a version and keeps the chat; the model sees only the messages sent after the change (`dashboards.chat_from_seq`, migration `0026_chat_cut.sql`; no prompt change). A restricted old source clears the chat and the start screen opens. Activity records "Changed the source of dashboard <title>".
- **Changed:** on the start screen a source change clears the field only when it holds an unedited idea. This replaces "the source changes only on the start screen" (#523).

### Ask AI to fix (`ask-ai-to-fix`, #947)

- **Changed:** a widget with a missing or changed column, or a query too heavy, offers "Ask AI to fix" (ghost, size s, `sparkles`) instead of "Edit widget". It selects the widget, opens Ask AI and puts a request in the field without sending it (text already there stays); the inspector does not open. The error button of every widget is ghost, size s, with an icon (`rotate-cw` for Retry). The reason is at most two lines, then "…" with a tooltip. A widget 2 rows high or less shows no error code. The changed-column text is "“amount” is now text, not a number." for every source. No prompt change.

### Version history on two lines (`version-history-two-lines`, #921)

- **Changed:** a Version history row takes up to two lines of text (44 px for one, 64 px for two); the meta and "Restore" stay on the first line. A tooltip wraps a long text (240 px wide at most, 24 px high at least) instead of cutting it.
- **Fixed:** the "Close" tooltip no longer opens by itself when a dialog opens or closes (`Tooltip` ignores focus a script moved; hover and Tab still open it). "Collapse Ask AI" has no fill at rest. A request made with "Change" is shown as the person typed it in History and Version history (the stored request is unchanged).

### Ideas under an answer about the data (`chat-data-ideas`, #913)

- **Added:** after a text answer to "what data this source has?" (a closed English list of phrases, matched in the frontend), up to three of the source's suggestions show under the answer as buttons, minus what the dashboard already shows; a click sends the idea. Only the latest answer, only for people who can edit, gone once a message is sent.
- **Changed:** the source's name in the dashboard header's meta row links to its View data page (underlined on hover and focus); plain text where the person cannot open it. No API change, no prompt change, no model call.

### Activity records settings, new sources and tokens (`privacy-activity`, #932)

- **Added:** audit kind `settings` ("Settings changed" in Activity, last in the Event filter): a switched privacy setting ("Sample values: on"), a hidden or shown column ("Column email hidden", "Column email no longer hidden") and a new source ("Added source Shop (PostgreSQL)"; MariaDB reads "MariaDB"). Creating and revoking an API token write `access` entries ("Created token Grafana sync (editor)", "Revoked token ..."), never the value, the hash or the id. One migration (`0025`, rebuilds `audit_kind_check`, briefly locks `audit`); no backfill.
- **Changed:** Data & privacy says "this server" instead of "this machine". `GET /api/v1/runs?kind=settings` is accepted.

### Remove a widget (`remove-widget`, #912)

- **Added:** the last thing of the inspector's Edit tab, under a line, is the ghost button "Remove widget" (`trash-2`). It opens a confirm dialog `Remove “<title>”?` ("You can bring it back from Version history.", with "1 alert on this widget will stop working." first when it has alerts) and saves the dashboard without the widget through the chat's removal path (one `PUT` with `baseVersion`, no new endpoint).
- **Changed:** with a widget selected, a message that is only "delete", "remove", "hide", "drop" or "get rid of" (with "please", "this", "it", "the", "selected", "widget" or the widget's title) gets the usual removal proposal from the chat route, with no model call. A refusal in that mode is a fixed sentence that points to × and to "Remove widget". A removal proposal shows only its rows and the button. No prompt change.

### Activity, easier to read (`activity-readable`, #910)

- **Changed:** the Event column of Activity is 400 px and wraps, no column fills, and the block and the line under the tabs are as wide as the table. The header and day rows have no fill; every cell starts on the line of the event's name (`body-strong`); the chevron points right and down; the line under the tabs starts where the table does (12 px left of the text line, at the border for a bordered table).
- **Changed:** the details continue the row (same fill, full width, the line under them) from the Event column's left edge; a click anywhere on the row toggles it; the chevron has the tooltip "Show details" / "Hide details"; no "SQL" label; parameters read `$1 = month`, one per line; "Copy SQL" copies the query with the values filled in.
- **Changed:** the static token reads "Server token" in Activity, Version history, the chat author and "Set by Server token" (display only; the stored label is unchanged).
- **Added (API, additive, read-only):** `GET /api/v1/runs` entries with `sql` carry `copySql`. No migration, no write path to a source.

### Stop while the first dashboard is saved (#867)

- **Fixed:** while a draft's first dashboard is saved, Stop is disabled (focusable, the tooltip "Saving the dashboard", clicks and Enter ignored) instead of a button that does nothing. It becomes active once the dashboard exists and the chat request is in flight.

### Not found, one designed screen (`not-found-screen`, #907)

- **Changed:** a wrong address, a dashboard and a source the person cannot open show one `EmptyState` with the new illustration `paneloom-09` and a secondary button: "Page not found" / "Go to dashboards", "Can’t open this dashboard" / "Go to dashboards", "Can’t open this source" / "Go to sources". The second sentence is on its own line. "Deleted" and "no access" are one screen. A dashboard deleted while it is open shows the dashboard text.
- **Added:** `paneloom-09.svg` (nine illustrations now) and the `Illustration` name.

### Report dialog: dashboards with KPI cards (`report-dialog-kpi-dashboards`, #873)

- **Changed:** in a new report, Dashboard is a searchable select of the dashboards with at least one KPI card, newest change first, each row "name" with "<source> · <date>" (the time too for identical rows), the trigger "<name> · <source>", and the pinned line "Dashboards without KPI cards aren't listed.". With none, the field is read-only "No dashboards with KPI cards" and Create is disabled. A dashboard with no KPI card shows "This dashboard has no KPI cards. Add one to email this dashboard." in place of the cards (Create disabled; a saved report still saves).
- **Changed:** with no way to send (email off, no webhooks) the dialog shows one warning Notice first instead of Email and Webhooks, hides the per-channel warnings, and disables Create, Save and Send test (`aria-disabled`, tooltip "Nothing can send this report"); Preview email stays enabled. "Add at least one address or one webhook" is shown without a request when a channel exists and none is chosen.
- **Fixed:** "Choose cards" drops the ids of cards that are no longer KPI cards before saving (no more `422 not_reportable` after a card was deleted).
- **Added:** `SearchableSelect` `note` (one line pinned under the search field, described by `aria-describedby`); the `actions` of a select are pinned at the bottom of the menu, outside the scrolling list; a `Button` with `aria-disabled` looks disabled.

### Start screen motion (`start-screen-motion`, #869)

- **Changed:** the first request from the start screen switches to the dashboard layout in one 800 ms motion (the panel slides in, the name moves with it, the request becomes the first bubble, the field travels to the composer; the start content fades out and rises 8 px). The request goes first and the answer or error is shown after the motion; once per dashboard; reduced motion, a narrow window and a collapsed panel only fade.
- **Added:** the first source being added (data step to describe step) is a motion of its own: cards out, new heading and line drawn in, field and idea cards up 8 px, `motion-stagger` apart; fades only under reduced motion.
- **Added:** small text that appears in place is drawn in left to right by the `pl-draw` mask (`motion-duration-reveal`, `motion-ease-reveal`); the exported tokens `motion-duration-transition`, `motion-ease-emphasized`, `motion-duration-reveal`, `motion-ease-reveal` and `motion-stagger` are read from the stylesheet, none is defined in code.
- **Changed:** the Ask AI log is anchored to the composer (a conversation of one message sits just above the working line); the composer's placeholder is "Ask for a change" once there is a conversation.

### CopyButton: a shorter error, and the link in Share (`copy-button-errors`, #902)

- **Changed:** after a failed copy `CopyButton` says "Couldn’t copy" (`caption`, `status-error`) until the next click; `COPY_FAILED` takes that value. The dashboard menu items "Copy link" and "Copy for AI" say "Couldn’t copy" too.
- **Added:** `CopyButton` props `quietFailure` (no text for a failed copy), `onFailed` and `onCopied`. In Share, when "Copy link" fails the dialog shows "Couldn’t copy. Select the link and copy it by hand." above the footer and a read-only "Dashboard link" field with the link selected; a successful copy removes it.

### Replace file, made clear (`replace-file-clarity`, #883)

- **Changed:** the two dialogs of "Replace file" have the designer's copy: an introduction and a disabled "Replace file" in step 1; in step 2 the file with row and column counts ("now …" where a number changes), "will keep working" or a warning "<n> widgets will stop working" with the widgets by dashboard, their type icon and the reason, "The current data will be deleted. This can't be undone.", "Choose another file", a `danger` "Replace file anyway" only when something breaks, and "Replacing…" while it runs. The list of dashboards and the long sentence are gone.
- **Added:** the result is a Notice on the Sources page with no close button: success (gone when the person leaves the page) or a warning with a link per dashboard that opens it at the first broken widget (it stays until a reload). `#/dashboards/<id>?widget=<widgetId>` scrolls to a widget and peeks it for 1 s.
- **Changed:** a widget whose column is missing or changed says "This column is missing" or "This column changed" with the column, and offers "Edit widget" instead of Retry (a viewer gets no action). `WidgetShell` `errorTitle`.
- **Added:** "2 widgets need editing" on the dashboard card for people who can edit it (`DashboardCard` `needsEditing`).
- **Added (API, additive):** preview widgets carry `type`; the `200` of `PUT /sources/{id}/csv` carries `dashboards`; a `422 query_rejected` run caused by a column carries `problem`, `column`, `received`, `allowed` (no cell); `GET /dashboards` rows carry `brokenWidgets` for `edit` and `manage` levels. No migration, no write path to a source.

### One date format (`one-date-format`, #877)

- **Changed:** one rule for a date everywhere: a day is "4 Dec 2026" (never ISO, never month first, never the browser's locale); data dates always carry the year, dates of things in the app only when not this year; a range is "1 Feb – 31 Mar 2026"; a date with a time is "4 Dec 2026, 14:30" in 24 hours. Version history, the restored-version text, run history, Activity, the Next and Last sent cells, the first-report sentence, the relative-time fallback and the webhook secret text write "12 Nov" instead of "Nov 12"; the `title` of every "updated" time is written by the formatter, not `toLocaleString`.
- **Changed:** the inspector's meta line and Query details show the period without its column ("1 Feb – 31 Mar 2026"), a new "Date column" row under Period (hidden with no period), "No date limit" in place of "All time", dates in Filters lines as days, and the Choices row "Period: 1 Feb – 31 Mar 2026, by Created at". Table cells and bar categories: "1 Feb 2026", "Feb 2026", "Q1 2026", "2026", "1 Feb 2026, 14:00"; a raw timestamp is "1 Feb 2026, 14:30" in UTC (the day alone when every shown value is at midnight; tooltip "1 Feb 2026, 14:30:05 UTC"). Sorting, exports, Copy for AI, SQL and View data stay ISO.
- **Changed:** the email says "Time: 4 Dec 2026, 14:30 UTC" and writes the bucket after a number by its unit ("(1 Mar 2026)", "(Mar 2026)", "(Q1 2026)"); the notice item carries `timeBucket` (the webhook JSON does not).
- **Added:** `@paneloom/catalog/date-format` (`formatDay`, `formatRange`, `formatDayTime`, `formatTimestamp`, `formatBucketDate`, `formatTime`); `readableQueryDetails` returns `dateColumn`; `CellValue` `tooltip`; a test that fails when a screen writes a date with `toLocaleDateString`, `Intl.DateTimeFormat` or its own month table. `rangeText` of the design system delegates to `formatRange`.

### Dashboards page: search, source, sort and count (`dashboards-page-tools`, #878)

- **Added:** the Dashboards page has a toolbar row: search (dashboard name, source, widget titles and types) with a match line on the card, Source, Sort ("Last updated", "Name A–Z") and the count ("3 of 9 dashboards"); no results has its own empty state with a clear button. Search, source and sort are in the address (`#/dashboards?q=&source=&sort=`) and survive opening a dashboard and Back. The page reads every page of the list.
- **Added:** `GET /api/v1/dashboards` rows carry `layout[].title` (the widget's title, a Filter's label; absent with neither). `SearchField`, `FilterSelect` `quiet`/`noAll`/`menuEnd`, `DashboardCard` `match`.
- **Changed:** from the toolbar row to the list is 24 px on every list page (Dashboards, Sources, the Activity tab).
- **Changed:** the widget type "Data table" is "Table" everywhere (Ask AI rows, canvas title, `widgetTitle`).

### Designer token export of 6 December (#804)

- **Changed:** `color.light.json`, `color.dark.json`, `data.light.json`, `data.dark.json`, `motion.json` and the export `README.md` are the designer's export of 6 December, copied unchanged. It brings `surface-hover`, `surface-action-soft`, `surface-action-soft-hover` and the dark `text-subtle` (`#99968F`), `data-series-other` (`#7B7975`) and `border-control` (`#77787E`), so the three-way contrast rules on the hover fill hold from the export itself.
- **Removed:** `packages/design-system/src/styles/pending-tokens.css` and its import, the Storybook widening of it, and the "The export arrives" tests that named it.
- **Changed:** `layout-page-inset` (40 / 24 / 16 px, #855) is not in the export (it has no responsive modes); by the designer's decision it is three media queries in `app-shell.css`, no longer interim.

### Ask AI panel scope (`ask-ai-panel-scope`, #867, part 3 of 3)

- **Added:** `GET /api/v1/dashboards/{id}/chat` and `POST` (`user`) return `widget` `{ title, type }` with a person's message that has `widgetId`, derived on read (current version, else the version the message was sent on, else the newest version at or before its time; none when not found). Migration `0024` adds a nullable `base_version` to `dashboard_messages` (no backfill; existing rows use the time fallback). No prompt change.
- **Changed:** the scope chip has the 16 px type glyph; the glyph and title scroll to the widget and keep the selection; the border is `text-muted` on hover. A scoped message shows its widget (12 px glyph and title) and the author shares that caption line ("Olena · Revenue by country"; none for your own messages).
- **Changed:** the collapsed panel and the sheet button show the three working dots on a plate while the AI works, and the one unread dot after an answer or an error (not after Stop). View only keeps rows, peek and "Version N" and shows no chip.
- **Added:** `ChatPanel` `showScope`, `scope`, `working`; `ChatMessage` `author`, `widget`; `ScopeChip` `type`, `onOpen`; `ChatWorkingMark`, `ChatTypeIcon`.

### Ask AI panel answers (`ask-ai-panel-answers`, #867, part 2 of 3)

- **Changed:** an answer with changes is the text, borderless 24 px change rows (type icon, title, "added" / "changed" / "removed"), the repair line only when repaired, the notes "Looked at N of M tables" and the pinned-fields line, then "Version N" (opens the Version history) and Undo as a ghost icon button; "Version N · Undone" after Undo. No steps after an answer; `ChatSteps` is removed. The rhythm is 10 / 6 / 24 px (`ChatTurn`).
- **Added:** `FunnelIcon`; `ChatNote`, `ChatActions`, `ChatTurn`; `ChatChangeRow` `type` icons, `assumption` (a low-confidence widget's Hint text, second line) and `inert` (the widget is gone); `onActivate` on `ChatSummary`; `peek` on `FilterTrigger` and the filter components.
- **Changed:** hovering or focusing a row peeks its widget in any state (a Filter its trigger in `border-control`); a click or Enter scrolls to the widget and holds the peek about 1 s without selecting it. Clarify options wrap and the box says "Or type your answer" while a question is open.
- **Changed:** a removal proposal has rows with no action word and, under the latest answer only, the secondary button "Remove N widgets" (no Apply, no Dismiss); after it the rows say "removed" and go inert, then "Version N" and Undo.
- **Added:** `PUT /api/v1/dashboards/{id}` takes `appliesMessageId`: the server stores the new version on that `propose_remove` message in the same transaction (`400 invalid_request` for a message that is not an unapplied proposal of the dashboard), and `GET .../chat` returns it.

### Settings and View data (`settings-and-view-data`, #528, #527)

- **Changed:** Settings shows one list "What goes to the model" with the intro, the helps in their rows and "Sent" / "Not sent" for non-admins; no "Settings saved." Notice (a failed switch goes back and its row shows the error line); the General tab has only the Theme row. Access tokens: the create dialog (roles with descriptions, Expires as a Select with the exact date, options longer than your own token disabled), a table with "Revoke" (`ban` icon), end states sorted last, "access tokens" copy. Webhooks: the off Notice without a button, an empty state. Activity: the dashboard filter is the design-system Select with the creation date on duplicate titles.
- **Changed:** View data has no Nullable column, headings per table (`view` marked) except for a CSV, a "Hide from model" switch per column for an admin (writes `table.column` with the existing `PUT /settings`, never the source), "Hidden" and "Always hidden" for others, and hints on "Show sample values".
- **Removed:** the "Columns to hide" textarea; Data & privacy shows the read-only row "Hidden columns" (a count) to every role.
- **Added:** `hiddenBy` (`setting` or `pattern`) on hidden columns of `GET /sources/:id/schema`, `expiresAt` in `GET /session`, `redactColumnsCount` in `GET /settings` for every role.

### Settings and View data components (`settings-and-view-data`, design system)

- **Added:** `SettingsRow` (control `switch`, `status`, `value` or `segmented` in a fixed 88 px column, label and help beside it, an error line with `role="alert"`; a switch row has a hover and toggles on a click anywhere), `ColumnRow` (a row of the View data table with the hide switch, "Hidden" and "Always hidden", the samples cell and an error row) and `TokenRow` (a row of the access tokens table with the ghost "Revoke" button; an ended token is `text-subtle` with no button). New icon `BanIcon` (Lucide `ban`). Stories `SettingsRow`.
- **Added:** `SelectOption` `disabled` (a row that cannot be chosen: dimmed, `aria-disabled`, skipped by the arrow keys; its `description` says why). Stories `SearchableSelect` `Trailing` and `DisabledOptions`.
- **Fixed:** the Activity table header has one background across the whole row, the chevron column included.

### Ask AI panel states (`ask-ai-panel-states`, #867, part 1 of 3)

- **Added:** while the AI works one status line: three working dots (`ChatWorkingDots`) and "Working on your request", a counter from 5 s ("· 12 s", "· 1 min 5 s", hidden from screen readers) and, for the provider `ollama`, a second line from 10 s. The send button is the Stop button while a turn runs (`SquareIcon`, `MessageBox` `running` and `onStop`); Stop aborts the request and shows "Stopped. Nothing changed." with a Retry icon button; the field stays one draft and Enter does nothing; Undo says "Wait for the answer".
- **Added:** a request that did not reach a result (Stop, a failure, `version_changed`, a first request whose dashboard was not created) goes back into the field with the cursor at its end, unless something was typed there. A failure shows a red `circle-alert` and its text; Retry only for an invalid answer, `provider_unreachable`, `provider_timeout`, a network failure, a 5xx and `source_unreachable`; `remote_not_allowed` links Settings for an admin. After Stop the conversation is read once, so a version the server stored shows as an ordinary answer. Design system `ChatWorking`, `ChatEnded`; tokens `surface-action-soft` and `surface-action-soft-hover` (interim in `pending-tokens.css`).
- **Changed:** the send button is a `surface-action-soft` plate with an `icon-default` arrow, no plate when empty (`border-strong` arrow); the filled `surface-inverse` button of #548 is gone. `version_changed` loads the new version at once, puts the request back and offers "Send again", which sends the request of the bubble (no longer reload-and-send); Retry and "Send again" never take the field's text. `MessageBox` `busy` now means a conversation that is still loading.

### Page layout inset (`page-layout-inset`, #855)

- **Added:** token `layout-page-inset` (40 px from 1024 px, 24 px from 640, 16 px below), interim in `pending-tokens.css` until the designer's export has it (a test fails and names the file when it does). The top bar uses it on every screen, the canvas included; the canvas itself keeps `space-6`.
- **Changed:** the list pages (Dashboards, Sources, Monitoring, Settings) start at the inset from the left, at most 1200 px wide, not centred. Monitoring and Settings are one block (as wide as the table, 720 to 1200 px, Activity 1200) and the line under the tabs spans the block. The first tab and the table rows take a -12 px margin so all text sits on one line; the empty state is centred in its block.
- **Changed:** the tab bar is 48 px and holds the tab's main action at its right (`Tabs` `action`, `TabAction`): Reports "New report", Webhooks "Add webhook", Access tokens "Create token"; none on Alerts, General settings, Data & privacy, Activity, an empty list or with webhooks off. The toolbar rows of these actions are gone. Below 640 px the tabs scroll and the action is a 32 px square secondary button with the plus icon (label as tooltip and `aria-label`).
- **Changed:** "Create token" opens a dialog; the inline form is gone, and an empty list shows an empty state with the one action. "+ New dashboard" now follows the section links (32 px after the last one) and always shows the plus icon; the theme toggle and the account stay at the right (`AppNav` `primary`).

### Table column widths (`table-column-widths`, #854)

- **Changed:** page tables no longer stretch. A column is as wide as its longest value, header included (7 px a character plus 16 px, 72 to 280 px; a two-line cell by its longer line); past 280 px the text wraps instead of ending in an ellipsis, and a row grows with it. Alerts, Reports and Webhooks have no fill column: the table is as wide as its columns and sits at the start of the content. Activity keeps Event as its one fill column; View data has Samples as its fill column (none when sample values are off) and its tables share column widths. Wide content scrolls sideways inside the table's container as before; the widget `DataTable` and `columnWidths` are unchanged.
- **Added:** design system `pageColumnWidths`, `identifierParts` and `Identifier` (a snake_case name wraps after `_` with a `<wbr>`, used for the table names of View data); stories `Identifier` and `AlertRow` `LongName`. The app `Table` takes `widths` and `fill`.
- **Removed:** the fixed `--pl-jobs-*` and `--pl-activity-*` column width variables.

### No empty grid rows (`no-empty-grid-rows`, #836)

- **Changed:** every version saved from a model answer (`POST /api/v1/generate`, a chat turn with changes, a model edit of one widget) is stored with every empty row closed, the whole document included; the response `dashboard` is the stored one. `PUT`, revert and Undo store what they are given, and stored versions are not rewritten.
- **Changed:** the canvas draws the widgets other than `Filter` with every empty row closed (one rule, no "already empty" case); the stored `layout` is never changed by drawing.

### Thumbnail fits cells (`thumbnail-fits-cells`, #847)

- **Fixed:** the dashboard card's thumbnail closes rows that no drawn widget covers, so a Filter no longer leaves an empty band at the top or pushes the other rows down. Every glyph lies inside its cell and none ends within 4 px of its bottom edge: a `KpiCard` is full (40 px and higher), tight (28 to 40 px, paddings shrink) or value-only (lower, the value bar centred); the line, bars and table shrink their paddings (to 4 px, nothing drawn in a cell lower than 16 px). New story `LayoutThumbnail` `Tall`.

### Dashboard start screen (`dashboard-start-screen`, #523)

- **Added:** the start screen of a new dashboard: no Ask AI panel and no meta row until the first request; a data step with two choice cards for an admin with no source ("Upload a CSV file", "Connect a database", the dialogs of Sources opened over the screen); a describe step with the message field, the source trigger inside it and up to four idea cards (2 x 2). Sending the first request switches to the panel layout at once. An emptied dashboard with a conversation shows "Start from an idea" with the idea cards on its canvas; a viewer of an empty dashboard sees only the canvas ("This dashboard is empty.").
- **Added:** the default source of a draft is the one the last first request stored a dashboard on (`localStorage` `paneloom.newDashboard.source`), else the most recently added; "Choose a source" is gone. Design system: `IdeaCard`, `SourceChoiceCard`, `HashIcon`, `ChartBarIcon`, `MessageBox` `leading` and `labelledBy`, the ghost trigger of the searchable select, `PageHeader` `titleAction`.
- **Changed (breaking):** `GET /api/v1/sources/{id}/suggestions` answers `{ suggestions: [{ text, type }] }` (`type` is `KpiCard`, `LineChart`, `BarChart` or `DataTable`), built from one main table with one idea per type, readable names, "Latest <rows>" only with a date column and else "Top 10 <rows> by <measure>". The picker action "Connect Postgres..." reads "Connect database..."; the running step reads "Working on your request"; a click on the title renames, the pencil sits 8 px after it; the draft title is text, "Untitled dashboard" in `text-subtle`.
- **Removed:** the panel's empty state (illustration, intro, source picker, source chip, suggestion buttons), the "Source: ..." line under the composer, the "copy pending #523" lines, `MessageBox` `source` and `noSource`.

### Chart compact labels (`chart-compact-labels`, #818)

- **Changed:** a line chart's Y ticks and a bar chart's values are compact (K, M, B, at most 3 significant digits; "UAH 147K", "UAH 1,634"). The line axis has no currency: its ISO code is drawn once above the axis, and the plot's left edge follows the widest tick, so labels are no longer cut. Bar values grow their reserve to the widest value, and a shortened value shows the exact one in a tooltip. The folded row reads "Other (n)". The tooltip, the table view, "Show all" and KPI cards keep full numbers.

### Grid closes after removal (`grid-closes-after-removal`, #820)

- **Fixed:** applying a removal in the chat closes every empty row in the stored version, including rows that were empty before: the widgets below move up, with `col`, `w`, `h` and order unchanged. Removing a table and the only Filter no longer leaves a band above the KPI cards; Undo restores the old layout. New `closeEmptyRows` in `@paneloom/catalog`. The canvas draw-time Filter rule is unchanged.

### Chat row titles and copy (`chat-row-titles-and-copy`, #819, #822)

- **Fixed:** a change or removal row names its widget: `title`, else a Filter's `label`, else the type name ("KPI", "Line chart", "Bar chart", "Data table", "Filter"), never the widget id. Rows stored earlier show the live widget's name or the type name instead of an id.
- **Changed:** the Alerts empty state reads "Alerts work on KPI cards and line charts. Open a dashboard, select one, and add an alert in its Alerts tab."; the Webhooks tab's heading is visually hidden (still its region name, focusable), its description line comes first, on one row with "Add webhook".

### Surface hover token (`surface-hover-token`, #804)

- **Changed:** hover, focus, highlight and open-row fills use the new `--color-surface-hover` (light: the `surface-sunken` value, no change; dark: `#2D2E32`, so a hovered row lifts, also inside a menu). `surface-sunken` stays for recessed surfaces. The chat change row (`.pl-summary__row`) hovers on `surface-hover` instead of `accent-wash`. Dark `text-subtle` is `#99968F` (was `#94918A`) and dark `data-series-other` is `#7B7975` (was `#767470`) to keep their contrast on the new fill. Dark `border-control` is `#77787E` (was `#707177`, 2.79:1 on the hover fill; now 3.08:1; light unchanged), the designer's decision in #804. The token and both values are interim in `packages/design-system/src/styles/pending-tokens.css` until the designer's export.

### Chat removal type (`chat-removal-type`, #803)

- **Added:** each widget of a removal proposal carries `type` (the catalog component name, stored with the message so it stays after the removal is applied), in `GET` and `POST` of `/api/v1/dashboards/{id}/chat`. Optional: older proposals have none and the panel falls back to the dashboard's widget. `repaired` stays stored on every outcome; the repair line is for answers with changes only. Nothing new is drawn yet.

### Chat change details (`chat-change-details`, #803)

- **Added:** each change of a chat answer carries `type` (the catalog component name) and an answer fixed by the repair has `detail.repaired: true`, in `GET` and `POST` of `/api/v1/dashboards/{id}/chat`. Both are optional (older messages have neither); the panel falls back to the dashboard's widget for a missing type. Nothing new is drawn yet; the icon and the repair line come with the chat redesign.

### Store on PostgreSQL 19 (`postgres-19`)

- **Breaking (Compose quick start only):** the internal PostgreSQL of `deploy/compose.yaml` moves from 18 to 19. An existing Compose volume is refused (the `postgres` service exits with a message, the app does not start) until `scripts/upgrade-store.sh` has run; it backs up the store to a host directory, creates the 19 cluster beside the 18 one, restores and compares row counts, and never removes the `18` directory (only the 18 server writes to it) and keeps it for a rollback. See `deploy/README.md`, "Upgrading the store from PostgreSQL 18 to 19", and `docs/upgrade.md`. Kubernetes, ECS, external stores (the minimum stays PostgreSQL 16) and user data sources are not affected. New installs start on 19.
- **Added:** `scripts/upgrade-store-test.sh` and the CI job `store-upgrade` (a real 18 volume upgraded to 19, the refusals, the data, the rollback, the cleanup). CI, `scripts/smoke-image.sh`, `scripts/restore-test.sh` and the Compose init test run PostgreSQL 19. Dependabot no longer proposes major updates of `postgres` in `/deploy`.

### Settings activity log (`settings-activity-log`, #747)

- **Added:** an admin-only **Activity** tab in Settings (`#/settings/activity`): the audit log as a list grouped by day with the filters "Event" and "Dashboard", "Load older events", and per-entry details (SQL with "Copy SQL", parameters, widget, model, prompt ids, trace id). Nothing secret is shown.
- **Added (API, read-only):** `reason` (`budget_exceeded` or `query_rejected`) on a rejected entry of `GET /api/v1/runs` (one additive migration, `0023_audit_reason`; older entries have none) and `widgetTitle`, the title of the entry's widget in the dashboard's current version, resolved when the log is read (no column). Nothing is written to a data source.

### Ask AI source select (`ask-ai-source-select`, #759)

- **Changed:** the source picker of Ask AI is the searchable select of the time zone and the currency, with the search field "Search sources". A source is a row of two lines: the name (wrapping to two lines at `_`, `-`, `.` and spaces, cut in the middle when longer, so "v12.csv" stays) and under it the meta ("CSV · 30,534 rows", "PostgreSQL · 12 tables"). The trigger is one line, cut in the middle, and reads "Choose a source" while none is chosen. The menu opens upward when there is no room below. The search also finds the type ("csv", "postgres"). The sources are in natural order by name ("v2" before "v10"); the last used source no longer orders the list and `paneloom.chat.source` is no longer read or written.
- **Added:** for an admin, "Upload CSV…" and "Connect Postgres…" under the list (also while searching and when nothing matches); they open the dialogs of Sources and the new source is chosen.
- **Added (design system):** `description` and `title` on a `SelectOption` and `ComboboxOption` (the two-line row), `actions`, `placeholder` and `truncate="middle"` on `SearchableSelect`, and `cutMiddle`. Time zone and currency are unchanged.
- **Added (API, read-only):** `tableCount` on the view of a `postgres` or `mysql` source (the tables, views and materialized views the role could read at the last introspection; absent until one; one additive migration, `0022_source_table_count`). It is written by the service when it introspects and never accepted in a body; nothing is written to a user data source.

### Empty-state illustrations (`empty-state-illustrations`, #745)

- **Added:** the designer's eight illustrations (`paneloom-01` to `paneloom-08`) and the design-system `Illustration` component; they follow the theme through the colour tokens. They show on the empty Dashboards, Sources, Alerts and Reports pages, on the empty dashboard canvas (720 × 320) and in the empty Ask AI panel (240 × 160). `accent-illustration` has the dark placeholder `#FF6A3D`.
- **Changed:** `EmptyState` is centred (illustration, 24 px, heading, line, actions); the 48 px icon tile and the `icon` and `mark` props are gone, `showIllustration` is new. Sources buttons read "Connect Postgres" and "Upload CSV", 24 px apart. Monitoring → Alerts has one empty state, "No alerts yet", with "Open dashboards".
- **Removed:** the animated P in the app (the first-run Sources state): the asset, its stylesheet and their tests. The README picture stays.

### Settings page layout (`settings-page-layout`)

- **Changed:** Settings shows no visible title (a visually hidden `h1` "Settings" stays and takes focus after a navigation). Its tabs are in the tab bar under the top bar, as on Monitoring, and the first tab is "General settings" (`#/settings/general` is unchanged). The content of each tab is unchanged and starts 32 px under the tab bar.

### Icon catalogue (`icon-catalogue`, #734)

- **Added:** `icons.tsx` is the one source of icons. `CopyButton`, `DataTable`, `Delta`, `Menu`, `ShowQuery`, `ThresholdMeter`, `WidgetShell` and the IconButton story no longer import `lucide-react`; they use `CopyIcon`, `EllipsisIcon`, `CodeIcon`, `RotateCwIcon` and the still status icons `TrendUpIcon`, `TrendDownIcon`, `TrendFlatIcon`, `SortedAscIcon`, `SortedDescIcon` and `CircleDashedIcon`. Class names, sizes and DOM of those places are unchanged (a test compares each with the Lucide icon it drew before). The pencil and bin of the IconButton story now have their gesture. `CopyIcon` has the `copy` gesture (it already played in `CopyButton`; it stays still outside a control).
- **Added:** a test fails, naming the file, on a direct `lucide-react` import outside `icons.tsx` in `packages/design-system/src`, `packages/frontend/src` and `packages/storybook`. Test files may import it to compare an icon with the original.
- **Added:** `ICON_CATALOGUE` (the Lucide name, the kind and the gesture of each icon) and the `icons` namespace in the design-system package. A test fails for an icon without an entry or without its kind and gesture line.
- **Added:** the Storybook page `Foundations / Icons`: every icon of `icons.tsx` in a grid, with its component name, Lucide name, kind (action, toggle, status) and gesture, the gesture live on hover and focus, light and dark.
- **Changed:** `@paneloom/storybook` no longer depends on `lucide-react`.
- **Changed:** the password eye is `EyeIcon` in `icons.tsx` (the Lucide `eye` with its drawn slash, a `shown` prop); `PasswordField` uses it and its markup is unchanged. The eye on the Icons page now blinks like the one in the field.
- **Removed:** `EyeOffIcon` (unused; Lucide `eye-off` has a broken outline).
- **Added:** a test fails, naming the file, on an icon drawn as an inline `<svg>` in `packages/design-system/src` outside `icons.tsx` (the logo, the layout thumbnail, the two charts and `TableChartIcon` are listed with a reason).
- **Added:** `DownloadIcon` (Lucide `download`, the arrow drops on hover). The Query tab's Export buttons and its "Show full query" chevron use `DownloadIcon` and `ChevronDownIcon` instead of two hand-inlined Lucide paths; they look the same at rest, and the chevron now dips on hover like other chevrons in buttons.
- **Changed:** the inline-`<svg>` test also covers `packages/frontend/src` (the sign-in threads are listed as an illustration).
- **Fixed:** the sort-direction button of the Edit tab (`quietAfterPress`): its gesture no longer replays after a press while the pointer or focus stays.
- **Added:** on `Foundations / Icons` a toggle is a card that is the real control and switches on click (Sun and Moon with the turn-in, the eye with its slash drawn and erased, Pin, Sort direction); its hover gesture does not replay after a press.

### Run history panel (`run-history-panel`, #746)

- **Added:** **Run history** in the row ⋯ menu of Monitoring (alerts and reports): a 440 px side panel with the job's summary and its runs, newest first, grouped by day, with quiet checks folded, "Load older runs", and details per run (what was checked, the value, tries, what each channel answered). It reads only. New design-system components `RunRow`, `RunTag`, `RunGroup`, `RunDetails` and `RunHistoryPanel`; `AlertRow` and `ReportRow` take `selected`.
- **Added (API, read-only):** `httpStatus` on a delivery in the runs lists (the receiver's answer code of the last attempt, else `null`; one additive migration, `0021_delivery_http_status`) and `misfireGraceMinutes` on the report view (the server's `JOBS_MISFIRE_GRACE`). Nothing is written to a data source.
- **Changed:** the delivery words of a run history cover `dropped` and `pending`.

### List page layout (`list-page-layout`, #744)

- **Changed:** Dashboards, Sources and Monitoring show no visible page title (a visually hidden `h1` stays and takes focus after a navigation). The action sits in a toolbar row when the list has items ("Add source", "New report") and in the empty state when it has none, so the empty Reports tab shows "New report" once. Monitoring has its tab bar directly under the top bar, its line across the window. Spacing: 32 px above a list, 48 px above an empty state, 16 px from the toolbar row. `Screen` takes `list`, `tabs` and `toolbar`.
- **Changed:** the top-bar and narrow-menu item "Alerts" is "Monitoring" ("Monitoring, <n> need attention"); `#/alerts` is unchanged. Settings is unchanged (waits for the designer).

### Icon gestures, third set (`icon-gestures-3`)

- **Added:** a hover gesture for every icon that sits inside a control and had none, with the rules of sets 1 and 2 (once, on hover or keyboard focus, `--motion-duration-gesture`, `@media (hover: hover)`, none when disabled, none under reduced motion, only the icon's own parts move): `plug-zap` (the plug pushes in, the bolt flashes), `play`, `pause`, `upload`, `link`, `x`, `chevron-left`, `chevron-right`, `arrow-up`, `arrow-up-narrow-wide` and `arrow-down-wide-narrow`, `table-2` (the grid lines redraw one after another, the header line first), `database`, `file-text`, `layout-grid`, `mail`, `webhook`, `check` inside a button (the Copied state; `CheckIcon` `gesture`), `pin-filled`, `chart-column` (the bars grow one after another) and `chart-line` (the line draws). The type tile of a `SourceCard` reacts with its card. New exports `Table2Icon`, `ChartColumnIcon`, `ChartLineIcon`.
- **Changed:** toggles have a hover gesture too, besides the change animation on press (this replaces "no hover gesture"): the theme toggle (the rays of the sun turn slightly, the moon rocks) and the password eye (it blinks). The hover gesture never previews the press, and the icon a press has just brought in plays none while the pointer or focus is still on the button: `IconButton` `quietAfterPress` (default with `pressed`) sets `data-quiet` after a click and clears it on the next enter, leave or blur.
- **Changed:** the password eye is one `eye` with a separate slash that is drawn when the value is shown and erased when it is hidden, with a masked gap beside it (it was a cross-fade of `eye` and `eye-off`).
- **Changed:** the widget header's table toggle shows the action: `table-2` and "Show as table" while the chart is shown, the chart icon of the widget (`chart-column` for a BarChart, `chart-line` for a LineChart) and "Show as chart" while the table is shown. It has no `aria-pressed` and no `accent-wash` (revises 14 Nov); the two icons morph into each other (`TableChartIcon`: the frame cap and the grid retract, then the stubs draw and the bars grow one after another or the line draws; and back). `WidgetShell` `tableToggle` is `{ table, chart, onClick }` (it was `{ pressed, onClick, label }`).
- **Changed:** the note under the table view of a chart ("All <n> rows") has no "Show as chart" action any more; the header toggle, named "Show as chart" while the table shows, is the one way back.
- **Changed:** Show query, Edit and the alert bell are disclosures: `aria-expanded` and `aria-controls` (the id of the inspector panel, `INSPECTOR_PANEL_ID`, which `InspectorPanel` carries), not `aria-pressed`; `accent-wash` marks the one whose tab is open, Show query included (`.pl-icon-button` had the wash for `aria-pressed` only). `WidgetShell` `editPressed` is `editExpanded` and takes `inspectorId`; `AlertBell` `pressed` is `expanded` and takes `controls`. `aria-pressed` stays for real toggles (Pin, the eye, the day toggles).

### App shell Figma fixes (`app-shell-figma-fixes`)

- **Changed (#521):** `SourceCard` hover now draws the same 1.5 px metallic rim as the `DashboardCard` thumbnail, round the whole card, its angle following the mouse (the rim CSS and the angle helper are shared). No tilt, no scale; on touch and with reduced motion only the border and shadow change.
- **Changed:** the empty Sources page and the admin's no-source Dashboards state read "Connect a database or upload a CSV file. Paneloom only reads it: nothing is changed in your database." (one constant, the order of the buttons).
- **Added:** `EmptyState` takes an optional `mark` (not together with `icon`), drawn in the icon's place with no 48 px tile and 16 px above the heading. The first-run Sources page passes the animated P as `mark`, so it sits inside the component as drawn in Figma; a person who is not an admin still sees the `database` tile.

### Fixes

- **Fixed (#735):** the search field in an open select menu showed the app's 3px black focus outline: the design-system rule `outline: none` on `.pl-combobox__input` (one class) lost to the global `:focus-visible` rule of the app's `ui.css`. It and the same bare rule on the dashboard and source card links and the line chart plot now also have a `:focus-visible` rule, so the ring stays where the design puts it (the menu's field, the card, the plot). A test checks that no bare `outline: none` is left without one.

### Currency select (`currency-select`)

- **Changed:** the currency field "Show money values in" (Connect, Upload CSV, and the new Currency dialog of a source's menu item "Currency…") is the searchable select: "None — show plain numbers" first, "Suggested" (the browser's region currency, USD, EUR, GBP) and "All currencies" from a checked-in copy of ISO 4217 List One (about 150 active codes, no funds or metals), names from `Intl.DisplayNames`, search by code, name, symbol and country ignoring accents, and a hint with a live example of how a table cell shows 1240.5. A stored code outside the list stays as a row. Save sends a `PATCH` only when the value changed; the dialog names at most three of the dashboards it touches. No API, storage or formatting change.
- **Changed (#723):** a currency row shows its code alone after the label ("UAH", never "UAH · ₴"; the symbol still finds it), and "None — show plain numbers" has the hint "Money values show as plain numbers: 1,240.5".
- **Added:** `SearchableSelect` takes `leading` (an option above the sections that is never a result) and `data-autofocus`; `Dialog` has `type="currency"` (440 px).

### Searchable select (`searchable-select`)

- **Added:** the design-system `SearchableSelect` and its `SelectMenu` (a trigger that looks like the closed native select, a search field, a list of at most 8 rows with sections and an empty message) and `SelectInput searchable` in the app. `ComboboxOption` takes `trailing` and `selected` (a reserved check slot); the arrow-key handling of `Combobox` is a shared hook. No new dependency.
- **Changed:** the report dialog's Time zone is the searchable select: city names with the UTC offset beside them, the viewer's zone first, search by city, id, old name or offset. Renamed zones show their current names (`Europe/Kiev` as Kyiv) through a checked-in table; a `UTC` row is added; a choice saves the current name, and a stored old name is kept until a different zone is chosen.

### Filter line scope (`filter-line-scope`)

- **Changed:** where a question is allowed, the `generate`, `repair`, `edit` and `edit-repair` filter-only line has the Filter as its subject ("gets no question of its own: build the rest") and ends the build branch with "and every other reason to ask above still holds", so a request per a thing the schema does not record is still asked about (+65 characters, 645). Only those four kinds of the four question-allowed tables moved, to `@119` to `@122`; chat ids and the other tables are unchanged. No bound moved and no text was cut.

### Filter line builds first (`filter-line-build-first`)

- **Changed:** where a question is allowed, the `generate`, `repair`, `edit` and `edit-repair` filter-only line gives the build branch first ("is built with no question", leaving the Filter out needs no choice from the user) and the clarification second; the assumptions line of every kind says "a Filter left out by the Filter rule below". All eight prompt version tables moved to `generate@111` to `@118` and chat `@109` to `@116`; older ids stay in `PromptId`.
- **Changed (tests):** the size bound of `generate`, `repair`, `edit` and `edit-repair` is 82 % of the length before `prompt-diet`, as for chat; no prompt text was cut. The room bounds are unchanged (measured 20 381 and 4 119 spare).

### Full-run 2 prompt fixes (`full-run2-prompt-fixes`)

- **Changed:** the widget key lists of the dashboard shape, the unscoped chat changes shape and the scoped chat replacement widget end with `"assumptions"`; the assumptions line adds "a Filter asked for but not built"; the chat clarification line shows `{ "outcome": "clarification", "clarification": { ... } }` and the decision line says "reply with a clarification". All eight prompt version tables moved to `generate@103` to `@110` and chat `@101` to `@108`; older ids stay in `PromptId`.
- **Changed (tests):** the room bounds are at most 20 500 characters for the shop chat cases and at least 4 000 to spare (measured 20 371 and 4 129); no prompt text was cut.

### Full-run prompt fixes (`full-run-prompt-fixes`)

- **Changed:** where a question is allowed, the generate filter-only line says "build that with no question" and the chat words line says "only in case (3)". The four question-allowed version tables moved to `generate@99` to `@102` and chat `@97` to `@100`; older ids stay in `PromptId`.
- **Added:** a chat turn reads `{"outcome":"clarification","clarification":{...}}` (exactly these two keys) as the plain question.

### Full-run check fixes (`full-run-check-fixes`)

- **Fixed:** `alias_shadows_column` no longer fires for the `id` of a join aliased `<join name>_id` (`manager.id` as `manager_id` in a self-join); near misses still fire.
- **Changed:** the `unknown_key` message for `assumptions` under a widget's `props` says where it goes: `Move "assumptions" out of "props": it is a key of the widget, beside "query" and "layout".`
- **Added (evals):** `result_values` `extraColumns` (only with `anyColumnOrder`; the case lint refuses it alone). `uses_table` no longer judges Filter widgets. Case changes: `aw-top-vendors-by-spend`, `shop-customer-order-totals` (`extraColumns`), `shop-orders-by-city-ambiguous` (option `both`), `ent-chat-add-tickets-by-priority` (alternative 1 no longer requires the selection).

### Readable names in the model (`readable-names-model`)

- **Added:** the prompt tells the model that every title, label, assumption, question and "text" names a column or table in plain words, not by its key (one line in every system message, right after the assumptions line).
- **Changed:** the chat text line names a widget in single quotes only; a column is named in plain words. All eight prompt version tables moved to `generate@91` to `@98` and chat `@89` to `@96`; older ids stay in `PromptId`. The length bounds of the prompt tests moved to 80 % and 82 %. With a question allowed, the chat question example line and words line lose words that another rule already says (the room for the schema: the three shop chat cases are at most 20 300 characters, the simple tier keeps at least 4 200 spare).

### Alias shadow relation key (`alias-shadow-relation-key`)

- **Changed:** the message of `alias_shadows_column` names the right fix when the shadowed column is a relation key (`<stem>_id` with a relation from the table to one whose name starts with the stem, a final y dropped): "This groups by orders.id. For the customer use \"field\": \"customer_id\", or \"table\": \"customers\", \"field\": \"id\"." (the second fix only when that table has an id column). No rename is offered for it; other columns keep the message of the alias shadow guard.

### Provider output limit (`provider-output-limit`)

- **Added:** `OPENAI_COMPAT_MAX_TOKENS` (256 to 131072, unset by default): when set it is the `max_tokens` of every call of the OpenAI-compatible provider, table selection included. Unset, nothing changes (3072, 256 for selection).
- **Added:** `providerCode`: the short `error.code` of a provider's error body (not 401 and 403; `^[a-z0-9_.-]{1,64}$`, never one containing the key) in the failed result, the generate and chat answers and the eval record; the `errorCodes` key becomes `provider_http_error 400 json_validate_failed`. Message, `failed_generation`, headers and URL are not kept.

### Readable names in the UI (`readable-names-ui`)

- **Changed:** `humanField` is the one rule that makes a readable name from a key (camel case split, six acronyms in capitals); `aliasName` and Upload CSV's default Name use it (`OrderLines.csv` is "Order Lines", `api_logs.csv` "API logs"). Added `inSentence` and `readableQueryDetails`.
- **Changed:** the Query tab's details and Period, the inspector's meta line, a line chart's series and the table headers of line and bar charts, and the empty title use readable names ("Count of rows", "Month of Date", "No leads where lead source is Web", "region (customers)"). Keys stay in SQL, Copy SQL and Copy for AI; `queryDetails` and `describeQuery` are unchanged.

### Report dialog prefilled (`report-dialog-prefilled`)

- **Added:** a read-only state of the form select (a focusable `readonly` input, no chevron, no border, `surface-sunken` fill).
- **Changed:** the report dialog opened from the dashboard menu, and Edit report, show their Dashboard read-only; every new report has the Name hint "e.g. Weekly sales summary" and "Create report" stays disabled while Name is empty or only spaces.

### Count unique wording (`count-unique-wording`)

- **Changed:** the data-check line of the prompt says `with "unique" use count, not count_distinct.` (it said "count rows"; a model counted an id marked unique with `count_distinct`). The four data-check prompt families move to `generate` 87 to 90 and chat 85 to 88; older ids stay in `PromptId` and are no longer built.

### Share dialog and source access (`share-ui`)

- **Added:** `GET /dashboards/{id}/grants` and `GET /sources/{id}/grants` mark the caller's own grant (a group grant when the caller is in the group) and `owner` when the caller owns the dashboard with `self: true`; the key is absent otherwise and never in a `POST` answer.
- **Added:** the Share dialog (Share… in the dashboard menu) and the source access dialog (Access… in the source card menu): the mode, the picker for people and groups, levels with their role captions, Remove, Copy link, the restrict confirmation of a source with open dashboards, a restricted mark on dashboard cards and the view-only note in the dashboard header.
- **Added:** design-system `Radio`, `RadioOption`, `Combobox`, `ComboboxMenu`, `ComboboxOption`, `MenuSection`, `MenuMessage`, `LevelSelect`, `GrantRow`, the `share` dialog type, the icons `search`, `user`, `users`, `key-round`, `lock` and `copy`, and `restricted` on `DashboardCard`.
- **Changed:** a tooltip is shown in the top layer, so that it is not covered by a popup.

### Repeated names signal (`repeated-names-signal`)

- **Added:** the eval report counts, in execute mode, the runs where a table or bar chart grouped by a `name` column merged records that share a label (`mergedNames` per case and a `## Merged names` section); counts only, never a check, and no outcome, pass rate or gate changes.

### Provider HTTP status (`provider-http-status`)

- **Added:** a `provider_http_error` carries its HTTP status: `details.status` from the providers, `error.status` (a number) in the failed result and in the generate and chat answers, and `status` in an errored eval run. No body, header or URL is kept.
- **Changed:** the eval report keys a provider HTTP error by code and status (`provider_http_error 429`) in `errorCodes`, `## Failures` and `## Error codes in errored runs`; other codes are unchanged.

### Alias shadow guard (`alias-shadow-guard`)

- **Added:** the issue code `alias_shadows_column`: with `requireReason` (model output), a dimension or a measure with a field whose alias names another column of the table it reads is refused, with the fix in the message (`docs/catalog.md`).

### Join depth and names (`join-depth-and-names`)

- **Changed:** the join lines of the relation families state the depth limit (a chain of at most 3 joins from the base), say that the "one" side is joined even when it is the base table (members per referrer), and call `as` an alias; new prompt ids `generate@79` to `@82` and `chat@77` to `@80` (`docs/model.md`, "Prompt versions"); the four others are unchanged.
- **Changed:** the column line of the join lines says that any column of a joined table, its id too, carries "table" (a bare `id` was read as the base's); the relation families move again, to `generate@83` to `@86` and `chat@81` to `@84` (`docs/model.md`).
- **Changed:** the table selection prompt says once that every name is checked against the catalog and that the answer is given once (`select@3`).
- **Changed:** `aw-units-by-category-too-deep` no longer accepts `failed`; two wrong answers (the four-hop join, and a manager grouped by id with no join) must fail.

### Eval report honesty (`eval-report-honesty`)

- **Changed:** a provider failure in the eval runner (429, timeout, unreachable, ...) is an `error` run, not a model miss: `erroredRuns`, `errorCodes`, and `, <n> errored` on the `Pass rate:` line; `issueCodes` counts misses only.
- **Changed:** `--debug-raw` writes every call of every run, passed runs included.
- **Changed:** `any_of` results name their path (`alternative`, `alternatives`), and each case with an `any_of` has `anyOf` counts over the runs.

### Group by identifier (`group-by-identifier`)

- **Changed:** a table per person or item is grouped by its id with the name beside it (one new line in every system message; charts are left out); the join line says that unmatched base rows stay as one empty group.
- **Changed:** after the measurement the line reads "A table per recorded person or item ... loans per member has member_id and name" (the first example, "cost per patient", is the question of the ASK line); +8 characters, new prompt ids `generate@71` to `@78` and `chat@69` to `@76` (`@63` to `@70`, chat `@61` to `@68`, are no longer built). `shop-relation-name-injection` also accepts the city beside the name.
- **Changed:** first wording: new prompt ids `generate@63` to `@70` and `chat@61` to `@68` (`docs/model.md`, "Prompt versions"); older ids are never built again. The size bounds move from 77 % to 78 % (`generate`, `repair`, `edit`, `edit-repair`) and from 80 % to 81 % (chat).
- **Changed:** eight eval cases also accept the id beside the name, each with a hand-written SQL and a known answer.

### A real-schema eval tier (`real-schema-adventureworks`)

- **Added:** the eval tier `real` with the dataset `adventureworks` (AdventureWorks for PostgreSQL, 89 relations) and 12 `aw-*` cases. The data is not committed: `packages/evals/scripts/adventureworks.mjs` downloads it pinned by sha256 into a throwaway container; offline the cases read `seeds/adventureworks.schema.json`. `pnpm --filter @paneloom/evals test:aw` checks the file and the expected numbers before a release; it is not part of the pull-request CI.

### Catalog top when asked (`catalog-top-when-asked`)

- **Changed:** the model sets a bar chart's `top` only when the request names how many bars (the BarChart usage note, 392 characters; the catalog text is 2 941 characters); new prompt ids `generate@55` to `@62` and `chat@53` to `@60` (`docs/model.md`, "Prompt versions"); older ids are never built again.

### Prompt diet (`prompt-diet`)

- **Changed:** the system prompts of every kind are shorter with the same rules (generate and edit 23 % to 27 %, the chat about 20 % to 26 %; the chat keeps the decision lines of before word for word): repeated rules said once, overlapping lines merged, examples shortened. The prompt budget stays 24 500 characters, so the schema gets more room (the tightest `shop` chat case has about 4 400 characters to spare instead of 460).
- **Changed:** the catalog text sent to the model is more compact (2 922 characters instead of 4 563): no `variants:` line, size and data on one line, enums as `a|b|c`, shorter usage notes, also in `catalog.v2.json`.
- **Changed:** new prompt ids `generate@47` to `@54` and `chat@45` to `@52` (`docs/model.md`, "Prompt versions"); older ids are never built again.

### Filter rule and case fixes (`filter-rule-and-case-fixes`)

- **Changed:** a request that asks for a measure or a widget together with a filter on a column of more than 50 values is built (no Filter, an assumption says why); only a request for nothing but such a filter gets a question. New prompt ids where a question is allowed: `generate@23` to `@26`, `chat@21` to `@24`.
- **Changed:** the prompt budget is 24 500 characters for every kind (it was 24 000).
- **Fixed:** the eval check `assumptions_present` no longer reads the bounds of a percentage scale ("0 to 100") as data; `hd-the-urgent-ones` also accepts a dashboard filtered on priority that says what urgent means, and `crm-direction-average-deal` accepts `higher_is_better`.
- **Added:** the eval case `hd-filter-by-ticket-number`.

### Question and widget rules (`prompt-rules-mixed-value-and-entities`)

- **Changed:** the model asks which kind is meant when a number column mixes kinds of quantity (CPU, memory, disk in one column) and the request names none, and asks instead of letting other rows stand in for a thing the data does not record; a repair does not get these lines.
- **Changed:** the prompt gives the size limits of a question (200 characters, options of 80), says what a view is so that step 2 uses a curated view that holds the request, shows each column once (a delta column shows only the change), and shows a list of records without a period bucket. New prompt ids `generate@15` to `@22` and `chat@13` to `@20` (`docs/model.md`, "Prompt versions").
- **Changed:** the prompt budget is 24 000 characters for every kind (it was 18 000 outside the chat), and the default Ollama context `OLLAMA_NUM_CTX` is 16384 (it was 8192).
- **Changed:** after table selection, the prompt never leaves out a chosen or pinned table while cutting columns can keep it.
- **Added:** the eval cases `chat-average-value-asks` and `crm-won-amount-per-customer`; `infra-average-value-per-host` checks that the options are the kinds.

### Table selection (`table-selection`)

- **Added:** for a source whose schema does not fit one prompt, a first small call chooses the tables (names only, never a value, type or hidden column), with a filter as the fallback; the answer lists the tables considered. Views are preferred. Documented in `docs/model.md` ("Table selection"), `docs/security.md`, `docs/threat-model.md` and `docs/data-sources.md` ("Large databases: give Paneloom views").
- **Added:** the eval harness has three schema tiers, the generated seeds `erp` and `enterprise` (`pnpm --filter @paneloom/evals gen:seeds`), 13 selection cases, the checks `selection_includes` and `selection_via`, `--dataset`, and `selection` and `byTier` in the report.

### Schema quality signals (`schema-quality-signals`)

- **Added:** row counts and data checks (counts and yes or no only, never a value) go to the model with the schema, on by default; admin switch "Send row counts and data checks" in Settings → Data & privacy; cached in memory for 5 minutes, never stored. Documented in `docs/security.md`, `docs/threat-model.md`, `docs/spec.md` and `docs/model.md`.

### Version history list (`version-history-list`, #519)

- **Added:** `Dialog` type `list` (480 px, `role="dialog"`, no footer, focus on Close, Escape and the scrim close it, `DialogBody` at most 372 px high) and `VersionRow` / `VersionGroup` (a row 44 px high with the text, the meta and a fixed 84 px area holding "Current", "Restore" or nothing); stories for both in the light and the dark theme.
- **Changed:** Version history is a `list` dialog with day groups and `VersionRow`s. "Restore" on an older version sends the revert at once (no confirmation), shows "Restoring…", and on failure shows the error `Notice` "Couldn’t restore this version". A holder below `edit` sees no Restore. Rows show "<actor> · HH:mm" ("AI", "You" or the label) and a revert reads "Restored the version from <date>, HH:mm" ("Restored an earlier version" when the list does not say which).

### Version history data (`version-history-data`, #519)

- **Added:** `GET /dashboards/{id}/versions` returns `actor` (`{ you, label }` or `null`, no id, kind or email) and `restoredFrom` (`{ version, createdAt }` for a revert, else `null`) per version.
- **Added:** migration `0019_version_restored.sql` (`dashboard_versions.restored_from` and `restored_from_at`, nullable); a revert writes both. Older versions have neither.

### Dashboard card tilt (`dashboard-card-tilt`)

- **Changed:** the thumbnail of a `DashboardCard` leans toward a mouse pointer by up to 7 degrees and grows 2 %, with a 1.5 px metallic rim that follows the pointer; the text under it stays still and the 2 px lift is gone. No tilt or rim on touch, a pen, keyboard focus or with reduced motion. Based on the Designer's prototype (commit `02ab371`).
- **Changed:** `DashboardCard` and `SourceCard` share one hover: `border-strong` and `shadow-popover`, `focus-ring-canvas` on keyboard focus. A source card takes `shadow-popover` too and never moves.
- **Changed:** the Dashboards grid has `space-7` between columns and `space-8` between rows (the Sources grid keeps `space-6`); both list pages have `space-8` at their sides.

### Rename from the header (`header-rename-pencil`, #554)

- **Added:** a pencil button named "Rename dashboard" at the right of the dashboard title, before the ⋯ button. It is always visible and shown where Rename is (an editor or admin, and `edit` or `manage` on the dashboard). It opens the same title field as the menu's Rename, with all the text selected, and it is hidden while that field is open; on a draft it focuses the draft's title field and sends nothing.
- **Changed:** leaving the title field saves it, as Enter does (an empty or unchanged value saves nothing, Escape cancels). The same applies to Rename on a dashboard card.
- **Changed:** on a nested header the title is cut with an ellipsis on one line at narrow widths, and the pencil and ⋯ buttons stay visible.

### Tabs indicator slides (`tabs-indicator-slide`)

- **Changed:** the selected indicator of `Tabs` is one 2 px `accent-fill` bar for the whole row, not a mark on each tab. It slides to the new tab and takes its width; position and width animate together over `motion-duration-base` with `motion-ease-standard`. A new selection while it moves (repeated arrow keys) retargets from where it is. Width changes that are not a selection (a resize, a late font, a count) apply at once, and nothing animates on first render.
- **Changed:** under `prefers-reduced-motion` the indicator does not slide: it jumps under the new tab and its colour fades over `motion-duration-fast`.
- **Changed:** the `Tabs` story labels its second tab "Edit with AI", so the three tabs have different widths and the slide shows.

### New dashboard is a draft (`new-dashboard-draft`, #541)

- **Changed:** `#/dashboards/new` is a draft held in the page: nothing is stored on open, and a draft is not listed. The first request stores it once (`POST /api/v1/dashboards` on the chosen source with the typed title, "Untitled dashboard" when empty), sends the message to the stored dashboard and replaces the address with `#/dashboards/<id>`. A failed store keeps the draft, the title and the message. New dashboard on a draft keeps it. The send button is disabled from the first send until the store answers.
- **Changed:** the New dashboard buttons send nothing, so they have no busy state or spinner. The `paneloom.chat.source` remembered source is written only when a dashboard is stored or moved, and only orders the source picker.
- **Changed:** a draft has no ⋯ button; its title is an editable field with the placeholder "Untitled dashboard". No source is chosen unless a source card named one or the caller has exactly one source; with none the message box is disabled. An admin with no source gets "Add source" (the Sources page's CSV upload and Connect dialogs). An editor sees "Ask an admin to connect a database or upload a CSV file.".
- **Changed:** the chosen source is a chip in the composer, in place of the "Source: <name>" line.
- **Kept in the tab:** a typed but unsent message and title are kept in this tab's memory (not in browser storage, the URL or the server) for the next draft; the first request clears them, and a reload empties them.
- **Added:** `sendDisabledReason` takes `noSource`: "Choose a source first" comes first; `MessageBox` takes `noSource` and disables its box. Copy pending #523.

### Chat send button disabled look (`chat-send-disabled`)

- **Changed:** the send button of `MessageBox` is filled like a primary `Button` (`surface-inverse`, `icon-inverse` arrow, `surface-inverse-hover` on hover). While the message is empty or whitespace only, or a turn is running, it is `aria-disabled="true"` (focusable, no longer the `disabled` attribute) with a `surface-inverse-disabled` fill and a `text-muted` arrow, a not-allowed cursor, no hover change, no press scale and no icon gesture. The press scale of `Button` and `IconButton` now also skips `aria-disabled`.
- **Changed:** while disabled its tooltip gives the reason instead of "Send": "Type a request" for an empty message, "Waiting for the answer" while a turn is running (`sendDisabledReason`, exported from the design system). The placeholder is unchanged.
- **Added:** story `Chat / Send button` (enabled, hover, focus-visible, disabled, both themes).

### Storybook dark pane (#549)

- **Fixed:** in the side-by-side stories the dark pane now re-resolves the alias colour tokens (`surface-inverse`, `surface-inverse-hover`, `surface-inverse-disabled`, `icon-inverse`), which kept their light values; the disabled primary Button is `#4a4b50` there, as in the app. No token value and no app CSS changes.

### Narrow top bar with the count (`nav-count-badge-narrow`)

- **Changed:** from 640 to 719 px the New dashboard button is the `plus` icon alone, named "New dashboard" (`aria-label` and a Tooltip); from 720 px it has its text. The 640 px breakpoint is unchanged, so the bar with the Alerts count ("99+") no longer makes the page scroll sideways at 640 px.
- **Added:** below 640 px the Menu button shows an attention dot (8 px, `accent-fill`, 2 px `surface-default` ring, `aria-hidden`) when the attention count is above 0, and is named "Menu, <countLabel>" ("Menu, 3 need attention"). With 0, or without the Alerts item, it is "Menu" with no dot.

### Nav count badge (`nav-count-badge`)

- **Added:** `CountBadge` (16 px high, `surface-inverse` with `text-inverse` digits in `caption`; "99+" from 100; nothing at 0; `aria-hidden`).
- **Added:** `NavItem` takes `count` and `countLabel`; `Tabs` takes `count` and `countLabel` on a `TabItem`. The badge sits `space-2` after the label and the name reads "<label>, <countLabel>".
- **Added:** the Alerts nav item and the Alerts page tabs show the number of alerts that are triggered or in error and of reports in error (enabled jobs only), read when the app opens, every 60 s while visible, when visible again, and after a pause, resume, delete or run. Editors and admins only.

### Focus ring in scroll containers (#542)

- **Fixed:** the focus ring of a full-width field in the inspector's Alerts tab (Name, Value, condition, Check every) is no longer clipped at the sides; `.pl-tabs__panel` has a 4 px inline inset, given back by a negative margin so the content width does not change.

### Other bar token (`series-other`)

- **Changed:** the Other bar of `BarChart` uses the new opaque data token `series-other` (light `#84817A`, dark `#767470`, at least 3:1 on `surface-default` and `surface-sunken`) instead of `series-context`, at rest and on hover. `series-context` is unchanged.
- **Tests:** the contrast of both values on both surfaces in both themes is checked against the token exports.

### Node 26 SMTP (`node-26`)

- **Fixed:** SMTP sends no TLS server name when the host is an IP address (Node 26 refuses an IP as a TLS server name); the certificate is checked against the address.

### Add source menu (`review-fixes-3` group 4)

- **Changed:** "Add source" is a menu of three typed items, each with a leading icon: "CSV file" (`file-text`, opens Upload CSV), "PostgreSQL" (`database`) and "MySQL or MariaDB" (`database`, new in the menu). The menu replaces "Upload CSV" and "Connect PostgreSQL" as the two items.
- **Changed:** the Connect dialog opens with the type of the item chosen (PostgreSQL from the first-run button); its "Type" control stays and can change the type inside the dialog.
- **Tests:** the menu order, the icons and the dialog opened on the chosen type are covered by the frontend tests.

### Ghost buttons and icons (`ghost-button-icons`)

- **Added:** `PlugZapIcon` (Lucide `plug-zap`, no gesture) and `RotateCcwIcon` (Lucide `rotate-ccw`, one turn counter-clockwise, the `rotate-ccw` gesture, the reverse of the retry's turn).
- **Changed:** a ghost `Button` always has a leading `icon`; the type requires it. The frontend `Button` `variant="link"` (a ghost button) requires it too.
- **Changed:** Test connection (`plug-zap`), Show all and Show fewer in a data note and in History (`chevron-down`), Reset (`rotate-ccw`), Clear in the filter popover (`x`), Change in the Query tab (`pencil`) and the export's Cancel (`x`) have their icons.

### Menu and button icons (`menu-button-icons`)

- **Added:** `MenuItem` takes an optional `leadingIcon`, a 16 px icon before the label in `icon-muted` (`status-error` in the danger tone), for a menu where each item is a type (Add source). It is off by default, and `icon` is unchanged.
- **Added:** `Button` takes an optional `trailingIcon` after the label, for a button that opens a menu (usually `ChevronDownIcon`), in the colour of the leading icon.
- **Changed:** `Menu trigger="button"` draws a chevron after its label (Add source).
- **Added:** the chevron of a button that opens a menu dips on hover (`chevron` gesture, as the Download arrow); in that button the plus stays still, so the control has one gesture.
- **Fixed:** an open `Menu` is placed from its trigger button, not from the menu's root, so a root stretched by a flex row no longer puts the menu far below the button.
- **Added:** `SOURCE_TYPES` has `mysql` (the database icon, "MySQL"); the tests use the real entry instead of adding and deleting one by hand.

### Alerts review of #448 (`alerts-review-448`)

- **Added:** the alert view carries the read-only boolean `heldByQuietTime` (true while the alert is `triggered` and its trigger was not sent because of the quiet time, and no reminder has gone out since). It is computed from columns that exist: no migration, no write path. The Alerts page shows "Not sent: quiet time" under Last value in `text-muted` while it is true.
- **Changed:** a bar chart shows only the rows that fit its widget's body (`visibleBarCount`), folds the rest into Other or cuts them with a "Top N of M" note, and nothing runs into the widget's padding; the bar row step is 28 px (the bar 16, 12 between bars); a row of a bar chart or a table is one `surface-sunken` band on hover; the Storybook `Frame` includes the gaps between its rows (6x4 is 336 px).
- **Changed:** the line chart tooltip fades in, travels with the crosshair over `fast`, flips side at once and fades out 100 ms after the pointer leaves; each line gets an 8 px point with a 2 px ring at the active point.
- **Changed:** a `Select` keeps the native element, with the browser arrow replaced by a drawn chevron and, where `appearance: base-select` is supported, an open list that looks like the Menu.
- **Changed:** a long dialog of any type keeps its header and footer and scrolls only its body, with a 1 px line above the footer while it scrolls.
- **Changed:** an open `Menu` is in the browser's top layer, so a row's menu is no longer covered by the buttons of the rows below it.
- **Changed:** the Checks column reads "Every hour", "Every 6 hours", "Every day", "Every 15 min"; JobState draws a `triangle-alert` for Triggered and a `circle-alert` for Error; RecipientsField announces "Press Backspace again to remove <address>." and "<address> removed."; the Send test lines say "This address points to a private or blocked network." and "The message is too large to send to this webhook." when the API gives the reason; a paused report's Next is "—" over its pause reason in `text-muted`.

### Sign-out is POST only (`logout-post`)

- **Security:** logout CSRF fixed. `POST /auth/logout` needs the session cookie, its `x-paneloom-csrf` value and an `Origin` that is absent or `PUBLIC_URL`; a refused request clears nothing (`403` `csrf`). `GET /auth/logout` is removed (`404`), so no other site can sign a person out.
- **Changed:** the `no_access` answer carries `csrf` for a cookie session, so a person with no role can sign out. The No access "Sign out" is a button, and the app signs out with `POST /auth/logout` and then loads `/`.

### Icon gestures, second set (design system)

- **Added:** hover and focus gestures on `BellIcon` (swings from its top), the new `BellRingIcon` (bell and clapper swing, the waves stay), `PinIcon` (presses down), `UndoIcon` (tilts back), `PlusIcon` (a quarter turn), `SendIcon` (flies up-right and back), `PanelCloseIcon` (arrow and divider nudge left), and on the icons of `CopyButton` (the front sheet peels off), `ShowQuery` (the brackets spread), the WidgetShell retry (one turn) and the query tab's Download (the arrow drops). Still under reduced motion; none on devices without hover.
- **Added:** `morph` on `SparklesIcon` and `PanelCloseIcon` (`MorphIconProps`): after the first collapse or expand of `ChatPanel`, the icon that appears grows in (0.6 → 1 with a slight turn, `base`, `enter`); a fade under reduced motion; at rest on load.
- **Changed:** `AlertBell` shows `bell-ring` when `state="triggered"`, so a fired alert differs by shape as well as colour.

### Token export 2026-11-20 (`display`, `size-control-l`, `motion-duration-hover`)

- **Added:** the designer's export of 20 November, for the sign-in page and the hover decision: typography `display` (Geist Medium 44/52, -2 %), dimension `size-control-l` (40 px) and motion `motion-duration-hover` (260 ms; hover on every control, focus and press stay `fast`). Nothing else changed since the export of 18 November.
- **Changed:** hover in and out moves from `motion-duration-fast` to `motion-duration-hover` (curve `motion-ease-standard`) on every control and on the cards (`motion.css`, `alerts.css`, `app-nav.css`, `cards.css`, `form.css`); focus, press and selection stay on `fast` (the focus ring, the pressed transform, a selected tab, day or option, a field's border on focus, a card thumbnail's ring): a transition runs with the values of the state it goes to, so the rules for those states set `fast` in `motion.css`. The sign-in headline uses the new `pl-t-display` class in place of `page-title`.
- **Removed:** the interim fallbacks: `size="l"` on `Button` and `PasswordField` reads `var(--size-control-l)` with no `size-control-m` fallback, and the name is gone from `NAMED_FALLBACKS` in the design-system tests.

### Sign in page (`sign-in-page`, frontend and design system)

- **Added:** the designer's Sign in screen: a dark canvas with generated threads and the headline, a card with the form, the compact view below 840 px, the entrance motion, the success transition and reduced motion; the No access screen on the same card; the notices from `?notice=` (`session_ended`, `oidc_failed`).
- **Added:** the design-system `Logo` (`type="full" | "mark"`), `size="l"` on `Button` and `PasswordField` (40 px, `size-control-l`), autofill painted `surface-default`, `LoaderCircleIcon`, `aria-pressed` and a cross-fade on the eye button.
- **Changed:** the top bar shows the `Logo` in place of the static P and the text "Paneloom"; "The server could not be reached. Try again in a moment."; "Ask an admin to give you access."

### Tabs row and indicator (`tabs-row-indicator`)

- **Changed:** `Tabs` draws one row: tabs with `space-3` padding, 40 px high and no gap between them, over a single 1 px `border-default` line. The selected tab has a 2 px `accent-fill` indicator over that line, the full width of the tab; hover fills `surface-sunken`; the label is `text-muted`, `text-default` when selected or hovered. Corners are square; only keyboard focus rounds the tab to `radius-control` with the ring. Behaviour, keyboard and ARIA are unchanged.

### OIDC failures lead to the sign-in screen (`sign-in-page`, group 4)

- **Changed:** every refused `GET /auth/callback` (a missing or wrong `state`, no login cookie, no `code`, the provider's `error`, a code or an ID token the issuer or the checks refuse) answers `302` to `/?notice=oidc_failed` with an empty body, the login cookie cleared and no session cookie, instead of a `400` or `401` HTML page. No part of the request or of the provider's answer is echoed in the address, the body or the log.

### Share effective level corrections (`share-effective-level-corrections`)

- **Added:** every grant of dashboards and sources carries `limit` beside `effectiveLevel` when they differ: `role` (the role lowers the level), `unknown_role` (no stored role, `effectiveLevel` null) or `inactive` (a revoked, expired or unknown token, or a person not in `people`). Absent otherwise, and never on a group.
- **Added:** `GET /api/v1/dashboards/{id}/grants` carries `owner` (principal, stored `role`, `effectiveLevel` and `limit`), `null` when the dashboard has no owner. The owner's `effectiveLevel` is the level the owner has on the dashboard, by the same rule as a request: `manage` for an editor or admin, and for a viewer `view` on an open dashboard and `null` on a restricted one. The owner's groups are not stored, so a group grant to a viewer owner is not counted in `owner.effectiveLevel`: it can read lower than the owner's request, never higher. An owner who is a person not in `people` has an empty `label`.

### Designer texts of 19 November (`designer-texts-2026-11-19`)

- **Changed:** a person who cannot send in Ask AI (a viewer) reads "You can view this conversation but can’t send messages." instead of "Your role can read this conversation but not write to it."
- **Changed:** the admin’s empty Sources page and empty Dashboards page with no source read "Upload a CSV or connect a database. Paneloom only reads it: nothing is changed in your database." instead of naming PostgreSQL.

### Share effective level (`share-effective-level`)

- **Added:** every grant of `GET` and `POST /api/v1/dashboards/{id}/grants` and `/api/v1/sources/{id}/grants` carries `effectiveLevel` beside `level`: the level after the role ceiling, the same rule as a request (a `viewer` holding `edit` shows `view`); `null` when the grant gives nothing; a group's equals its `level`.
- **Added:** `people` stores the role of the last sign-in (migration `0018_people_role.sql`, `people.role text NULL`); `GET /api/v1/people` answers `role` (`viewer`, `editor`, `admin` or `null`). A person recorded before the migration shows `null` until they sign in again. The role in `people` is the one of the person's last sign-in, so a role changed at the provider (a demotion included) shows after their next sign-in.

### Connect MySQL or MariaDB in the app (`mysql-adapter` 3.5 to 3.7, `designer-review-4` 2.6)

- **Added:** the Connect dialog starts with the "Type" control ("PostgreSQL", "MySQL or MariaDB"). With MySQL or MariaDB the title is "Connect MySQL or MariaDB", the Port field holds 3306 until a port is typed, there is no Schema field and the request carries `type: "mysql"`; the fields, the SSL mode, the CA certificate, the reasons and the Test connection Notice are the same. A source card and the Query tab name the engine ("MySQL", "MariaDB") from the source's `flavor`.
- **Added:** `POST /api/v1/sources/test` answers `capabilities: { estimate: false }` beside `ok` and `tables` when the cost guard is on and the adapter of the type cannot estimate (the rule of the source view; the MySQL adapter estimates today, so no current type gets it), so the Test connection Notice shows "The query cost guard is not available for this source."
- **Documented:** the Connect dialog's type in `docs/ui.md`; the MySQL and MariaDB session settings and pool in `docs/data-sources.md`; the test answer's `capabilities` in `docs/api.md`.

### Hidden columns are an admin's (`settings-redact-role`)

- **Changed:** `GET /api/v1/settings` and the `PUT` answer carry `redactColumns` for an `admin` only; for an `editor` or a `viewer` (also an API token of that role) the key is absent. The columns stay hidden for everyone as before.
- **Changed:** Settings -> Data & privacy shows a non-admin only "Where your data goes"; the read-only "Your settings" section with the hidden-column list is gone.
- **Added:** `settings-redact-role.integration.test.ts` in `packages/backend/test`.

### Designer review 5 (`designer-review-5`)

- **Added:** `WidgetShell` `peek`: while the pointer or keyboard focus is in a chat summary row about a widget, that widget shows a 2 px `border-strong` border (the class `pl-shell--peek`, an inset shadow over the 1 px border, so its size does not change). `selected` wins over it and it wins over hover. Stories `WidgetShell / Peek` and `WidgetShell / Ladder`.
- **Changed:** a hovered or focused summary row no longer holds the `accent-wash`; the wash is only for a widget changed through the chat (`useHighlight` lost its `held` parameter).
- **Changed:** the empty Dashboards page of an editor with no source has the `database` tile; the empty Sources page of a person who is not an admin has the `database` tile and no animated P (the admin's first run is unchanged). `EmptyState` stories `Dashboards no data`, `Dashboards viewer` and `Sources no access` replace `NoSourceAndNoRole` and `WithoutIcon`.
- **Changed:** the design system's relative-time examples read "just now" ("Updated just now").
- **Added:** layout checks for the 28 px account control with its 24 px circle, the `text-muted` summary action word and the three role-only empty pages.

### Read-only fields for the alert screens (`alerts-ui` group 2)

- **Added:** the alert view has `failedChecks`, `dashboardTitle` and `widget { title, component, display }`; the report view has `dashboardTitle`, `cards` and `lastRun` (the newest scheduled run with its card counts and `skipReason`); a webhook destination has `usedBy { alerts, reports }`, counted over the jobs the caller can see at `edit`; `409 webhook_in_use` also names its `jobs` (`id`, `kind`, `name`); `GET` and `PUT /settings` carry `jobs` (what the server can send) for editors and admins. All are read from the store: no new route, no write, no migration, no source statement.
- **Documented:** `disabledReason` `invalid_schedule` and the reset on `measure` and `point` in `docs/api.md` and the OpenAPI summaries (the code already did both).

### Model calls are spaced from the real start

- **Fixed:** with `OPENAI_COMPAT_MIN_INTERVAL_MS` or `ANTHROPIC_MIN_INTERVAL_MS`, the next call waited from the earlier call's turn, not from the moment it was sent, so a slow start (load) or an early timer could shrink the gap below the interval. Both providers now use one monotonic spacer that re-checks the clock after each timer. `spacing.test.ts` forces a timer 1 ms early and a lagging first start.

### Copy for AI leaves out every hidden column (security fix)

- **Fixed:** the schema lines of Copy for AI (`forAi` and `parts.schema`) listed a column hidden by the default pattern (for example `password_hash`) on PostgreSQL and MySQL; only columns named in `redactColumns` were left out. They now use the one hidden-column rule of `@paneloom/data` (the `redacted` flag of introspection, the Settings list, the default pattern). No hidden column name is in any part.
- **Added:** `copy-hidden.test.ts` and `copy-hidden.integration.test.ts` in `packages/backend/test`.

### Corrections to per-resource-access (`per-resource-access-corrections-5`)

- **Changed:** moving a dashboard to another source deletes its chat in the same transaction and writes an `access` audit entry ("Cleared the chat of dashboard <title> (source changed)"). A save on the same source keeps the chat; versions are unchanged.

### Per-resource access, tests and docs (`per-resource-access` 1g)

- **Added:** `packages/backend/test/resource-access.integration.test.ts`: the IDOR table over the Fastify route table (a new route with an `:id` fails it until it has a row), the order-of-checks oracle, escalation, a stale grant, the token principal, and the static token and admin seeing everything. No code changed.
- **Documented:** per-resource access in `docs/security.md` (roles are the ceiling; `open` and `restricted`; who may grant; stale sessions; the job rule), `docs/threat-model.md` (a row per threat, each naming its tests, and the gaps), `docs/operations.md` (the migration and how to check it, the denied metric and the log line) and `docs/upgrade.md` (everything stays `open`; the steps to restrict), `docs/ui.md` (no sharing screen yet).

### Spec text corrections (`spec-text-corrections`)

- **Changed:** the pressed export button reads "Preparing…" (the ellipsis character). The specs of the CSV upload, the Connect type control and the sources list are corrected (no Key field, "Type", engine in the meta line); no other code changed.

### Corrections to review-fixes-3 (`review-fixes-3-corrections`)

- **Changed:** the first-run Sources page shows only the animated P (the design-system `EmptyState` `icon` is now optional), with two buttons side by side: "Connect database" (PostgreSQL) and "Upload CSV file". An editor who is not an admin sees "No data yet" on an empty Dashboards page with no source, with no button.
- **Changed:** a time under a minute reads "just now" ("Updated just now"). The accessible name of Show query is "Show query for <title>"; its tooltip stays "Show query".
- **Changed:** "Copy SQL" in the Query tab is a ghost button with the copy icon. The SQL never breaks inside an identifier: a long line scrolls sideways with an edge shadow, in a focusable region named "Query text".

### Release pipeline, deploy guide and release labels in the image check (`release-images`)

- **Added:** `.github/workflows/release.yaml`, started by a `v*` tag or by hand (a dry run by default). It builds `linux/amd64` and `linux/arm64` once into a registry on the runner, runs hadolint, Trivy, the SPDX check, `scripts/check-image.sh` and `scripts/smoke-image.sh` on both platforms, and only then promotes that digest to `ghcr.io/sotream/paneloom`, signs it keyless with cosign, attaches the SBOM and provenance attestations, verifies them, moves `X.Y` and `latest` where they apply and creates the GitHub release. `scripts/release-preflight.sh` (tested offline) checks the tag, that it is on `main`, the changelog section, and that no placeholder digest is left. It has never run: nothing is published and the repository is private.
- **Added:** `docs/deploy-guide.md` (build, push, pull, verify, PostgreSQL, Kubernetes and EKS, ECS on Fargate, Compose), linked from `deploy/README.md`, `docs/README.md` and `docs/install.md`; the section "After the first release" in `docs/release-checklist.md`; a section in `docs/ci-gates.md`.
- **Changed:** `scripts/check-image.sh` takes `EXPECT_VERSION`, `EXPECT_REVISION` and `EXPECT_CREATED` (all three or none) for a release image; with none set it checks the same defaults as before.

### Design system: review-fixes-3, part B (`review-fixes-3`)

- **Design system:** Ask AI panel sizes (message text `body`, steps `label`, log padding 16, summary row `6px 10px`); `FileDrop` error is one `role="alert"` line under the field and the status region no longer repeats it; `WidgetShell` Show query is icon-only at every width; `CopyButton` takes `variant` `"ghost"`.

### SMTP_TIMEOUT is one deadline for the whole attempt (`alerts-and-reports-corrections-4`)

- **Fixed:** the deadline of an email attempt now starts before the host name is looked up, and the connection, greeting and socket timeouts get only what is left of it. Before, a slow lookup plus a silent server could take up to twice `SMTP_TIMEOUT`. On expiry the class is `timeout`, as before.
- **Docs:** the text now says a host that does not resolve (`ENOTFOUND`, `EAI_AGAIN`) is class `network`, not final, and retried; the code already did this, and a test now pins it.

### The mixed-quantities filter rule was dropped (`prompt-filter-mixed-metrics-superseded`)

- **Docs:** the rule of `prompt-filter-mixed-metrics` did not improve the five `infra-*` cases without category values (0/25 before and after) and cost a case on the default set (75/75 to 73/75), so it is not in `main` (#358 closed). The record is `docs/eval-runs/prompt-filter-mixed-metrics.md`; no prompt version changed.

### An abort while waiting for a MySQL session; a never-ready test service is killed (`mysql-adapter`, Cancel)

- **Fixed:** on MySQL and MariaDB an abort that arrives while the pool is still waiting for a session (for a free slot or for the handshake) now rejects `cancelled` at once. Before, the run waited for the session and ended at `timeoutMs`. A session that arrives after the abort is destroyed, never used and never returned to the pool.
- **Fixed (tests):** `startService` in the backend test harness kills the service it spawned, and closes its fake model server, when the service does not become ready, so a failed start leaves no process behind.

### An abort before the query is on the wire (`mysql-adapter`, Cancel)

- **Fixed:** on MySQL and MariaDB an abort that arrives while the session setup statements or `START TRANSACTION READ ONLY` are still pending was not honoured: a `KILL QUERY` cannot stop a statement the server has not received, so the run ended at `timeoutMs` as `timeout`. The adapter now destroys that connection itself, never returns it to the pool (its slot is freed and the next query gets a fresh session with the session statements and the read-only transaction as always) and rejects `cancelled` at once. A running query is still stopped with `KILL QUERY`. The tester's tests for both cases, on the three servers, are plain tests now (they were `it.fails`).

### FK joins: what is on, the switch and the advice, and the closing docs (`fk-joins`, group 11)

- **Added (summary of groups 1 to 7 and 9):** a widget query may join tables along the foreign keys that the source's database declares and the service's role can read (PostgreSQL, MySQL and MariaDB). Joins are on wherever such foreign keys exist; a source with none, and a CSV source, have none. `QUERY_MAX_JOINS=0` turns them off (the default is in `docs/configuration.md`). A run that the cost guard refuses, or that reads a table in full, may carry `hints`: the index advice and the suggested `CREATE INDEX` or `CREATE VIEW` text are advice only, and the service never runs them. The Query tab section that shows them (group 8) is not built yet.
- **Docs:** `docs/threat-model.md` (five rows, the relation graph as an asset, the note on relation names in "Not covered"), `docs/security.md` ("Joins follow foreign keys and nothing else"), `docs/support.md` (which sources can join). The record of the billed eval is under `docs/eval-runs/fk-joins/`.

### Two findings of the fk-joins eval: the shop seed's `regions.market` and the chain rule (`fk-joins-corrections-5`)

The billed run of the 15 join cases passed 65 of 75 runs (86.7%); two cases were below 3 of 5, and a diagnostic with the raw answers found one cause each.

- **Fixed:** the shop seed's `regions.name` is now `regions.market`. This was a bug of the case, found by measurement, not a failure of the model: a column named `name` matches the personal-data pattern, so the model was given no category values for it and could not know that "EU" exists (`shop-eu-revenue-filter`, 0 of 5: it asked, or filtered on `country = 'Germany'`). The seed, `seedSchemas.shop`, `seedCategoryValues.shop` (`regions.market` is listed), the three scripted answers and the checks of `shop-revenue-by-region` and `shop-eu-revenue-filter` follow; no number of any case changes. The integration test now checks that `market` is not hidden and that its values are listed.
- **Changed:** the join prompts have one more rule, on chains: a join may reach a table through a table that is already joined, listed in any order, with a library example (loans, copies, books). The measured model said that `shop-segment-category-matrix` "cannot be joined in one query" and split it into two widgets (2 of 5). The ids are now `generate@8`, `repair@8`, `edit@8`, `edit-repair@8`, `chat@6` and `chat-repair@6`; the prompts of a source with no relation (`generate@6`, `chat@4` and the others) are byte for byte unchanged. The `eval-gate` check fails on this change by design (a prompt change needs before and after reports); the lead runs the 15 cases once after it merges.
- **Docs:** `docs/model.md` ("Joins: the join prompts", "Running the evals").

### MySQL and MariaDB: CI, support and the audit of the change (`mysql-adapter`, groups 4 and 5)

- **Changed (CI):** the `integration` job has MySQL 8.4 and MariaDB 11.8 service containers (the digests of `packages/data/test/images/compose.yaml`) and `MYSQL_TEST_URL` and `MARIADB_TEST_URL`; with `CI` set `pnpm --filter @paneloom/data test:integration` starts MySQL 8.4, MariaDB 11.8 and MariaDB 10.11 itself, and a MySQL suite with no server fails instead of skipping. Dependabot watches the compose file. The workflow is still started by hand.
- **Added:** `docs/support.md` names the tested MySQL and MariaDB versions (MySQL 8.0 reached end of life and is not supported); a test keeps the support page, the compose file, the CI file and Dependabot in agreement. The Sources page shows "The query cost guard is not available for this source." on a source whose view has `capabilities.estimate: false`. The docs gain the MySQL read-only account SQL and say that `QUERY_MAX_COST` does not apply to MariaDB.

### FK joins, group 5: the join prompts (`fk-joins`)

- **Added:** a source whose schema lists at least one foreign-key relation the model may use gets the prompt versions `generate@7`, `repair@7`, `edit@7`, `edit-repair@7`, `chat@5` and `chat-repair@5` (`joinPromptVersions`): a `relations` list in the schema block (`from` and `to`, and `via` only where two relations join the same pair and every name is plain), at most 60, cut with the tables, and join rules in the shared rules (the table that holds the key is the base; never a condition; `via` and `as`; a column of a joined table carries `table`; one library example). A constraint name that is not a plain word is never sent. Every other source (no foreign keys, a CSV source, `QUERY_MAX_JOINS=0`) keeps `generate@6` and `chat@4` byte for byte, which `packages/model/test/join-prompt.test.ts` pins with hashes recorded before the change.
- **Added:** `"table": null`, `"joins": []` and `"joins": null` in a model's answer are read as absent, in generate, edit and chat.
- **Docs:** `docs/model.md` ("Joins: the join prompts"). The billed measurement of the 15 join cases is a separate step (`openspec/changes/fk-joins/tasks.md`, section 10).

### FK joins, group 6: the shop seed and the join cases (`fk-joins`)

- **Added:** the eval dataset `shop` (`packages/evals/seeds/shop.sql`, schema `eval_shop`): twelve tables with named foreign keys, messy on purpose, and a hidden `orders.card_id`; fifteen cases with scripted answers (`shop-*` and `chat-join-*`), so the offline run is now 89 cases. Three checks, `uses_join`, `not_uses_join` and `join_via`, and an optional `table` on `uses_column`, `not_uses_column`, `filter_on` and `added_groups_by`; a check that names an unknown table is an `invalid_case`. The runner introspects with relations. The three older seeds and their 74 cases are unchanged.
- **Docs:** `docs/model.md` ("Running the evals"). No model is run here: the billed measurement is the lead's step (`openspec/changes/fk-joins/tasks.md`, section 10).

### The Sources page counts dashboards on the server (`app-shell-corrections-2`)

- **Fixed:** "Used in <n> dashboards" was counted in the browser from the first 200 dashboards, so a source with more showed a wrong number. `GET /api/v1/sources` now answers `dashboardCount` per source (one `GROUP BY source_id` query), and the page uses it and no longer requests the dashboards list.

### App shell, group 7: the Sources page (`app-shell`)

- **Changed:** the Sources page is a grid of the design system's `SourceCard`s in the Dashboards page's grid: the type tile (from the one type map `SOURCE_TYPES`, one entry per type) replaces the "CSV" badge, the card is one link ("View data of <name>"; the separate "View data" link is gone), two meta lines ("CSV · 3,808 rows · 15 columns · UAH" or "PostgreSQL · USD", then "Uploaded 2 h ago · Used in 2 dashboards", counted in the browser from the dashboards list; "Connected" for a database, "Not used yet" for none). An admin's "⋯" menu holds Currency, Replace file (CSV), a divider and Delete source. **Currency** is now a dialog ("Currency of <name>", the same select, Save and Cancel, one `PATCH`; a failed save keeps the old value and the dialog open); the select in the row is gone. The page has one action for an admin while there is a source, **Add source**, a menu with Upload CSV and Connect PostgreSQL (the two page buttons are gone); with no source the empty state "Add your data" has the two buttons, below the animated P. A just-added source's card takes the wash and focus; **Create dashboard** is a small secondary button on the card (the row link of review-fixes-2, moved) with the same stored choice and in-flight state, and adding a source still does not navigate.

### App shell, group 6: the Dashboards page (`app-shell`)

- **Changed:** the Dashboards page is a grid of the design system's `DashboardCard`s: the thumbnail with no frame around it, the title and the "⋯" in one row, one meta line ("Shop orders · 4 widgets · Updated 1 h ago", "No widgets yet" for an empty dashboard, which has the dashed thumbnail). Hover lifts the thumbnail, keyboard focus rings it. The "⋯" menu, Rename in place (now in the name row), Duplicate, Copy link and Delete are the same. The empty page is an `EmptyState`: "Build your first dashboard" with New dashboard, "Add your data" with a button to Sources when there is no source, and for a viewer "No dashboards yet" / "Ask an editor to create one." with no button. The `.dcard` rules are gone from the app's stylesheet. New dashboard keeps the in-flight behaviour.

### Fixed

- **Going back to the page you are leaving, within about 80 ms of leaving it** (browser back, a click on its own link, or a quick series of links that ends on the first page), left that page invisible (`data-phase="exit"` with no timer to end it) and without focus on its heading. The latest navigation now wins: `RouteView` ends the exit, mounts the page again and enters it, and its heading takes focus. A change of the address that is undone before the page is drawn (back right after a click) reloads the page and gives its heading focus, as a click on its own link does. The tester's seven `it.fails` in `tester-nav-race.integration.test.ts` are plain tests, and `page-transition.test.tsx` covers it with fake timers.

### Alerts and reports: documents, operations, deploy and corrections (`alerts-and-reports`, PR 7)

- **Alerts and reports, as a whole (PRs 2 to 7):** a scheduler in every replica (a lease per job, the store's clock), alerts on a `KpiCard` or a `LineChart` with `ok`, `triggered` and `error` states, reports of `KpiCard`s on a calendar in an IANA time zone, SMTP email and signed HTTPS webhooks, an outbox that sends at least once, and the routes `/api/v1/alerts`, `/reports` and `/webhooks`. No UI yet.
- **Migration:** `0016_alerts_reports.sql` is additive (five new tables and the `audit.kind` check, which briefly locks `audit`), so replicas of the previous version keep running during a rolling update (`docs/upgrade.md`).
- **Dependency:** `nodemailer` 10.5.0, exact pin, no install script, with file and URL access off.
- **Variables (all optional):** `SCHEDULER_ENABLED`, `SCHEDULER_CONCURRENCY`, `JOBS_MAX`, `JOBS_MIN_PERIOD`, `JOBS_MISFIRE_GRACE`, `SMTP_*`, `WEBHOOK_ALLOWED_HOSTS`, `WEBHOOK_ALLOWED_NETWORKS`, `WEBHOOK_TIMEOUT`, `NOTIFY_EMAIL_PER_HOUR`, `NOTIFY_EMAIL_PER_RECIPIENT_DAY`, `NOTIFY_WEBHOOK_PER_HOUR`, `RATE_LIMIT_JOB_ACTIONS` (`docs/configuration.md`). Set `SOURCE_QUERY_BUDGET` before you create alerts.
- **Docs:** `docs/api.md` (the routes, bodies, errors, the `429` list), `docs/security.md` ("What alerts, reports and webhooks send": what a notice holds, the roles decision, the webhook controls, at-least-once), `docs/operations.md` ("Jobs": the lease and the takeover time, the send limits, shutdown, rotating secrets; the series, two alert rules with runbook entries), `docs/threat-model.md` (nine rows, two boundaries, four gaps), `docs/support.md`, `docs/upgrade.md`.
- **Deploy:** the rules `PaneloomSchedulerLate` and `PaneloomNotificationsFailing` (`promtool check rules` passes), a commented egress example in `deploy/k8s/networkpolicy.yaml`, and a note on the optional variables in `deploy/README.md`; the Compose, Kubernetes and ECS examples are otherwise unchanged.
- **Corrections** (`alerts-and-reports-corrections-2`, added): `measure` and `point` are keys of an alert in the API text; a `WEBHOOK_ALLOWED_NETWORKS` entry that holds a metadata address (`fc00::/7`, `fd00::/8`) is a configuration error, as the code already had it, and the tester's `it.fails` for it is a plain test.
- **Tests:** a test send through the API to a local https server (the destination test sends `type: "test"`; the alert test sends a `[Test]` email subject and a webhook body with `test: true`), the `RATE_LIMIT_JOB_ACTIONS` window reset with a test clock, and the CSRF value on the job write routes of a cookie session. `ApiDeps` gains an optional `senders` seam for tests (unset in the service).

### The jobs API: webhooks, alerts, reports, run and test (`alerts-and-reports`, PR 6)

- **New routes under `/api/v1`:** `alerts`, `reports` (list, create, get, patch, delete, `run`, `test`, `runs`) and `webhooks` (list, create, get, patch, delete, `rotate`, `test`), in the OpenAPI document and the permission table (editors read destinations and manage jobs; admins manage and test destinations; a viewer has no row). No UI yet.
- **Destinations:** the URL is checked against `WEBHOOK_ALLOWED_HOSTS` at save (`422 webhook_blocked` with `reason`) and again at every send, sealed with `SECRET_KEY` and the row id; the secret `whsec_...` is shown once at create and at `rotate`, the previous one signs for 24 hours (then is removed from the store). A destination a job uses is `409 webhook_in_use`. No response, audit entry or log holds a URL or a secret.
- **Alerts and reports:** the bodies and `issues` paths of `specs/jobs-api`, `not_alertable`, `not_reportable`, `channel_unavailable`, `recipient_not_allowed`, `409 jobs_limit`; `nextRunAt` from the store's clock; a changed widget, condition, measure or point resets an alert to `ok` without a notice. Lists use `limit`, `offset` and `next` like the other lists (the spec's `before` is not used). The run history keeps the last 100 runs per job; the writer of a run prunes the older ones.
- **A PATCH is fenced against a running fire:** it empties the lease under the row lock, so the fire's commit (fenced on `lease_owner`) is refused and cannot write its old `next_run_at` or state over the change; the slot, still due, is worked again from the start.
- **Run now and test send:** a dry run through the same code and `executeWidget` changes no state and records a `manual` run; a test sends a `[Test]` notice once to every channel and answers a result per channel (a recipient with no address). A `429` of the run slots or the source budget passes through. `RATE_LIMIT_JOB_ACTIONS` is one window per actor, taken in the `onRequest` hook before the body is read.
- **Deleting:** the audit entry of a dashboard delete says how many alerts and reports went with it.
- **Fixed:** a `WEBHOOK_ALLOWED_HOSTS` entry with one trailing dot (`hooks.example.test.`) was refused; it is lower-cased and one trailing dot is removed, as the spec says (two dots, or a dot alone, are still refused). The tester's `it.fails` test is a plain test.

### App shell, group 8: the Ask AI panel's drawn states (`app-shell`)

- **Changed:** the Ask AI panel as the designer drew it: the header is 48 px with `space-4` before the title and `space-3` after the button; the composer has `space-4` around it and `space-3` above; the box is 72 px high when empty, its placeholder is `text-subtle` and its text `body` (13/20, it was `data` 12); under it two lines in `label`, "Source: <name>" and "Visible to everyone with access to this dashboard." (the sentence replaces "Your request is kept with the dashboard and is visible to everyone who can open it."); the unread dot is centred on the strip button's top right corner. `MessageBox` takes `source` for the first line, `caption` is the second.
- **Changed:** the empty panel has the heading "Describe the dashboard you want" (`heading`) and one line of `body` / `text-muted`; "Data source" and the select moved from the log area into the composer, above the box, and the "Source:" line is not drawn while the select is there. The suggestions stay in the panel under the line. The select is still shown only while the dashboard has no widget and is not source-locked.

### App shell, group 5: the bar and the page header on the screens (`app-shell`)

- **Changed:** the top bar is the design system's `AppNav` (the static P and "Paneloom" in `title`, the two links as `NavItem`s with the one moving line, New dashboard, the theme toggle, and the account control as an avatar button named "Account menu" whose tooltip is the name); under 640 px the links and actions are still in a panel behind a "Menu" button. Every page starts with `PageHeader` (`page-title`); the dashboard page and View data use the nested header (the link back with a chevron, the title, the "⋯" only when the page has actions, the row of facts: View data shows "CSV · 3,808 rows · 15 columns · UAH" or "PostgreSQL · USD"). The Dashboards and Sources pages are the 1200 px page (centred, `space-6` at the sides, `space-7` above); the canvas has `space-6` around it, so the inspector sits beside it from a window of 1388 px with the Ask AI panel open and 1096 px with it collapsed (was 1372 and 1080: the page padding grew from 16 to 24 px a side; the rule, a canvas of at least 600 px, is the same). The cards and rows of the two list pages are unchanged until groups 6 and 7.

### App shell, the allowed strings of the built files (`app-shell-corrections`)

- **Changed:** the spec of the built files lists exactly the strings allowed in the bundle (the SVG, XLink, MathML and XML namespace constants, the `react.dev/errors/` base and the `c2pa` name); the tester's strict test of the old text is removed. Two timing tests (`repair prompt cost`, the page transition) no longer fail under load.

### A disabled Undo says why

- **Fixed:** in the widget inspector's History, after a press turned Undo disabled, "Nothing to undo." did not show on hover or keyboard focus (the tooltip kept its "pointer pressed" state). The tooltip now starts fresh and a focused Undo keeps its focus.
- **Fixed:** the Access tokens list showed Created, Last used and Revoked as "11/18/2026, 12:30:54 PM"; they now read "18 Nov 2026" like Expires.

### App shell, the design-system components (`app-shell`, groups 2 to 4)

- **Not wired into the screens yet** (groups 5 to 8): `@paneloom/design-system` gets `NavItem`, `AppNav` (with `AccountButton`, a `Menu` with `trigger="avatar"`), `PageHeader`, `EmptyState`, `DashboardCard` and `SourceCard` (with the one map of source types, `SOURCE_TYPES`), the `.pl-card-grid` class, the icons `PlusIcon`, `DatabaseIcon` and `LayoutGridIcon`, and the text classes `.pl-t-page-title` and `.pl-t-heading`. The measures no token carries are named in `app-shell.css`; the 1200 page is the exported `--layout-max-page`.
- **`LayoutThumbnail` is redrawn** as the designer's schematic (16:10, a glyph per widget type, the dashed `empty` variant); its geometry is the pure `thumbnailCells`, pinned by a test of her five examples. The Dashboards page still uses it through the old card and now shows the new drawing.
- Stories in both themes for every state, axe and layout checks of the stories, `docs/design-system.md`.

### The designer's build review, decided items (`review-fixes-2`)

- **Fixed:** a double click on New dashboard made two "Untitled dashboard"s. From the click until the dashboard is on screen the button (the top bar's, the empty Dashboards page's, a source row's) is a disabled button with a spinner. Creating only after the first chat message is not done.
- **New:** `PUT /api/v1/dashboards/{id}` takes an optional `sourceId`: a dashboard that has never had a widget (no version of it holds one) moves to another source, in the transaction of the new version; after that, `409 source_locked`. The Ask AI source select is now on every empty dashboard (it was only on the visit that created it) and moves the same dashboard instead of deleting it and creating another.
- **Changed:** the suggestions of an empty dashboard come from the numeric columns ("Mrr per month", "Churned accounts by plan"); a request that counts rows is offered only for a table with no numeric column. Built in code, no prompt change.
- **New:** a "Create dashboard" button on each source row (editors and admins); the app does not navigate after a source is added.
- **Changed:** the Edit tab of the inspector shows Settings first, then History collapsed to its latest 5 rows with "Show all (N)".
- **New:** `GET /api/v1/dashboards/{id}` answers `sourceLocked` (true once any version has held a widget, the same helper as the `409 source_locked` check); the Ask AI source select shows only while it is false.
- **Changed:** the inspector sits beside the canvas from a canvas of 600 px (was 960): a window of 1372 px with the Ask AI panel open, 1080 px with it collapsed; narrower it floats as before. The selected widget is scrolled into view once the grid has settled.
- **Fixed:** a KPI value is never cut with an ellipsis: under a card width of 260 px it takes the `kpi-m` size (a container query on the card, the sparkline stays) and, if it still does not fit, its short text ("$184.3K") shows with the full value as the tooltip. New `KpiCard` prop `shortValue`.
- **Changed:** the inspector's section titles use the `heading` text style; the dialog widths and the notice edge read the export's `size-dialog`, `size-dialog-form` and `border-width-emphasis`.

### Alerts, reports and the outbox delivery worker (`alerts-and-reports`, PR 5)

- **Not usable yet:** no route creates a job (the API is the next change), but the handlers are registered and the worker runs: a job row that exists is evaluated and delivered.
- **Alerts (`jobs/alert.ts`):** the widget runs through `executeWidget` as the service actor `job:<id>` (audit kind `alert`, no extras, no filter), the number is read by `readingNumber`, and the state machine of the spec decides the notice (`forChecks`, cooldown, reminder, `error` after three failed fires, the no-data rules). `not_numeric`, `truncated`, `column_hidden`, `widget_gone`, `measure_gone` and the other classes are fixed words; no value, date, column or SQL reaches a notice.
- **Reports (`jobs/report.ts`):** the `KpiCard`s of the dashboard (or the listed ones) run one after the other under a 300 second deadline as audit kind `report`; a line is a number formatted as the card shows it, `no data` or `unavailable (<class>)`; `partial` when some line is unavailable, `error` (state `error`, nothing sent) when all are. A transient failure re-runs the whole report, up to three attempts.
- **Outbox (`jobs/deliver.ts`):** every replica claims due `deliveries` (`FOR UPDATE SKIP LOCKED`, the claim counts the attempt) and sends them through the SMTP and webhook senders after the send budgets (fail closed: `blocked`, class `limit`, retried). Five attempts at 1 min, 5 min, 30 min and 2 hours; a permanent failure ends at once; older than 24 hours is `dropped` (`stale`). The delivery id and the body do not change between attempts, so a crash after the send re-sends the same message. One `notify` audit entry and one `paneloom_notifications_total` count per final outcome; logs hold ids and classes only. The notice of a run is kept in `job_runs.outcome.notice` (the dashboard and card titles and the job name are text from the dashboard, not data).
- **Startup:** `SMTP_TLS=none` logs one warning that mail and the SMTP password can cross the network in clear text; an empty `SMTP_ALLOWED_DOMAINS` with `SMTP_HOST` logs one that any address may receive mail (`docs/operations.md`).
- **Tests:** the scenarios of `specs/alerts` and `specs/scheduled-reports` one by one (`alerts.test.ts`, `reports.test.ts`), the run path with a real source (`alerts-run.integration.test.ts`: hidden column, date measure, audit entries), and the outbox against the store (`deliver.integration.test.ts`: backoff, a permanent refusal, budgets, the crash after the send with a real `SIGKILL`, canaries).

### Alerts and reports, the scheduler lease, runner and metrics (`alerts-and-reports`, PR 4b)

- **Not usable yet:** the scheduler runs in every replica of `serve` (unless `SCHEDULER_ENABLED=false`) but claims nothing until the alert and report handlers are registered by the next change; no route, no mail, no webhook.
- **Lease (`jobs/lease.ts`):** one `UPDATE ... WHERE id IN (SELECT ... FOR UPDATE SKIP LOCKED)` claims at most `SCHEDULER_CONCURRENCY` minus the running fires of the enabled jobs that are due and unleased by the store's `now()` (returned by the claim; no local clock is read), with a lease of `QUERY_TIMEOUT` plus 60 seconds, extended every third of it. A result (job state, run record, outbox rows, next slot) is written in one transaction fenced by `lease_owner`; a lost lease writes nothing. A job whose creator token is revoked, expired or gone is paused at the claim (`creator_token_revoked`, with a `job` audit entry).
- **Runner (`jobs/runner.ts`):** tick every 5 seconds plus up to 1 second of jitter, the misfire rules (an alert runs one check, a report runs within `JOBS_MISFIRE_GRACE` or is recorded `skipped`), three attempts inside a slot at 30 seconds and 2 minutes for transient classes, and a handler registry by job kind (`serve(config, handlers)`). On SIGTERM it stops claiming, lets fires finish for 80 percent of `SHUTDOWN_TIMEOUT`, aborts the rest and sets `lease_until` to now; running fires count in the in-flight count that decides when the process exits.
- **Metrics:** `paneloom_scheduler_claims_total{result}` (`claimed`, `takeover`, `lost`), `paneloom_scheduler_lag_seconds`, `paneloom_job_runs_total` and `paneloom_alert_transitions_total` are written by the runner.
- **Tests:** a unit test of the runner with a fake store and a fake handler; integration tests with two pools (one claim for two ticks, a takeover after expiry, a lost lease that writes nothing, a skewed clock), the runner on the real store, and the service with a fake handler (graceful and forced stop, `SCHEDULER_ENABLED=false`, order after `started`).

### The `auth_unsupported` sentences (`mysql-adapter`, task 3.5, sentences part)

- A connect failure with reason `auth_unsupported` shows the designer's sentence (with the server's plugin name when it is a plain identifier of at most 64 characters, shown as text only; without it otherwise), puts focus on the User field and empties the password. The test that every reason has a sentence now covers all ten. The MySQL type choice in the Connect dialog is not built yet.

### Security audit L6 and L12 (`security-l6-l12`)

- **L6:** a repair prompt no longer rebuilds its messages for every table count and issue count; the sizes are computed once (a wide schema took seconds, now milliseconds). The prompt is byte for byte the same.
- **L12:** `GET /api/v1/dashboards`, `GET /api/v1/dashboards/{id}/versions` and `GET /api/v1/tokens` take `limit` (1 to 200, default 200) and `offset` and answer `next`. A dashboard keeps its newest 500 versions; older ones are deleted when a new one is saved. The app shows the first 200 rows of each list; paging in the UI is not built yet.

### Alerts and reports, the SMTP sender (`alerts-and-reports`, task 3.5)

- **Not usable yet:** `notify/smtp.ts` sends one plain-text message per recipient through `nodemailer` (no file or URL access, verified TLS 1.2 or newer with the host name, one total deadline, `Auto-Submitted`, `Message-ID` from the delivery id) and returns a fixed class (`sent`, `4xx`, `5xx`, `timeout`, `network`, `tls`, `auth`, `unsafe_text`, `blocked`) and whether it is final, never the server's text. Tested against an in-process SMTP responder (STARTTLS, implicit TLS, AUTH PLAIN and LOGIN, refused recipients, a wrong certificate, a silent server).

### Alerts and reports, the foundation (`alerts-and-reports`, PR 2)

- **Not usable yet:** no route, no scheduler. Migration `0016_alerts_reports.sql` (additive: `jobs`, `job_webhooks`, `webhook_destinations`, `job_runs`, `deliveries`, and the `audit.kind` check allows `alert`, `report`, `notify`, `job`; it briefly locks `audit`) with the upgrade fixture `store-0014-v2.sql`. `jobs` keeps `last_trigger_at` and `last_notice_at`, the two timestamps of the alert reducer.
- **Configuration:** `SCHEDULER_*`, `JOBS_*`, `SMTP_*` (the password through `SMTP_PASSWORD` or `_FILE`), `WEBHOOK_*`, `NOTIFY_*` and `RATE_LIMIT_JOB_ACTIONS`, each validated at start with the variable named in the error and no secret in a message. `docs/configuration.md` has the rows.
- **Audit, roles, metrics:** `AuditEntry.kind` and `ExecuteOptions.kind` accept the new kinds (a `notify` or `job` entry has no source and is not a run in `paneloom_runs_total`); `GET /runs?kind=` takes them; `Actor.kind` gains `job` (never built by authentication); `JOB_PERMISSIONS` holds the rows of the future routes (none for a viewer); the series `paneloom_job_runs_total`, `paneloom_alert_transitions_total`, `paneloom_notifications_total`, `paneloom_scheduler_claims_total`, the gauge `paneloom_scheduler_lag_seconds` and the new `limit` and `budget` values; the `job_action` window and `takeSend` (a send budget that fails closed).
- **Dependency:** `nodemailer` 10.5.0, exact pin, no install script, not used yet.

### Connect, Test and TLS for MySQL and MariaDB sources, backend (`mysql-adapter`, group 3)

- **New:** `POST /api/v1/sources` and `POST /api/v1/sources/test` take `type: "mysql"` (MySQL and MariaDB, one type; the server detects the flavor and the source view has `flavor`). Fields or a `mysql://` URL, port 3306 by default, no `schema` (the database is the schema), `database` up to 64 characters and `user` up to 80; the URL accepts no query parameter but `sslmode` (`flags`, `ssl`, `socketPath`, `multipleStatements` and the rest are `400`). The SSL mode and the CA certificate follow the PostgreSQL rules; the URL and the certificate are sealed as before. The account check goes through `describeSession`: `422 source_role_writable` for an account that can change data (a different message when its grants could not be read), `warnings: [{ code: "role_can_create" }]` for one that can only create. A missing `type` in a test still means `postgres`.
- **New:** the tenth reason `auth_unsupported` in a `422 source_unreachable`, with `plugin` (the name of the authentication plugin, only when it looks like an identifier) and nothing else of the driver's text. Migration `0015_source_mysql` widens the `sources.type` check and adds `sources.flavor`; the upgrade fixture of the store before it is `store-0014-v2.sql`.
- **New:** a source view has `capabilities: { "estimate": false }` when the cost guard is on and the source's adapter cannot estimate (today none: the PostgreSQL and MySQL adapters can). "Copy for AI" fills the parameters of a MySQL source as MySQL literals.
- **Fixed:** the plugin name of an `auth_unsupported` error was lost when the driver ended it with a full stop ("... unknown plugin x_plugin. See ...").
- **Fixed:** a MySQL or MariaDB server that stops answering after the handshake no longer holds `connect` open: the whole connect check has one hard deadline of 10 seconds that destroys the session; and a `verify-full` connection to a server with a self-signed certificate is `certificate_untrusted` (the driver's `HANDSHAKE_SSL_ERROR` is read by its cause or Node's text), not `other`.
- **Spec corrections** (`mysql-adapter-corrections`, added): `tinyint(1) unsigned` is a number on MySQL 8.4 (the server drops the width) and a boolean on MariaDB; MariaDB's `BINLOG MONITOR` stays a refused privilege.
- **Docs:** `docs/api.md` (the `mysql` fields, `flavor`, the ten reasons, `plugin`), the OpenAPI summaries, `docs/data-sources.md` (collation, time zone and types of MySQL and MariaDB), `docs/threat-model.md` (a hostile server asking for a local file). The Connect dialog's type choice is not in this change (it waits for the designer).
- **Tests:** unit tests for the field and URL forms; integration tests against real MySQL and MariaDB (`MYSQL_TEST_URL`, `MARIADB_TEST_URL`; skipped when unset) and against a stand-in server that asks for an unknown authentication plugin.

### Unhashed public files get a one-day cache

- **Fixed:** `/favicon.svg` was sent with `max-age=31536000, immutable`, so a changed favicon stayed stale for a year. It now has `public, max-age=86400`; only the hashed files under `/assets/` keep `immutable`. `index.html` is unchanged (`no-cache`).

### Outbound safety libraries for alerts and reports (`alerts-and-reports`, pull request 3)

- **Backend, nothing wired in:** `packages/backend/src/notify/` holds the address deny list and `WEBHOOK_ALLOWED_NETWORKS` parsing, the webhook URL rules, a webhook sender on `node:https` (one resolution per attempt, every address vetted, the socket opened to a vetted address, no redirect, 10 s total, 16 KiB response cap, class-only results), HMAC-SHA256 signing with rotation and a verify helper, the recipient and domain checks, the typed `Notice` and its text and JSON renderers. No dependency was added; the mail library, routes, store and config come in later pull requests.

### The designer's text round: delete and revoke dialogs, token expiry options (`designer-text-round`)

- **Delete dashboard:** the body reads "The dashboard and its version history will be deleted. This can’t be undone." (no bold name; the title keeps the name in curly quotes), button "Delete dashboard".
- **Revoke token:** body "Apps and scripts using <name> will lose access immediately. This can’t be undone.", button "Revoke token".
- **Token expiry:** the options are "30 days", "90 days" (default), "1 year" (365) and "No expiration"; the list shows "Expires 17 Nov 2027" or "Never expires", the created dialog "expires 17 Nov 2027" or "never expires" (day, short English month, year, one style everywhere). The API is unchanged.

### The static P in the top bar and the new favicon (`static-logo-favicon`)

- **Added:** the designer's static P is drawn inline before the text "Paneloom" in the top bar (`currentColor`, hidden from assistive technology, no request); the favicon is her new `favicon.svg`, which follows the browser's light/dark. Her light and dark P files are in `docs/images/`. All four files are byte for byte hers; the animated logo stays on the first-run screen. The CSP and `static.ts` are unchanged.
- **Spec:** the top-bar rule of `animated-logo` now allows the static P (new requirement "The static P and the favicon").

### The designer's build review of 17 November, quick wins (`review-fixes-1`)

- **Selection:** the selected widget and the Ask AI chip are one state; the chip's ×, a click on the empty canvas and Escape clear it, and the inspector closes with it. The selected card is the shell's own selected state; `accent-wash` stays the "changed through the chat" highlight only. The app's own focus rings (the page, a source row, a dashboard card, the Edit tab's fields, the autofill ring) are the ink ring of the design system now.
- **Forms:** browser autofill no longer paints a field yellow. A newly added source is washed once with `accent-wash` (reduced-motion safe) and its row is framed only for `:focus-visible`; "View data" is the row's link only, not repeated in its menu.
- **Upload CSV:** the Name is made human from the file name ("Ariel product metrics" for `ariel_product_metrics.csv`); the sandbox sentence is an `info` Notice; the currency field reads "Show money values in" with "Formatting only, nothing is converted. You can change it later."
- **Inspector:** a long SQL line wraps instead of being cut. History merges pin and unpin of one field into one row (nothing for a net zero) and an undo reads "Undo: unpinned "Title""; the Undo button is named the same way.
- **Settings -> General:** Theme is a `SegmentedControl` (System, Light, Dark); the model reads "Claude Sonnet 5.5 · Anthropic" (made from the provider and model of the settings answer) with a link to Data & privacy.
- **Dashboards:** the card's "⋯" menu has Rename (in place) and Duplicate, for editors and admins; no new route.
- **Not changed:** the inspector rule (beside the canvas only while it keeps 960 px); see the pull request.

### The scheduler core, the pure parts (`alerts-and-reports`, PR 4a)

- **Added, not wired:** `packages/backend/src/jobs/` holds the schedule presets and their validation, the next slot in an IANA zone from `Intl` alone (a time in a gap moves forward by the gap on the same date, a repeated time is the first; one slot per local date), the misfire, in-slot retry and delivery backoff rules as pure functions, and the alert state machine as a pure reducer (`forChecks`, cooldown, reminder, no data, error after three failed fires). `lease-types.ts` is the interface the lease and runner will implement once the migration exists. Nothing calls it yet; no migration, no route, no dependency. The DST vectors of the spec (New York 2026-03-08 and 2026-11-01, Kyiv 2026-03-29 and 2026-10-25) are pinned by tests and match the spec.

### Shared introspection rules, optional describeSession, the adapter registry in the backend (`mysql-adapter`, group 2a)

- **No change of behaviour.** The hidden-column, personal-name and category rules and the budgets of samples, category values and distinct counts move to one module, `introspect-shared.ts`, that the Postgres adapter imports (no pattern or value changed). `DataSourceAdapter` gets the optional `describeSession` (the Postgres adapter wraps its own) and `Connection` the optional `destroy`; `Estimate.totalCost` is optional (an adapter that gives no cost), and the guard compares only the numbers that are present.
- **Backend:** `ApiDeps.adapter` is the adapter registry and `adapterFor(deps, source)` picks the adapter by source type (a CSV source uses Postgres); the account check goes through `describeSession` and no code casts a connection to `PostgresConnection` any more. An adapter with no `describeSession` cannot be checked, so a source of its type is refused.
- **Conformance:** `estimate.guard` sets both limits, so an adapter with no cost is refused for the rows it holds; the inline-mutant test expects the 23 checks.

### MySQL and MariaDB adapter, read-only layers (`mysql-adapter`, group 2)

- **New (`@paneloom/data`):** `createMysqlAdapter` and `mysqlCapabilities` (one adapter type `mysql` for MySQL 8.4 and MariaDB 10.11 and later; the flavor is detected from `SELECT VERSION()`), on `mysql2` at an exact version (no install script). `createAdapterRegistry()` registers it after Postgres. The driver gets explicit options only (never a URL string), the `LOCAL_FILES` and `IGNORE_SPACE` client flags removed, no `infileStreamFactory`; a test serves a hostile handshake that asks for a local file and nothing is read or sent.
- **Read-only, five layers for MySQL:** `SET SESSION TRANSACTION READ ONLY` and the fixed session (`time_zone`, `sql_mode`, `lock_wait_timeout`, `max_execution_time` or `max_statement_time`) on every checkout, `START TRANSACTION READ ONLY` and a `ROLLBACK` for each query, `KILL QUERY` from a second connection for a cancel (the killed session is destroyed), `assertSingleSelect(sql, "mysql")` as a token allow-list (no quote, comment, `;`, `@`, `INTO`, `FOR UPDATE`, subquery, or call of a stored function), and an account check from `SHOW GRANTS` (three classes of privilege, wildcard databases, roles; a line that does not parse refuses the account). One reproducing test per class of the check.
- **Introspection, `estimate`:** tables, columns, types, enum labels, samples, category values and distinct counts from `information_schema`, with the hidden-column rules shared with Postgres in one module (`introspect-shared.ts`). `estimate` maps `EXPLAIN FORMAT=JSON`: MySQL gives a cost, MariaDB rows only, so `Estimate.totalCost` is optional and the guard compares only what is present. Tenth connection reason `auth_unsupported` (with the plugin name).
- **Spec corrections** (`mysql-adapter-corrections`): the pattern fixture of the account scenario, a stored function called by a quoted name and a subquery were accepted by the token list as written; both are refused.
- **Tests:** unit tests need no server; the integration and conformance tests of the new adapter run against `MYSQL_TEST_URL` and `MARIADB_TEST_URL` and are skipped when unset (`packages/data/test/images/compose.yaml` has the digest-pinned servers).

### The export's xlsx is opened in LibreOffice by a test

- **Test:** `packages/backend/test/export-soffice.test.ts` writes an xlsx with the backend's own writer (formula-looking text, tab, negative numbers, Cyrillic, quotes and newlines, `'-5` text next to a number, dates, timestamps, a pre-1900 date, booleans, nulls), converts it with `soffice --headless` (private profile, 60 s timeout) and compares each cell with what the sheet should show; no cell may be a formula. It also round-trips the CSV with its BOM. It runs in `pnpm test` (about 2 s) and is skipped, with a visible reason, when `soffice` is not on PATH and `SOFFICE_BIN` is unset.

### The export follows the displayed order (`export-display-order`)

- **Fixed:** a CSV or Excel export of a BarChart is in the order the chart shows (largest first, or the natural order of `categoryOrder` `natural`) and no longer in database order; other widgets keep the query's `orderBy`. The rule is `displayOrder` in `@paneloom/catalog`, shared with the screen; the SQL of the run is unchanged.
- **Fixed:** the spec of the export now says `400 invalid_filters` for a bad filter body and lists audit status `refused` (a spec-only correction; the code already did this).
- **Fixed:** the timing check of the 8 MiB CSV load test is relative to the idle loop's lag (ceiling 2000 ms) and its memory delta starts after a forced collection (the data tests run with `--expose-gc`); the bounds are unchanged. The silent-port fake server in the adapter integration test handles its socket errors, so the run ends with no unhandled `ECONNRESET`.

### The compiler takes a dialect; Postgres output unchanged (`mysql-adapter`, group 1)

- **No change of behaviour.** `compileQuery(spec, schema, capabilities, options, dialect = postgresDialect)` keeps one body for parsing, the order and the codes of errors, the type and capability checks, the whole-day rewrite, `distinct`, `extraRow` and the result `columns`; the text of the SQL (quoting, placeholders, buckets, `in`, text match, null order, `LIMIT`, `DISTINCT`, date values, literals) is behind the new `Dialect` interface. `postgresDialect` writes exactly the SQL as before: `packages/data/test/golden/postgres-compile.json` (about 630 specs, four option variants each, with the eval cases' widget queries) is compared byte for byte.
- **`@paneloom/data`:** exports `Dialect`, `AddParam` and `postgresDialect`. `assertSingleSelect(sql, dialect = "postgres")` takes the dialect; the Postgres check is unchanged and `"mysql"` refuses everything until the MySQL grammar comes with the adapter. `displaySql` reads a backtick as the start of a quoted name as it reads a double quote (it remembers which character opened it) and keeps `ISNULL(x), x ASC` as one `ORDER BY` key.
- **Conformance:** two new dialect-neutral checks after `execute.results`: `execute.null-order` (`NULL` last, ascending and descending) and `execute.buckets` (all six buckets on the fixture, Monday weeks, UTC). The suite has 23 checks (the 21 of the spec plus the two `estimate.*` checks); the Postgres adapter passes both new ones.

### Export a widget's data to CSV and Excel, the Query tab section (`widget-data-export`, 2 of 2)

- **New:** the inspector's Query tab ends, after Parameters and before the read-only note, with "Export data": "Download CSV" and "Download Excel" for every widget except a Filter, a viewer included. The call carries the CSRF header or the bearer token and the dashboard filters that have a value, the file is saved from a Blob under the name of `Content-Disposition`, a cut file shows a warning and a failure shows one plain sentence (never the raw error). A cancel button aborts a download that is slow. The widget header has no new icon; no CSP change (`blob:` is not needed).

### Tests derive migration counts

- **Changed:** the backend integration tests take the applied-version lists and the migration count after a migrate from the file names in `packages/backend/migrations/` (`migrationVersions()`), so a new migration needs no test edit.

### Export a widget's data to CSV and Excel, backend (`widget-data-export`, 1 of 2)

- **New:** `POST /api/v1/dashboards/{id}/widgets/{widgetId}/export?format=csv|xlsx` (viewer) answers a file with the rows of the widget's query under the dashboard filters: CSV (RFC 4180, UTF-8 with a byte-order mark, a leading `'` on a text cell that starts with `=`, `+`, `-`, `@`, tab or CR) or `.xlsx` (sheets "Data" and "About", written by our own code on `node:zlib`; no new dependency). It runs through the run route's own code (`executeWidget`: hidden-column refusal, run slots, source budget, deadline, row cap) and runs no extra aggregate. `X-Paneloom-Rows` and `X-Paneloom-Truncated` say what was written; a cut result also ends the file name in `-truncated`.
- **New variable:** `RATE_LIMIT_EXPORT` (default 30 a minute per actor, 0 is off).
- **New:** audit kind `export` (`GET /api/v1/runs?kind=export`; the message for an unknown kind now reads "Must be generate, edit, run, delete, chat, replace or export."); `export` is a value of the `kind` label of the run series and of the `limit` label of `paneloom_rate_limited_total`.
- **Upgrade note:** migration `0014_audit_export.sql` rebuilds the `audit.kind` check to allow `export`. It briefly locks `audit`; the table is small.

### Query cost guard: EXPLAIN before a run refuses over-threshold queries (`query-cost-guard`, roadmap 1)

- **Behaviour change (on by default):** a widget run is planned first (`EXPLAIN (FORMAT JSON)`, never `ANALYZE`, in the same read-only session) and refused with `422 query_too_expensive` when the plan costs more than `QUERY_MAX_COST` (default `1000000`) or holds more than `QUERY_MAX_ESTIMATED_ROWS` (default `5000000`) rows in a sort, hash, window or materialisation. A source with large tables can see refusals after the upgrade that did not exist before: **set `QUERY_MAX_COST=0` and `QUERY_MAX_ESTIMATED_ROWS=0` to turn the guard off** (no `EXPLAIN` is then sent), or raise the limits. `EXPLAIN_TIMEOUT` (default 3 s, 1 to 10) bounds the `EXPLAIN`.
- **Answer and audit:** `422` `{ error: "query_too_expensive", message, reason: "rows" | "cost", estimated, limit }` for every role; audit status `refused` with the counts in `text`; no migration. A refused run still counts against `SOURCE_QUERY_BUDGET`. The extra aggregates of a run are guarded and skipped when refused. An `EXPLAIN` that times out is `504 query_timeout`; an estimate that cannot be read lets the query run (fail open) and is logged once a minute per source.
- **Metrics and alerts:** `paneloom_query_guard_total{result}` (`passed`, `refused`, `refused_extra`, `unavailable`), `refused` in the run and source query statuses, the alerts `PaneloomQueriesRefused` and `PaneloomCostGuardUnavailable` and their runbook entries.
- **`@paneloom/data`:** the optional adapter function `estimate`, `Limits.guard` and `Limits.onGuard`, the codes `too_expensive` and `estimate_unavailable`, two conformance checks (`estimate.shape`, `estimate.guard`; 21 checks in all, skipped for an adapter without `estimate`).

### Replace the file of a CSV source, the dialogs and the CSV hint (`replace-csv-source`, 2 of 2)

- **Replace file (new):** the "⋯" menu of a CSV source (admin only) has "Replace file", between "View data" and the divider. Step 1 chooses the file and analyses it (`POST /sources/{id}/csv/preview`); step 2 is a `confirm` dialog that names the dashboards on the source and the widgets that the new columns would break, and `PUT /sources/{id}/csv?affected=N` replaces the file. Nothing closes the dialog while the `PUT` runs; `409 widgets_affected` shows the fresh list, `409 source_changed`, `413`, `415` and `422` go back to step 1. After a success the row shows the new counts and a status line says what was replaced.
- **CSV hint (behaviour change):** "Comma, semicolon or tab separated. Up to 50 MB, 1,000,000 rows and 200 columns." for the upload and the replacement. The file chooser accepts `.csv` and `.tsv` (`text/csv`, `text/tab-separated-values`); the client check accepts a name ending in `.csv` or `.tsv`, or either type. The texts for a refused file, a `415` and a malformed row say CSV or TSV and "comma, semicolon or tab" and no longer say "separated by commas".

### Connect PostgreSQL dialog with structured fields, Test connection and a derived key (`connect-postgres-structured`, `connect-postgres-tls-hardening`, `source-role-warnings`, 2 of 2)

- **Connect PostgreSQL (behaviour change):** the dialog is the designer's frame: Name, Host and Port, Database, User, Password, a collapsed "Advanced" (Schema, SSL mode, CA certificate, Currency) and a ghost "Test connection" at the left of the footer. **The Key field, the Connection URL field and the `CREATE ROLE` snippet are gone**; the app sends the fields and the server derives the key, which the hint under Name previews (`Key: shop_orders`).
- **Test connection:** tries the connection without storing it and shows "Connected" with the number of readable tables, or "Couldn’t connect" with the plain sentence of the reason and focus on the field to fix; Connect shows the same sentences. SSL mode is Default, Verify full, Encrypt without verifying or Disable, with a hint that says what each does not stop; a CA certificate can be pasted for a private authority (checked for size and the PEM header before it is sent).
- **Upload CSV:** no Key field; the hint under Name shows the key the server will derive.
- **Role warning:** the warning "This role can create tables in <schema>..." shows on the source row after a reload too (the list answer carries `warnings`).
- **`@paneloom/catalog/source-key`:** a browser entry for `deriveSourceKey` with no `zod`.

### Replace the file of a CSV source, backend (`replace-csv-source`, 1 of 2)

- **New:** `PUT /api/v1/sources/{id}/csv?affected=N` (admin) replaces the file of a CSV source: the new file is loaded into a new dataset under the old table name, the columns are compared by name, and in one transaction the source is pointed at the new dataset and an audit entry of kind `replace` is written; the old dataset is dropped after the commit. A failure before the commit keeps the old data and drops the new dataset. `POST /api/v1/sources/{id}/csv/preview` (admin) compares a file with the source without loading it (rows, columns kept, retyped, added and removed, every dashboard of the source and the widgets that would break, by title). Without the right `affected` number a replacement that would break widgets answers `409 widgets_affected` with a fresh preview; `409 source_not_csv`, `409 source_changed`, `429 csv_busy` (one CSV file per replica at a time). Nothing is fixed: affected widgets show their normal error.
- **New:** `previewCsv` in `@paneloom/data`; `loadCsv` keeps a `tableName` that already is an identifier. `text/tab-separated-values` is accepted next to `text/csv` on the upload and the two new routes.
- **Upgrade note:** migration `0013_audit_replace.sql` rebuilds the `audit.kind` check to allow `replace`. It briefly locks `audit`; the table is small. `GET /api/v1/runs?kind=replace` and its message for an unknown kind ("Must be generate, edit, run, delete, chat or replace.") follow. The dialogs and the "Replace file" menu item are the second half of this change.

### Every dialog and notice uses the design-system Dialog and Notice (`dialog-notice`, 2 of 2)

- **Dialogs:** Connect PostgreSQL and Upload CSV (`connect`, `upload`, close on the scrim only while the form is pristine), delete source, delete dashboard (list and dashboard page) and revoke token (`danger`, Cancel first and the danger button last, the name in curly quotes in the title and in bold in the text, "This can’t be undone."), the Settings privacy question (`confirm`), Version history (`confirm`, no footer) and Access token created (`token`: no "×", only "Done", Escape and the scrim do not close it). The delete-source text is one bold run for up to 5 titles without a comma, else the list.
- **Notices:** all 30 call sites use the design-system `Notice`; the tones are `info`, `success`, `warning`, `error` (`danger` became `error`, `warn` became `warning`, which is an alert now except the static Settings line). "Loading sources..." is a status line, not a notice.
- **Removed:** the frontend's own `Dialog`, `Notice`, their stylesheet rules and the dialog tests that the design system now has.

### Connect PostgreSQL with fields, TLS verification, a test route and derived keys, backend (`connect-postgres-structured`, `connect-postgres-tls-hardening`, `source-role-warnings`; audit M7, M8, L2, L3, L9)

The app dialog is a later change; this is the API and the data package.

- **Fields (additive):** `POST /api/v1/sources` takes the connection as `host`, `database`, `user`, `password`, `port?`, `sslmode?` (the server assembles the URL, percent-encoded and read back) or as `url`, exactly one of the two; `caCertificate?` and `schema?` in both.
- **Test route (new):** `POST /api/v1/sources/test` (admin, fields only, nothing stored, no audit entry, 20 s deadline) answers `200 { ok, tables, truncated? }` or the `422` of Connect. New variables `RATE_LIMIT_SOURCE_TEST` (20 a minute per actor; also counts `POST /sources`) and `RATE_LIMIT_SOURCE_TEST_GLOBAL` (60 a minute over all actors, the test route only), metric labels `source_test` and `source_test_global`.
- **Reasons (additive):** `422 source_unreachable` carries `reason`: `host_unreachable`, `auth_failed`, `database_missing`, `schema_missing`, `ssl_required`, `ssl_unsupported`, `certificate_untrusted`, `ssl_failed` or `other`. `DataError` from the Postgres adapter has `details.reason`.
- **Derived key (additive):** `key` is optional on `POST /api/v1/sources` and `POST /api/v1/sources/csv`; the server derives it from the name (`deriveSourceKey` in `@paneloom/catalog`, Ukrainian and Russian transliterated, `_2`, `_3` on a collision). A key that is sent is used as before. The key still never changes.
- **SSL mode (behaviour change, M7):** `sslmode` is `verify-full`, `no-verify` or `disable`; `require`, `prefer`, `verify-ca` and `allow` are `400`. When it is absent it is `verify-full`, except `disable` for `localhost`, `127.0.0.1` and `::1`, and `verify-full` whenever a CA certificate is sent; it is written into the stored URL. A URL without `sslmode` used to connect without TLS (L9). **A database without TLS that is not on `localhost` (the Compose database) now needs `sslmode: "disable"` on the first try** (`ssl_unsupported` says so).
- **CA certificate (new):** `caCertificate` (PEM, 1 to 256 certificates, at most 512 KB) is stored sealed in the new column `sources.ca_ciphertext` (additional data `<id>:ca`), never returned (the source view has `hasCaCertificate`), and is the only authority trusted for that source.
- **The URL form is checked (behaviour change, L2, L3):** a URL with no user or no password, a Unix socket host, a host that fails the host rule, a `host`, `hostaddr`, `sslrootcert`, `sslcert`, `sslkey` or `sslcrl` parameter, an `sslmode` outside the three or more than one, a `#` or a bad percent escape is `400` at registration. The adapter gives the driver its settings part by part, never a `connectionString`, and uses no `PG*` variable and no `.pgpass`: **a stored source with a socket host or no user no longer connects**; a stored URL with no password sends an empty one.
- **The test route has no URL form** (`url` is `400`).
- **The role warning is stored (`source-role-warnings`):** the new column `sources.role_warnings` keeps `warnings: [{ code: "role_can_create", schema }]` computed when the source is connected; `GET /api/v1/sources` and `GET /api/v1/sources/{id}` return it, so the list shows it after a reload.
- **Migration `0012_source_ca`:** two nullable columns, no backfill.

### Authz and limits hardening (`authz-and-limits-hardening`, security audit M3, M4, M5, L13, L14, L16)

**Upgrade note (breaking for `oidc` mode):** `OIDC_DEFAULT_ROLE` now defaults to `none`. A person whose groups match nothing in `OIDC_ROLE_MAP` used to become a `viewer`; now they sign in, see "No access", and the API answers `403` `no_access` to everything. A deployment that relied on the viewer default must set `OIDC_DEFAULT_ROLE=viewer` before upgrading (or map those people to a group).

- **Sample values (M3):** `GET /api/v1/sources/{id}/schema?samples=n` (n above 0) needs `editor` or `admin` and returns samples only while "Send sample values" is on in Settings; hidden columns never have samples. The schema without samples stays open to a viewer. The source screen hides the "Show sample values" switch from a viewer and its help text says who sees samples.
- **No role means no access (M3):** a session with the role `none` is created at sign-in (it used to be a refused sign-in with no session); every route, `GET /api/v1/session` included, answers `403` `{"error":"no_access"}`, also for a bearer JWT of such a person (it was `401`); the app shows a "No access" screen with a "Sign out" link.
- **Failed sign-in limit (M4):** only a request that presents a credential (an `Authorization` header, or in `oidc` mode a session cookie) and fails counts; a signed-out page load never does, and a valid session never counts. An address over the limit is still refused with `429` before any credential is compared, so it cannot keep guessing, and it waits out the minute even with a right credential. An IPv6 address counts by its /64. The Kubernetes example sets `TRUST_PROXY: "private"` (narrow it to your Ingress controller's range): without it every client behind the Ingress shared one window.
- **Runs on the server (M5):** at most `RUN_CONCURRENCY_ACTOR` (4) widget runs in flight per actor and `RUN_CONCURRENCY_SOURCE` (8) per source, else `429` `rate_limited` with `retry-after`; one shared pool of at most `SOURCE_POOL_SIZE` (8) sessions per source and replica, reused by all runs, closed when the source is deleted or changes, after 5 idle minutes and on shutdown (it used to open a new pool of 4 sessions for every call). The sessions stay read-only. The data adapter's `connect` accepts `maxConnections` (1 to 100, default 4). Metric label values `run_actor` and `run_source` join `paneloom_rate_limited_total`.
- **Deleting a source while its file is being replaced left the new dataset in the sandbox:** the delete dropped the dataset it had read before waiting for the row lock, not the one of the locked row; it now drops the dataset of the locked row.
- **Audit (L13):** deleting a dashboard writes an audit entry of kind `delete` ("Deleted dashboard <title>"), in the same transaction.
- **Fail closed (L14):** a route and method with no row in the permission table needs `admin`; a test requires an explicit row for every registered route and method.
- **Headers (L16):** every answer has `X-Content-Type-Options: nosniff`; every JSON answer has `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'`; with an `https` `PUBLIC_URL` every answer has `Strict-Transport-Security: max-age=31536000`. The page's own policy is unchanged.
- Tests: each finding has a test that fails on the previous code. The OpenSpec change is `authz-and-limits-hardening`.

### Security small batch (`security-small-batch`, audit L4, L5, L8, L11, L15, L17)

- **A source whose role can change data is refused (L4):** `POST /api/v1/sources` checks the new `roleCanChangeData` of `describeSession` (a superuser, `INSERT`/`UPDATE`/`DELETE`/`TRUNCATE` on a table of the schema, or membership of `pg_read_server_files`, `pg_write_server_files` or `pg_execute_server_program`) and answers `422` `source_role_writable`, "This database user can change data. Use a read-only role."; the Connect form shows the sentence. A role that can only `CREATE` on the schema or the database connects: the `201` answer has `warnings: [{ code: "role_can_create", schema }]` and the source row shows a warning ("This role can create tables in <schema>. Use a role that can only read."); the warning is not stored. Sources stored before are not checked again.
- **A source that stops answering no longer hangs a run (L5):** a query is cut `QUERY_TIMEOUT` plus 5 s after it started (the socket is destroyed and the call ends `timeout`), 2 s after an abort (`cancelled`); the connect check, introspection, rollback and cancel request have limits; TCP keepalive is on; a widget run answers `504` `query_timeout` within `QUERY_TIMEOUT` plus 20 s.
- **A remote Ollama over plain http with a key is refused (L8):** `OLLAMA_HOST` with `http://` to a host that is not local and `OLLAMA_API_KEY` is a configuration error (and `createOllamaProvider` throws); local hosts over http and https hosts are unchanged.
- **The model token budget reserves before a call and fails closed (L11):** a call reserves 8000 tokens (or the budget, when smaller), the provider's usage replaces the reservation, a failed call gives it back; concurrent calls cannot all pass; when the count is unavailable the call is refused `503` `budget_unavailable`. The source query budget still fails open (now documented).
- **The CI job token is not left in the clone (L15):** the clone and fetch commands get it as a scoped HTTP header; no remote URL or `.git/config` holds it. A test covers every workflow.
- **The release-age policy is written down (L17):** `minimumReleaseAge: 1440` in `pnpm-workspace.yaml`, a Dependabot `cooldown` of 7 days for each ecosystem, both asserted in `repo.test.ts`.
- **Backlog:** L6 (repair prompt cost) and L12 (pagination) are in `docs/release-checklist.md`.

- A startup warning when `AUTH_MODE=token` is used with a non-loopback `PUBLIC_URL`: token mode has no roles, anyone with the token is an admin (`token-mode-warning`, security follow-up of M6).

### CSV upload is bounded in memory and time (security audit M1, `csv-upload-bounds`)

- **Fixed:** a small CSV could take hundreds of MB to GBs of memory and block the event loop for seconds (a 2 MB file of a 200-column header and one-cell rows, one 5 MiB quoted cell, a 50 MiB file with one unterminated quote), and an ordinary file near 50 MiB would have been killed at the 256Mi pod limit.
- **Limits:** a new `maxCells` limit (30,000,000, rows times columns, padding included) with the error `csv_too_many_cells`; the cell size is checked while a quoted cell is read, not after it is built.
- **Parse:** the file is held once (UTF-8 and windows-1252 are read in place, cells decoded one at a time), types are inferred per column as cells arrive, rows are parsed a second time and inserted in batches, and the event loop gets a turn every 2,048 records. `scanCsv` is exported next to `analyzeCsv` (which still returns all rows, for small files and tests). A 50 MiB file peaks at about 200 MiB (container with `--memory=256m`).
- **One at a time:** one CSV upload per replica; another answers `429 csv_busy`. The frontend shows plain-language messages for both new codes.

### Host check, no placeholder secrets, Compose requires its secrets, `/readyz` not on the Ingress (`host-and-secret-hardening`, security audit M6 and L10)

- **Upgrade note, read before you upgrade.** Three things can stop an existing deployment:
  1. **A placeholder or weak `AUTH_TOKEN` or `SECRET_KEY` makes `serve` exit at startup** (the error names the variable, never the value, and says `openssl rand -hex 32`). Refused: a token containing `dev-only`, `not-a-real`, `replace-me`, `changeme`, `change-me`, `your-token` or `your-secret` (so the old Compose token `paneloom-dev-only-token` and the Kubernetes example token), a token with fewer than 8 distinct characters, and a key whose 32 bytes have fewer than 8 distinct values (the old all-zero Compose key). A new token is a rolling restart. **A new key cannot read credentials encrypted with the old one:** if you ran with the all-zero key, connect your sources again after you set a real key (and treat their credentials as exposed to anyone who could read the database).
  2. **Every request whose `Host` header is not allowed is answered `421`.** Allowed: the host of `PUBLIC_URL` (with its port) and `localhost`, `127.0.0.1`, `[::1]`. A deployment reached by another name (an Ingress, a load balancer, a proxy) must set `PUBLIC_URL` (an origin such as `https://paneloom.example.com`); `AUTH_MODE=oidc` already required it. `PUBLIC_URL` is now accepted in `token` mode. The proxy must pass the original `Host`. `/livez`, `/readyz` and `/startupz` answer any `Host`.
  3. **Compose:** `PANELOOM_AUTH_TOKEN` and `PANELOOM_SECRET_KEY` are required (no defaults). The quick start in the README writes both to `deploy/.env` once. If you start Compose with an existing volume, add the two values (a key that differs from the one that encrypted your sources makes them unreadable).
- **M6 (DNS rebinding against the Compose quick start):** the `Host` check above (status `421`, body `{ "error": "misdirected_request" }`, before authentication), the refusal of placeholder and weak secrets, and Compose `${VAR:?}`. `scripts/smoke-compose.sh` generates its own values and checks the `421` and the probe exemption; the CI check `docker compose config -q` sets throwaway values for that step only.
- **L10 (`/readyz` through the Ingress):** `deploy/k8s/ingress.yaml` lists the app paths (`/api`, `/auth`, `/assets`, `/`, `/index.html`, `/favicon.svg`) instead of `/` as a prefix, so the probes are not routed. The ConfigMap sets `PUBLIC_URL`, the Secret example holds placeholders the service refuses, the ECS task sets `PUBLIC_URL`. A caching of `/readyz` in the service is not part of this change.
- **Tests:** unit tests for the refusals, `PUBLIC_URL` and the Host check (they failed on `main` first); an integration test with a real process (421, loopback, `PUBLIC_URL`, refusal to start); manifest tests for Compose `:?`, the Ingress paths, the ConfigMap host and the Secret example. Test secrets are no longer repeated characters.
- Docs: `docs/security.md` ("The Host header"), `docs/threat-model.md`, `docs/install.md`, `docs/operations.md`, `docs/configuration.md`, `deploy/README.md`, `README.md`.

### Security: hidden columns never reach the model and cannot be queried (audit M2)

- **Fixed:** a hidden or sensitive column (Settings `redactColumns`, or the default pattern: password, token, key, card, ssn ...) could be put in a dashboard by a model answer (a planted instruction in a category value, a DataTable over `email` and `ssn` with `limit` 10000 passed the validator, was saved and shown to every viewer), and its name and type went to the model although `docs/architecture.md` said they did not. Now the `<schema>` block of every prompt and the validator view leave hidden columns out (the model never sees the name; an answer that names one is an `unknown_column`, in the answer and in the repair), a hand save over one is `422 invalid_dashboard`, and the compiler refuses a measure, dimension or filter field on one with the new `DataError` code `column_hidden` (30 codes now); a run answers `422 query_rejected` "The query was rejected (column_hidden)." before anything executes (also for a stored widget whose column was hidden later; it runs again when the column is shown).
- `introspect` now always sets `redacted: true` on a hidden column, whatever `samples` and `values` say (it was only set while sampling or reading category values, so the run, copy and save paths carried no flag), and the run, Copy and save routes introspect with the Settings list. A dashboard that already holds a widget over a column that is hidden cannot be saved again until the widget changes or the column is shown.
- The prompt text and versions are unchanged (only the data block shrinks): no prompt version bump, no eval run. The Settings overview still lists hidden columns as hidden.
- Tests: the audit's scripted answer through generate, edit and chat (`packages/model/test/hidden-columns.test.ts`; it passed as `ok` on the previous code), the compiler, the always-flagged introspection, and the routes end to end (`packages/backend/test/hidden-columns.integration.test.ts`). OpenSpec change `hidden-columns-never-reach-the-model`.

### Fixed

- **The chat's 500-message cap raced under concurrent turns (502 rows stayed, the oldest was kept):** every append now locks the dashboard row (`SELECT … FOR UPDATE`) in its transaction, and the trim deletes by rank (`row_number()` over `seq` descending, rank above 500) instead of by a seq bound read from a snapshot. Both writer paths (a turn with changes and one without) go through the same function. The tester's concurrent-turns test is a plain test now. Docs: `POST /chat` says a line break or a tab is allowed (as the code does); `model.md` says the model sees the last 12 messages, not turns.
- **A request without a `Host` header was answered 400 by Node's HTTP server, not 421:** the server is now created with `requireHostHeader: false`, so the Host hook answers 421 for a missing Host and `/livez`, `/readyz` and `/startupz` answer 200 without one.
- **Connection-test gaps found by the black-box tests:** a TLS handshake that fails for a reason other than the certificate (a server answers `S` and then sends bytes that are not TLS: `EPROTO` / `wrong version number`) is `ssl_failed`, not `other`; a connection test of a server that never answers destroys its socket (at the 10 s connect timeout and at the 20 s route deadline) instead of leaving it open; `docs/operations.md` lists the `source_test` and `source_test_global` labels of `paneloom_rate_limited_total`.
- **A bearer JWT could mint a token that outlives it (security audit L1, JWT path, `token-minting-limits-jwt`):** the reviewer's re-check found L1 only partly closed: a bearer OIDC JWT is actor kind `user`, so no cap applied and a short-lived admin JWT could mint a never-expiring admin token. The JWT's `exp` is now the actor's expiry and the cap applies to every actor that has one: a longer request is `400 expires_after_parent` with `maxExpiresAt`, and an omitted `expiresInDays` gives the JWT's `exp`. A JWT without `exp` is not accepted by the verifier. A cookie session and the static `AUTH_TOKEN` stay uncapped on purpose (the way to mint machine tokens), now written down in `docs/security.md`. Correction to #228: its squash commit message says the role case answers `403 forbidden_role` ("The role ceiling already existed on main; it now answers `403 forbidden_role` with a message"), but that code was removed before merge; the role case answers `403 forbidden`, unchanged. The squash message cannot be rewritten.
- **A token could mint a token that never expires (security audit L1, `token-minting-limits`):** a bearer API token cannot create a token with a higher role (`403 forbidden`, unchanged) or one that expires later than itself (`400 expires_after_parent`, with `maxExpiresAt`); without `expiresInDays` the new token expires with its parent. Sessions, OIDC JWTs and the static token are not capped. Revoking a token still does not revoke its children (out of scope, needs a parent column). Test in `access.integration.test.ts`.
- **Tooltips were clipped by the widget frame (`tooltip-portal`):** the header icons' tooltips (Show as table, Show query, Edit) opened above the trigger inside the shell's `overflow: clip`, so they were cut or invisible, and a long one ran past the shell's right edge. The design-system `Tooltip` now renders in a portal in `document.body` with `position: fixed`, placed from the trigger's box through the CSSOM (above, below when there is no room, 8 px inside the window), follows its trigger on scroll and resize, carries the trigger's `data-theme`, and has `z-index: var(--pl-z-tooltip)` (100, above the modal layer 40). `aria-describedby`, the 500 ms delay, Esc, the exit motion and the focus behaviour are as before. The tooltip of the filter note and of the inspector header no longer have their own placement rules. The layout check hovers the header icons of three widgets (light and dark, 1440 and 390 px) and requires all four corners of each tooltip to be visible (`elementFromPoint`), and now serves every page with the app's CSP and fails on a violation (none). Checked and not clipped: the line chart's hover card (kept inside its plot by `placeTooltip` in `line-chart.ts`), the Dashboard actions menu, the Select, multi-select and date-range popovers.

### Credit line links

- The approved credit line ("Design — dokiart (dokiart.com) · Engineering — Andrii Prisniak") links `dokiart.com` to https://dokiart.com and the engineer's name to the owner's LinkedIn page, in `README.md`, `docs/README.md` (Markdown links) and the Storybook introduction (`target="_blank"` with `rel="noopener noreferrer"`). The visible text is unchanged. The plain-text files (`AUTHORS`, `NOTICE`, the token export README) are unchanged. Two tests pin the URLs.

### Dialog (5 types) and Notice (4 tones) in the design system (`dialog-notice`, part 1 of 2)

- **`Dialog`, `DialogFooter`, `TokenValue`:** the designer's five types (`confirm`, `danger`, `connect`, `upload`, `token`) with her box (`surface-popover`, `border-strong`, `radius-widget`, `shadow-popover`, `space-5` padding, `space-4` gap, 440 and 480 px wide), the header with a Close `IconButton` (none for `token`), the right-aligned footer (Cancel first, the main action last, a `start` slot for "Test connection") and the roles, closing rules and initial focus of each type. Escape closes every type but `token`; the scrim closes `confirm` and `danger`, closes a form only while `dirty` is false, and never closes `token`. The focus trap, the document-level Escape, the focus return, the press-and-release scrim rule and the clone-based exit are the frontend's, moved unchanged; motion rules are in `dialog.css`. The frontend still runs its own `Dialog` until part 2.
- **`Notice`:** `info`, `success`, `warning`, `error` with a Lucide icon, a 2 px left edge in the tone colour, an optional title, no margin, roles by tone (`alert` for `warning` and `error`) and `role="none"`. `status-success` and `status-warning` are read from the data colours with a `TODO(token-export)` fallback until the export has them; a test fails when it does. `TriangleAlertIcon` is new.
- **`MenuItem`:** a `tone="danger"` item shows its icon after the label (at the right).
- **Tests and checks:** dialog and notice tests (roles, focus, closing rules, the clone, footer order, the token value once in the DOM, the `onClose` type test), contrast pairs of the Notice and the Close icon from the token files, a scan of `dialog.css` and `notice.css` for colour, opacity, duration and size literals, the `--z-modal` fallback check; stories for every type and tone in both themes (also over the scrim); a layout check of the dialogs and notices (`layout/components.ts`: widths, 375 px, a tall dialog).

### The animated logo (`animated-logo`, designer 2026-11-17)

- **README:** the designer's animated P (light and dark files in `docs/images/`, committed as she made them) under the `# Paneloom` heading, through her `<picture>` snippet.
- **First-run screen:** the Sources empty state shows the logo inline, once per appearance (on arriving, after "Try again", after the last source is deleted), above the first-run sentence, for any role. Reduced motion shows the finished P at once. The CSP does not change: her `<style>` block moved unchanged to `src/ui/paneloom-p.css` and `style="overflow:visible"` became a class; a test rebuilds her file and checks the hash.
- The literal durations and curves of `src/ui/paneloom-p.css` are the one named exception to "every animation takes its time from a token". No dependency added. See `docs/ui.md`, "The logo".
- Not done, open for the designer: a static P in the top bar and the favicon.

### Documentation

- **`docs/architecture.md`:** how Paneloom works, with diagrams (the parts, a chat turn, a widget run), a real widget and its run response with the compiled SQL, what each part sees, why it is built this way and the main routes.

### New tokens default to 90 days (`token-expiry-default`)

- **Form:** "Expires" offers In 30 days, In 90 days, In a year, Never (in that order), starts on 90 and returns to 90 after each created token; Never sends no `expiresInDays`. The API default is unchanged: omitted means never expires.
- **Created dialog:** "Access token created", the designer's text, the token with a Copy button, and "Role: <role> · expires in <N> days" (or "never expires").
- **List:** each token shows its role and relative expiry, "Expires <date>", and "Expired <date>" once past; a revoked token keeps "Revoked".
- **Tests:** the backend rejects `expiresInDays: null` (`400`).

### Tests

- **Frontend:** the tests that read the mock API's recorded calls right after an action now wait for the call (`api.waitForCalls`, `waitFor`), so they no longer flake under a loaded `pnpm check`.

### Dashboard Copy for AI wording (`copy-for-ai-dashboard-wording`)

- The dashboard text has its own opening line ("Help me understand and check this dashboard. The query and schema of each widget are below; no data is included."); the per-widget text keeps its line.
- `Source:` and `Schema:` are printed once, after the filters line, when every widget shares them; otherwise each widget keeps its own.
- When filters were chosen but the server applied none to any widget, the line is "Filters chosen but not applied to any widget: ..." instead of "No filters applied".
- The copy route's `parts` gains `source` and `schema` (additive; `forAi` and `sql` unchanged). OpenAPI text and `docs/api.md` updated.

### Forms on the new components (`form-components`, part 3 of 3)

- **`src/ui`:** `TextInput`, `PasswordInput`, `TextArea`, `SelectInput`, `FileInput` and `Switch` are built from the design-system parts (`FormField`, `TextField`, `PasswordField`, `FileDrop`, `Switch`); the native select and textarea use `pl-field-native`. The old markup of the three inputs is gone; `Checkbox` keeps its own.
- **Validation policy** in one hook (`src/forms.ts`): a format error on blur, an empty required field on submit, focus on the first invalid control, a server error on its field. Messages are fixed sentences in `messages.ts`.
- **Connect PostgreSQL:** the fields are marked required or optional ("Schema (optional)"), "Connect" is no longer disabled by empty or invalid input, the connection URL is a masked field with "Show password" / "Hide password" and is emptied after a failure; a taken key is the error of Key, with focus on it. **Behaviour change:** the button used to stay disabled until the form was valid.
- **Token form:** "Create token" is no longer disabled by an empty name; the empty name is reported with focus on the field. **Behaviour change.**
- **Sign-in:** "Access token" is a masked field with a "Show token" button; the Sign in button is still disabled while it is empty.
- **Upload CSV:** the form uses `FileInput` (`FileDrop` in a `FormField`) (the states default, dragover, selected, uploading with Cancel, and error), with client checks (one file, `.csv` or `text/csv`, not empty, at most 50 MB) and one message per failure from the table of the design (plain words and what to do, never a code; "Row 7 could not be read..." when the server names the row). A problem of the file is the error of the zone, a taken key or a rejected key or name is that field's error with focus on it, a problem of the server is a notice at the top of the form. "Upload" is no longer disabled by missing input. `test/csv-messages.test.ts` fails for a loader `csv_` code with no message.
- **Settings:** "Send sample values to the model" and "Send category values" are switches that apply at once (optimistic, back on failure, ignored during a save, "Settings saved." and the alert); turning one on while the model is remote asks first in an alert dialog ("Send sample values to <target>?", "Turn on" / "Cancel", focus on Cancel; the owner's decision of 2026-11-16). "Columns to hide" is its own form with "Save hidden columns". `docs/ui.md` describes both.
- **Dialog:** an alert dialog (the privacy question, delete confirmations) also closes when the scrim is clicked (press and release both on it); a form dialog does not, so typed values are not lost.
- **Review fixes:** after a failed submit of Upload, Connect or the token form focus no longer falls to the page (the disabled button dropped it): it goes to the first invalid control (the file input for a problem of the file), else to the first control of the form (`refocus` in `forms.ts`). `Dialog` closes on Escape from anywhere on the page (one document listener; an overlay inside that handled the key, such as a menu, keeps it; only the topmost of stacked dialogs closes). The scrim and the dialog now stack above the top bar (layers are variables `--z-*` at the top of `ui.css`; the top bar was clickable behind the scrim). "Show sample values" on the source overview is a `Switch`, so no screen uses `Checkbox` (still exported). The layout check opens a dialog in Chromium and verifies that the top bar is under the scrim.
- Tasks 3.1 to 3.7 of `form-components` ticked (4.2, the manual pass, is open).

### Dashboard Copy for AI (`copy-for-ai-dashboard`)

- The dashboard menu's "Copy for AI" puts the dashboard title, the opening line and the generation request lines once at the top (they were repeated for every widget), then one line with the dashboard filters the person has chosen ("Filters (...): Stage is won", or "No filters applied"), then the widgets. The filters are sent to the copy route as the inspector's Copy for AI sends them, so the line is what the server applied: no hidden column, no skipped filter, no row.
- A widget whose copy failed becomes the line `Widget "<title>": could not be copied (<class>)` (a class such as "server error" or "query rejected", never a message); the item says "Could not copy" only when every widget failed.
- The clipboard write (Copy for AI and Copy link) starts in the click with a promise-valued `ClipboardItem`, as Safari requires, and falls back to `writeText` where `ClipboardItem` does not exist.
- `POST /api/v1/dashboards/{id}/widgets/{widgetId}/copy` answers an additional `parts` (`{ opening, requests, filters, widget }`, `forAi` in pieces); `forAi` and `sql` are unchanged. OpenAPI and `docs/api.md` updated. No data rule changed: the text still holds no row and no sample, hidden columns stay out, a viewer may copy.

### Designer's answers of 2026-11-16 (`designer-answers-2026-11-16`)

- **Pressed state:** `Button` and `IconButton` scale to 0.98 while pressed, over `--motion-duration-fast` and `--motion-ease-standard`, with no colour change; a disabled one does not scale; with reduced motion there is no transform. Menu items and dashboard cards have none.
- **No sort icon in the widget header:** the "a sort icon will join Show as table" sentences and comments are gone; the order is Show as table, divider, Show query, Edit, and sort stays in the inspector. No code logic changed (the divider never depended on a sort slot).
- **Layout thumbnail:** the whole drawing is `surface-sunken` with a 1 px `border-default` outline and the widget rectangles are filled `border-strong`; the type icon stays `icon-muted` (4.2:1 on the fill in both themes, now tested).
- **Stagger:** five positions, 0 to 4 (`min(i, 4)` x 60 ms, at most 240 ms); widgets after the fifth appear with the fifth.
- **Copy for AI and Version history** stay in the dashboard menu (both work end to end; no change). "Header" means only the top bar: `docs/ui.md` names the row under it the page title row.

### Form components in the design system (`form-components`, designer round 7 point 11, part 1 of 3)

- **Components:** `TextField` (with `state="error"`), `PasswordField`, `FormField`, `Switch` and `FileDrop` (default, dragover, selected, uploading, error, disabled) in `@paneloom/design-system`, with `styles/form.css`, and the icons `EyeIcon`, `EyeOffIcon`, `UploadIcon`, `FileTextIcon`, `CircleAlertIcon` (Lucide; the widget's error state uses the last one). Tokens only: no colour, opacity or duration literal; the Switch's 28 x 16 geometry is five named properties in one rule.
- **Accessibility:** the error line of `FormField` is not a live region and has no `aria-errormessage` (focus goes to the invalid field and its description is read); `required` is `aria-required` and `optional` adds " (optional)" to the label; `Switch` is a native `role="switch"` checkbox with no `aria-checked`; `FileDrop` is operable by keyboard through its native file input (the label is the visible Button) and has one polite status region; `PasswordField` requires `autoComplete`, ends its reveal on focus leaving, on submit and on unmount, and keeps the value only in the input.
- **Decisions to confirm with the designer** (listed in `docs/design-system.md`): an error field in focus has a 2 px `status-error` border (inset, no ring); the Switch thumb colours; the FileDrop `selected` state and an indeterminate progress bar.
- **Tests and checks:** component and CSS tests, the contrast of every pair in both themes (`contrast.test.ts`), a scan of `form.css` for literals, five story files with every state (in the accessibility check). The frontend screens and the backend change follow in parts 2 and 3; nothing in the app uses the components yet.
- Tasks 1.1 to 1.10 of `form-components` ticked.

### CSV upload error carries reason and row (`form-components`, part 2 of 3)

- The `422 csv_invalid` body of `POST /api/v1/sources/csv` gains `reason` (the loader's error code) and, when there is one, `row` (1-based, the header is 1). Additive: the status, `error` and `message` are unchanged, and no cell of the file is in the body. OpenAPI and `docs/api.md` updated; a test over `dataErrorCodes` fails if a loader code is unmapped.

### Small audit findings

- The confirm button of the two dashboard delete dialogs reads "Delete dashboard" (it read "Delete"); the Revoke and source dialogs are unchanged.
- Fast transitions (`--motion-duration-fast`, `standard`) on the hover and focus of `.pl-summary__row`, `.pl-chip__clear` and `.pl-msgbox__field`, the top-bar links and the card menu's reveal. No pressed state.
- **Reduced motion:** the global rule that forced every transition to opacity (`reduced-motion.css`) is gone. Only transitions that move something (bar move, chat panel width, canvas padding, card lift, nav line) are off; colour, background, border and ring changes keep their fast fade. The theme switch cross-fades over fast (View Transitions), and the nav line fades out and in at its new place instead of sliding. Tests pin that no moving transition survives.
- Docs and living specs: Show as table is first, then a divider, then Show query and Edit; a table and a KPI appear like any widget (no draw or growth); `docs/ui.md` names `screens/Dashboard.tsx`.

### Inspector History without Undo when empty

- The History section of the inspector's Edit tab no longer shows a disabled Undo button next to "No changes yet."; docs/ui.md says that only the last chat turn has Undo.

### Assistant panel, frontend (`chat-panel`, designer round 7, part 2 of 2)

- **Ask AI panel** on the left of a dashboard page: 340 px, a `complementary` region named "Ask AI", collapsing to a 48 px strip (`slow`, `standard`, with an unread dot; the choice is kept in `localStorage`, guarded). The conversation is a polite `role="log"`; the person's messages sit on the right on `surface-sunken`; an answer shows steps (a pulsing dot, then a check), a summary of the changes with Undo (`revert` to the version before the turn), and hovering a summary row highlights that widget on the canvas (the `widget-animations` highlight, now held while the pointer stays). Clarifying questions are 2 or 3 buttons whose choice is posted as a normal message; a removal proposal has Apply (the client saves the dashboard without the widgets with `PUT`); `409 version_changed` says "The dashboard changed" with Send again; a failed answer has Retry. The box grows to 8 lines (160 px), Enter sends, Shift+Enter adds a line, the arrow button is inside the field and the source is under it. Under 1024 px the panel is a sheet opened by an "Ask AI" button and closed on send.
- **Selected-widget scope.** A click on a widget's body, Show query or Edit makes it the scope: a chip above the box ("Sales by category ×") and `widgetId` in the request. "Change" on an assumption of the Query tab now puts its sentence in the box.
- **New dashboard** creates the empty dashboard on the source used last (`localStorage`, guarded) and focuses the panel, with the source select and column-based suggestions (`GET /sources/{id}/suggestions`); another source before the first message replaces the empty dashboard.
- **Removed:** the Build screen and the inspector's Refine field (the widget's History stays), "Undo last change" and "Widget updated" of the canvas (Undo is per turn in the panel), `api.generate` and `api.editWidget` (the routes stay on the server). The Edit button is named "Edit <title>" (it was "Edit <title> with AI").
- **Inspector overlay.** The inspector sits beside the canvas only while the canvas keeps 960 px (window minus the panel, up to the page maximum, minus padding and the inspector's 400 px: 1732 px with the panel open, 1440 px collapsed); otherwise it floats over the canvas with `shadow-popover`, not modal, and the canvas does not shrink. A phone keeps its sheet.
- **Design system.** `ChatPanel`, `ChatLog`, `ChatMessage`, `ChatSteps`, `ChatSummary`, `ChatOptions`, `ScopeChip`, `MessageBox` and four icons; stories (`Chat`: expanded, collapsed, a long message) in the accessibility check, tests, motion rules (message enter, collapse, step dot; reduced motion keeps the fade and an opacity pulse).
- **Layout check** now also opens the panel open and collapsed at five widths (a sheet under 1024 px), measures the panel (340 or 48 px), the 160 px box with its send button inside, and the inspector (beside the canvas or floating with a shadow and an unchanged canvas width). It no longer reports content that a scroll container clips on purpose (a table narrower than its columns); the check had computed that and not used it.
- Tasks 2.1 to 2.5 and 3.1 to 3.2 of `chat-panel` ticked.

### Assistant chat, backend and model (`chat-panel`, designer round 7, part 1 of 2)

The server and model half of the assistant panel; the panel itself (frontend) is part 2.

- **Conversation.** Migration `0011_dashboard_messages.sql`: table `dashboard_messages` (one thread per dashboard, `ON DELETE CASCADE`, so it goes with the dashboard and with a source deleted with its dashboards) and the audit `kind` check allows `chat`. `GET /api/v1/dashboards/{id}/chat` (viewer) returns the version and the messages (at most 500, oldest first; the author as `you` and a label, never an id). `POST /api/v1/dashboards/{id}/chat` (editor) takes `{ message, baseVersion, widgetId? }` and answers with one of four outcomes: `changes` (widgets added or replaced, validated, stored as a new version of reason `edit` with the message as its request; pinned fields put back and listed in `restored`), `clarify` (a question with 2 or 3 options), `message` (words) or `propose_remove` (ids; nothing is removed, the client applies it with `PUT`). With `widgetId` only that widget may change. A stale `baseVersion` is `409 version_changed` (before the model is called, and again when the version is stored); an answer still invalid after one repair is `200 { status: "failed" }` and nothing is stored. The model gets the last 12 messages; a dashboard keeps 500. One audit entry of kind `chat` per turn (`GET /api/v1/runs?kind=chat`); `paneloom_runs_total` has `kind="chat"` and `status="conflict"`; `RATE_LIMIT_MODEL` and `MODEL_TOKEN_BUDGET` count it; the slow-request alert leaves the route out like `generate` and `edit`.
- **Empty dashboard.** A dashboard with no widgets was already valid; it is now tested (validator, store, list with `widgetCount: 0`, delete). `GET /api/v1/sources/{id}/suggestions` (viewer) returns up to 4 requests built from the column names of the source (`suggestPrompts`, no model call, no value).
- **Model.** `chatTurn` and the prompts `chat@2` and `chat-repair@2` (new; the first measured run of `chat@1` passed 3 of 9 chat cases, see the entry below; `generate@6`, `repair@6`, `edit@6` and `edit-repair@6` are byte for byte unchanged and the old routes are untouched). One call and at most one repair; the same provider, remote opt-in, budget and trace. `docs/model.md` describes the four answers, the scope and what the model sees.
- **Evals.** Category `chat` and nine cases (72 in all): the first message on an empty dashboard, add to a dashboard, replace the selected widget, the same with a pinned title, an answered question from the history, a missing column, two refusals (not about the dashboard; a widget is selected and a new one is asked for) and a removal proposal; five checks (`chat_outcome`, `widgets_added`, `replaced`, `proposes_removal`, `pinned_kept`) and stored good answers, so the offline run is 72 of 72. The billed run of the new prompt (Haiku, under the owner's cap) is not part of this change and is recorded separately.
- Upgrade fixture generation `0010-v2` and its test (required by the fixture rule); migration-count assertions updated. OpenAPI, `docs/api.md`, `docs/model.md`, `docs/security.md`, `docs/operations.md`; tasks 1.1 to 1.4 ticked.

### Chat prompt `chat@2`, a lenient parser and `paneloom-eval --debug-raw` (`chat-panel`)

- **Prompt.** `chat@2` and `chat-repair@2` (text change; `generate@6`, `repair@6`, `edit@6` and `edit-repair@6` are byte for byte unchanged, checked by a hash of their messages before and after): a name the schema lacks is a question with real columns as options, never words; an answer to the assistant's last question is carried out, not asked again; `text` is plain words with no double quotes; with a selection the widget goes inside `widgets`. One example each, from a library. **Measurement pending**: the causes are not established (no answer text was kept), and the billed run is the owner's.
- **Parser.** Where the strict parse fails it retries after dropping a trailing comma and escaping a quote or a line break inside a string; `invalid_json` names where it broke (a character position, never a piece of the answer). A chat answer without `outcome` but with `widgets` is `changes`; with a selection a bare widget or a widget without `id` is the replacement.
- **Evals.** `paneloom-eval run --debug-raw` writes the raw answer of every failed or repaired run to `<out>/debug-raw.jsonl` (in `.gitignore`, never in the report); `docs/model.md` says what it can hold.

### Chat prompt `chat@3` and a parser that balances brackets (`chat-panel`)

- **Cause (measured from the raw answers of the billed run of `chat@2`, 11 of 30; the effect of this change is pending measurement).** `invalid_json` was bracket imbalance at the end of the answer (one closer too many, or one or two too few, after the last `assumptions` array; the repair call repeated it); a missing column was answered with `message` listing columns instead of `clarification` (5 of 5); three of five answers on an empty dashboard had `"bucket": null` on a BarChart dimension (refused as a type mismatch and as a bucket on a BarChart); two valid answers chose hours where the case asked for a day bucket without saying so.
- **Parser.** `mendJson` also balances brackets with a stack that skips strings: a closer that does not match is dropped, the missing closers are appended in order, an answer cut inside a string is not touched; prose around the JSON and a second value still fail. Shared with `generate` and `edit` (acts only after a strict failure); an answer cut after a complete value is now closed and read.
- **Prompt.** `chat@3` and `chat-repair@3` (`generate@6`, `repair@6`, `edit@6` and `edit-repair@6` are byte for byte unchanged, checked by a hash of their messages before and after, with 0 and 2 earlier clarifications): with a selection the replacement is a top-level `"widget"` (the parser still accepts `widgets` and the widget alone); a question has its exact JSON as an example (library) and an answer that lists alternatives MUST be a `clarification`, and `message` no longer offers alternatives; a dimension that is not a time dimension has no `bucket` key, never `"bucket": null` (the chat code also reads `null` as no bucket). Scripted answers updated, 72 of 72 offline; the request of `chat-add-first-message` now says "day by day".

### Chat prompt `chat@4` and labels as options (`chat-panel`)

- **Cause (measured from the raw answers of the targeted billed run of `chat@3`; the effect of this change is pending measurement).** `chat-clarify-vague` 0 of 5: every answer was a `message` that listed measures to ask for (the rule against it came after the `message` bullet). `chat-person-means-owner` 3 of 5: the two failures were questions whose options were labels ("Owner", "Lead name"); the check wanted column names.
- **Prompt.** `chat@4` and `chat-repair@4` (`generate@6`, `repair@6`, `edit@6` and `edit-repair@6` are byte for byte unchanged, checked by a hash of their messages with 0 and 2 earlier clarifications): the decision comes first (changes, a question, words only for a question about the dashboard or what no data could answer), the `message` bullet follows it, a second library example (a vague request gets a question with 2 or 3 measures), and a message never ends with suggestions. A test pins the structure of the text.
- **Evals.** `options_among` accepts a label: an option equal to a column name after lowercasing and normalising spaces, underscores and punctuation, or containing a column name as a whole word.
- **Parser.** No change: `{"clarification": {...}}` with no `outcome` was already a question; a test pins it, and pins that a clarification next to another outcome is not read as one.

### Chat evals: two clarify cases and a parser that does not mend a cut answer (`chat-panel`)

- **Evals (targeted billed run of `chat@3`, commit 5e83bd0).** `chat-missing-column-no-candidate` 5 of 5; `chat-clarify-ambiguous-column` 1 of 5: in four runs the model added "Leads by owner", reading "person" as the salesperson each lead is assigned to, which is sensible (grouping leads by their own name is pointless), so the case was wrong, not the prompt (`chat@3` and all prompts stay byte for byte unchanged, checked by hash). The case is renamed `chat-person-means-owner` and accepts either a question with 2 or 3 real columns or a turn that adds a widget grouped by `owner`: new checks `any_of` (`of`: alternatives, each a list of checks) and `added_groups_by` (`field`). New case `chat-clarify-vague` ("Show me the best ones." on the CRM dashboard, mirroring `crm-ambiguous`): a `clarify` with 2 or 3 options (the chat keeps at most 3). 74 cases, eleven of them `chat`.
- **Evals.** The billed run of `chat@3` (commit 859f81a) passed every chat case 5 of 5 but `chat-clarify-missing-column`, which got a plain `message` all five times; the leads table has no column resembling a region, so that answer is honest and the case tested the wrong thing. The prompt is not changed (`chat@3`). The case is renamed `chat-missing-column-no-candidate` and accepts `message` or a `clarify` whose options are real columns (`chat_outcome` takes a list of outcomes; new check `options_among`, `values`). New case `chat-clarify-ambiguous-column` ("Split the leads by person": owner and lead name both fit) requires a question with 2 or 3 real columns. 73 cases, ten of them `chat`; the offline run is 73 of 73.
- **Parser.** `parseModelOutput(text, { truncated })`: when the provider says the token limit cut the answer (`finishReason` `length`: Ollama `done_reason: "length"`, OpenAI-compatible `finish_reason: "length"`; the Anthropic provider already rejects `max_tokens`) no mend is applied, so a list cut between two widgets is no longer closed into a shorter dashboard; the strict parse still reads a complete answer. The failure is the new code `answer_cut_off`. Without `length` the mends are unchanged. Prompts are byte for byte unchanged (`generate@6`, `repair@6`, `edit@6`, `edit-repair@6`, checked by hash with 0 and 2 earlier clarifications).

### Top bar, routes, Settings tabs, dashboard cards and header (`app-navigation`, designer round 7)

- **Navigation.** The top bar is the brand, Dashboards and Sources, the primary New dashboard button (editors and admins, every page), a theme toggle (moon in light, sun in dark; until pressed the theme follows the system; the choice is kept in `localStorage`, guarded, and Settings -> General offers System, Light and Dark) and an account menu (name, role, "Signed in with an access token", Settings, Sign out; "static token" is no longer a name). The current section has a 2 px accent line under it that moves between the links, not a pill. Build, Settings and Access leave the bar.
- **Routes.** `#/dashboards`, `#/dashboards/new` (what Build was), `#/dashboards/<id>`, `#/settings/general|data-privacy|access-tokens`. `#/build`, `#/build/<id>`, `#/access` and `#/settings` redirect with `replaceState`, so saved links work and Back skips them. Settings is one screen with the design-system tabs; Access tokens is for admins.
- **Dashboards page** is cards with a grey layout thumbnail (`LayoutThumbnail`), the title, the source, the widget count and the update time; the card's "⋯" menu is a sibling of its link. `GET /api/v1/dashboards` gains `layout` (`x`, `y`, `w`, `h`, `type` per widget) and `widgetCount`, nothing else about the widgets. "Connect data first" with no sources.
- **Dashboard page** has a header: "‹ Dashboards", the title, source, widget count and update time, and a "⋯" menu: Rename (`PUT`), Duplicate (`POST` of the same content titled "<title> (copy)"), Copy link, Copy for AI (the text of each widget), Version history (read-only list), a divider, Delete dashboard. No new endpoint.
- **Design system.** New `Menu`, `MenuItem` (`tone="danger"`, `keepOpen`), `MenuDivider` (menu button pattern: arrows, Home, End, letters, Escape, Tab; enter and exit with `usePresence`), `LayoutThumbnail`, icons `MoonIcon`, `SunIcon`, `TrashIcon`, `LinkIcon`; stories (`Menu` open for the accessibility check, `LayoutThumbnail`, `HeaderIconOrder`).
- **Widget header.** The icons that change the view in place (Show as table) come first, then a divider, then Show query and Edit; the divider only when both groups exist. This replaces the order of 13 to 14 November. There is no sort icon in the header.
- **Page transitions.** The old content fades out over fast and the new fades in over base with a 4 px rise; a theme switch cross-fades with View Transitions; reduced motion is a fade over fast, no rise, the line appears in place, the theme switch is plain.
- The layout check opens `#/dashboards/<id>`. Not done here: the `docs/spec.md` sentence of task 5.1 (owner's file).

### `usePresence` cannot leave an element mounted

- A closing element now also unmounts on `animationcancel` and after the element's own animation duration plus delay plus 100 ms (`--motion-duration-fast` when it cannot be read); a child's cancel is ignored, so a closed menu does not stay in the document when `animationend` never fires (an ancestor with `display: none`, a hidden tab).

### Deleting a source deletes its dashboards, backend (`source-delete-cascade`, designer-round-7, C 1 of 2)

- `DELETE /api/v1/sources/{id}?dashboards=N` deletes the source and its `N` dashboards (with versions) in one transaction; a different number answers `409 dashboards_changed` with the current `{ id, title }` list and deletes nothing; without `dashboards` a source that has dashboards still answers `409 source_in_use`. The row lock on the source makes a dashboard created meanwhile wait, so the count cannot go stale inside the transaction. A CSV source's dataset is dropped after the commit and idempotently; a failure no longer fails the request, it logs an `error` with the source and dataset ids (an orphan dataset, never a dashboard without data).
- New audit kind `delete`: one entry for the source and one per dashboard, with the actor; `GET /api/v1/runs?kind=delete` is valid. Migration `0010_audit_delete.sql` widens the `kind` check of `audit` (a brief lock on the table, which is small).
- `GET /api/v1/dashboards?sourceId=` lists the dashboards of one source. The dialog, the danger button and the source row menu come in part 2.

### Deleting a source deletes its dashboards, the dialog and menus (`source-delete-cascade`, designer-round-7, C 2 of 2)

- **Design system.** `Button variant="danger"` (sizes m and s): `status-error` fill, `status-error-hover` on hover, `text-on-accent` text, disabled like the primary; only the confirm button of a destructive dialog. Story `Danger` in both themes; a test holds its text contrast at 4.5:1 or more (and the danger menu item's on the popover surface).
- **Source row.** An admin's row has a "⋯" menu ("Actions for <name>"): View data, a divider, Delete source (danger tone). The red "Delete" button of the row is gone, and so is the red outline of the frontend's `danger` button: the Revoke button of an API token is a plain button now; the confirm buttons of the delete and revoke dialogs are the danger `Button`.
- **Deletion dialog.** Titled "Delete <name>?", it lists the dashboards that go with the source ("3 dashboards use this source and will be deleted too:", scrolls after six, at most 100 titles then "and M more"), says that a CSV's uploaded data goes too, and its button reads "Delete source and 3 dashboards" (singular for one, "Delete source" for none). It sends `?dashboards=N`; on `dashboards_changed` it shows the new list and "The dashboards changed. Check the list and confirm again." Focus starts on Cancel; Escape and Cancel send nothing. `ApiError` keeps the body of the answer.
- **Dialog exit.** Dialogs fade out over fast with the exit curve (follow-up from the widget animations); focus returns to the opener at once.
- **Accessibility job.** The axe run waits for entering animations to finish (an open menu was sometimes measured mid-fade, once failing the job on `menu--open`).
- **Fix.** The account menu of a static token showed "Admin" twice (name and role); a role equal to the name is shown once.

### Widget animations (`widget-animations`, designer round 7)

- Motion, with tokens only (a test fails on a literal duration or `cubic-bezier(` in a design-system or frontend stylesheet; the 1200 ms highlight hold is `HIGHLIGHT_HOLD_MS` in the canvas code). Widgets fade in and rise 4 px when ready, staggered 60 ms in layout order (at most four steps) when ready together, never held back; a chart draws once (a line with its dashed segment left to right, bars from the axis) when a dashboard is assembled or opened, a table and a KPI only fade in; new data after a filter or a refine fades in without a redraw; a skeleton cross-fades to its content; chart and table cross-fade; a sort moves the bars (design-system `BarChart`); menus, popovers and tooltips fade (menus move 4 px from the trigger) and stay mounted for their exit; the inspector slides in while the canvas shrinks in step and leaves with a fade; a dialog scales from 0.98 to 1 over a fading scrim; a widget changed through the chat gets an `accent-wash` highlight (in, 1200 ms hold, out) separate from selected; hover, press, focus, checkbox and tab underline change over `--motion-duration-fast`.
- Reduced motion: every keyframe animation has its own variant (opacity over fast, no shift, scale, draw, growth, slide or stagger); a sort is a cross-fade; the canvas width changes at once. The global rule that limits transitions to opacity makes colour and focus changes instant under reduced motion (accepted by the owner).
- New in `@paneloom/design-system`: `usePresence`, `useReducedMotion`, `animates`; `WidgetShell` props `appear`, `staggerIndex`, `highlight`, `onHighlightEnd`; `draw` on `LineChart` and `BarChart`; `Motion` stories (at rest, played by a button). Not done: the exit animation of the dialog (its six call sites unmount it themselves), and animations that belong to `app-navigation` and `chat-panel`.

### Token export 2026-11-16, motion tokens and reduced motion (`motion-tokens`)

- The designer's export of 2026-11-16: the new colour token `status-error-hover` (light `#951E42`, dark `#F48CA4`) and a new collection `motion` (`motion.json`): durations `--motion-duration-fast|base|slow|chart`, `--motion-stagger` and easing curves `--motion-ease-standard|enter|exit`.
- The converter accepts `$type: cubicBezier` (four finite numbers, x values from 0 to 1, written `cubic-bezier(a, b, c, d)`; anything else is an error that names the token) and drops the root `motion` from the name, as it does for `dimension`.
- With `prefers-reduced-motion` the progress bar no longer shows a static 30% / 93% bar: it stays full width and pulses in opacity over 2 s, and transitions are limited to opacity over `--motion-duration-fast`.

### Widgets keep their grid height (layout fixes)

- A standalone table is as high as its grid cell (`h` rows) and shows the rows that fit, with "All N rows" for the rest: it used to measure its own height, so it grew to show all 100 rows and moved its neighbours. A 2-row KPI card is the compact card (a default card needs its 3 rows for the sparkline, and made its row, and every widget spanning it, taller). The note beside a KPI's change is cut with an ellipsis and its tooltip is the whole text (it stuck out past the card); a line chart draws in a box that is out of the flow.
- A layout check in CI (`pnpm --filter @paneloom/storybook layout`, in the `a11y` job): the built canvas, a fake API, four widths, both themes; a widget must be exactly its grid height and nothing may stick out past it.

### The date filter (`date-range-filter`, the control)

- A `date_range` Filter is drawn with the designer's date filter: the trigger "Per widget", presets (Last 7, 30, 90 days, This month, Last month, This quarter, Year to date, counted from the viewer's day), a one-month calendar (Monday first, six rows, the data's bounds), and a custom range of two clicks and "Apply". New design-system components `CalendarDay`, `Calendar`, `DateFilterPopover`, `DateRangeFilter` with the keyboard and ARIA pattern of a date-picker dialog, stories in both themes.

### A list filter only on a column with few values (`designer-round-6`, part c)

- The schema now carries how many distinct values a column has (`distinct`: the planner's statistics in one query, and for a column with no estimate or one between 25 and 100 an exact count bounded to 51, 2 s per column, 10 s and 40 columns in all; a hidden column none; asked for by the generation route only). The prompt (version 6) tells the model a `select` or `multiselect` Filter is only for a column with at most 50 values, to say so in the assumptions of the widget it would have controlled, or in a clarification when the whole request is that filter; the validator reports `filter_too_many_values` for a generated dashboard that does it anyway, and the repair retry asks the model to leave the Filter out. A stored dashboard is not re-judged. Three eval cases (63 in all): a filter on the lead name must be left out and said so, one on the stage stays, a request that is only the lead-name filter gets a clarification. The run is recorded in `docs/eval-runs/filter-value-limit-rule` (`claude-haiku-5-5`, 5 repeats, about 2.8 USD): 281 of 300 before, 292 of 315 after, the three new cases 5/5, 4/5 and 5/5, three drops of one run tolerated. `paneloom-eval compare --require-gain` now accepts a change that adds new cases without a gain on the common cases when every new case passes at least 4 of 5 runs (the owner's rule, 2026-11-16).

### A date range replaces the period (`date-range-filter`, server and run side)

- **A change of meaning.** A `date_range` Filter used to be added to a widget's own conditions; it now replaces the period the AI chose: on a widget with a period the period is removed and the range is applied on the widget's own period column, a widget with no period but with the Filter's column is filtered on it, and any other widget is skipped ("Not filtered by <label>"). Stored Filters and the request format are unchanged. The run says which range ran (`dashboardFilters.applied[].period`) and the header, the period-outside-data state and the Query tab's Period show it. A date Filter's own run is now one `min`/`max` aggregate (no list of dates) returning `dataBounds`.
- A KPI card under a range with both ends shows the measure over the whole range and compares it with the previous period of the same length (`comparison`: one cheap aggregate, two for a card with a time bucket); with no previous value it says "No comparison". Without a range nothing changes. The calendar controls come in the next change.

### One natural order for values (`designer-round-6`, part b)

- An enum column's values are in the enum's own order (introspection reads `pg_enum.enumsortorder`; the run result carries it as `enumOrder`; nothing goes to the model). Numbers sort by size, dates in time, other text A to Z. Filter lists and a bar chart's "Natural order" use the same rule; the bar chart's direction toggle reverses it, and categories with no value are last in either direction. A bar chart sorted by its measure keeps the order of its rows.

### A cut filter list holds the first values, A–Z (`designer-round-6`, parts a and d)

- A Filter's run is ordered by its column ascending, whatever its stored query says, and asks for one row more than its limit: more than the limit means the list is cut (`truncated`). The extra count query and `valuesTotal` of the previous change are gone. The note under a cut list reads "Showing first 50 values, A–Z", on its own row under a divider. The SQL of such a run (Query tab, Copy SQL, audit) says `ORDER BY ... ASC` and a `LIMIT` one above the Filter's limit, because that is what ran.
- The label stays inside the Select field ("<label>  <value>"), as designed.

### A cut filter list says so (`filter-values-limit`)

- A Filter that lists as many values as its limit now counts its column's distinct values (one extra query, same time budget, never fails the run) and, when there are more, ends the list with "First 50 of 312 values". The trigger is unchanged; a search in the list is a possible next step. The owner decided that a Filter's default limit stays as it is (50 in the examples): no prompt or model change.

### A Filter lists every value (`filter-distinct-values`)

- A Filter's query has no measure, so it was not grouped and `limit` counted rows: on the crm seed a Stage filter at limit 50 offered only "new". A Filter now runs as `SELECT DISTINCT`, so `limit` counts values. Other widgets, including a table of records, are compiled as before. The adapter's `compile` takes `{ distinct }` and the conformance suite has a 19th check, `compile.distinct`.

### Dashboard filters, new components (`filter-components`, `designer-round-5`)

- The `Filter` widget is drawn with the designer's new components, in a bar above the grid: a single choice (`select`) is a menu that applies at once with "All" first, several (`multiselect`) a popover with "Select all", "Clear" and "Apply". Values are alphabetical. The bar shows "Applies to N of M widgets" and "Reset" on the right; each filter has a pencil that opens its inspector; a row only a filter covered is closed in the grid.
- New design-system components `FilterTrigger`, `FilterSelect`, `FilterMultiSelect`, `FilterOption`, `FilterBar` with stories in both themes and keyboard tests.
- The new `border-control` token is used on fields, selects, the segmented control, checkboxes, filter triggers and the secondary button (disabled keeps `border-default`); modal dialogs sit on `surface-scrim`.

### Colour export 2026-11-15

- The designer's new colour export replaces the old one: new `border-control` and `surface-scrim` tokens, dark `text-subtle` lightened to #94918A (4.74:1 on the popover surface), a description on every token, uppercase hex. The three allowlisted dark tooltip contrast findings are gone; the allowlist is empty.

### One table mode for every chart (`chart-table-one-mode`)

- A line chart's "Show as table" is the same design-system table as a bar chart's: full width, right-aligned numbers, "All N rows" and "Show as chart". Both tables stay inside the widget's height and scroll (a 6x4 line chart with 13 rows used to grow to 648 px).

### Designer round 4, part one (`designer-round-4`)

- A cancelled widget is the centred empty state: "Query cancelled", "You stopped it after 4 s." and Retry in the footer, instead of a ready card saying "Cancelled.".
- The date column of a weekly chart table is headed "Week of".
- Tests for what was already right: the "Show as table" tooltip, the "N columns hidden" note for columns cut by the cap of 8, and a cancelled refine leaving the widget as it was.

### Accessibility check in CI (`design-system-a11y-ci`)

- CI job `a11y` runs axe-core (WCAG 2.2 AA) over every Storybook story in the light and dark themes, offline, with pinned dependencies and a reviewed allowlist that fails on new and on stale entries. One finding is a story fix (`BarRow` shown outside a list); one contrast pair (dark tooltip title and note, 4.45:1) is reported to the designer.

### Dates in chart tables (`chart-table-dates`)

- The table view of a line or bar chart writes a bucketed date like the axis and tooltip, with the year: "1 Dec 2025" (a week by its start day), "Dec 2025", "Q4 2025", "2025", "1 Dec 2025, 14:00" for an hour; it was `2025-12-01`.

### Designer round 3 (`designer-round-3`)

- The line chart tooltip colours the values of the series beyond the threshold in `data-semantic-threshold` and says it in one note ("Team B, Team C above target 24 h"), replacing one note per series.
- The filter note's reason for a redacted column reads "<label> isn’t in this widget’s data" (wording only; the server's rule is unchanged).
- A bar chart has the header "Show as table" button; it shares one view state with "Show all", which now lives in the widget frame, so the table view no longer resets when the widget's props change.

### The model's reading of a period (`period-reading`)

- A widget can carry `periodReading` `{ said, chose }` (1 to 40 characters each), written by the model when the request names a period that can be read two ways ("February" as 2025); the generation prompt asks for it in that case only (so the prompt text changes and needs an eval baseline), the validator takes it as safe text and refuses it on a Filter, two eval cases (`crm-period-ambiguous-month`, `crm-period-stated-year`) check it. The empty state "This period is outside the data" adds "AI read “February” as 2025." when it is present. No value from the data is in it. A person has no direct way to change a period (the Change button asks the model, whose replacement widget has its own reading or none), so nothing else drops it.

### The period outside the data (`empty-period-state`)

- An empty result whose period lies wholly before or after the data's bounds shows, centred, "This period is outside the data" and "Data covers 3 Jan – 25 Mar 2026." with "Change period" in the footer; any other empty result keeps its condition title and month range. `WidgetShell` takes `emptyCentred`. The reason for the period ("AI read “February” as 2025.") is the separate change `period-reading`.

### Line chart follow-ups (`line-chart-followups`)

- The X axis writes the year only on the first label and where it changes (`xYears`), none inside one year; two partial ends read "First and last weeks are partial · data 3 Jan – 25 Mar"; the Y scale's top is the nearest of 1, 2, 2.5, 5 × 10^k not below the largest value (47 gives 50; four or five steps); `variant: "area"` is drawn as a plain line; a LineChart with several measures in fewer than 4 rows is `layout_too_small` (the catalog description and `catalog.v2.json` gain a sentence, so the prompt text changes; the small size still draws the first series for dashboards saved earlier); "Show as table" is an icon button in the widget header (`WidgetShell` `tableToggle`; the glyph is provisional).

### Dashboard filters: the header note (`filter-not-applied-note`)

- A widget a chosen dashboard filter was not applied to (`column_not_in_table`, `column_hidden`, `type_mismatch`) shows "Not filtered by <label>" in its header with a tooltip of the reasons; `not_a_target` shows nothing. The interim body note is removed. `WidgetShell` takes `filterNote`; the `Tooltip` takes several lines. A `type_mismatch` skip now carries `columnType` (a type name, never a value; `other` when the source has no logical type, which reads "<label> does not fit this column"). The frontend passes no period to the shell today, so the note stands alone in the header. The `column_hidden` wording is provisional until the designer answers.

### Line chart colours (`series-colour-swap`)

- The designer's new token export swaps `data-series-4` (Iris) and `data-series-5` (Moss) and strengthens the dark `data-threshold-hatch` to `#F0A0404D`. A `LineChart` with a threshold skips colour slot 2 (lines, legend, end ticks and tooltip swatches use 1, 3, 4, 5) and now draws the threshold with up to four series; the tooltip's breach note names the series ("Beta: above target 24 h"). Design system only: the catalog has no threshold prop, so no widget changes and the prompt does not change.

### Fix: a title change is saved once (`title-saved-once`)

- The title field of the Edit tab saved twice when Enter was followed by a blur during the save (the busy field is disabled and loses focus): two versions and two History entries. A commit while a save is in flight now does nothing

### Dashboard filters on the server (`server-side-dashboard-filters`, frontend)

- A Filter widget's choice re-runs its targets with the filter (after 300 ms, aborting runs in flight, four at a time); `narrow()` is removed, so a KPI follows a filter whose column is not in its result. A widget the server could not apply a filter to is marked "<label> does not apply to this widget"; "Applies to N of M widgets" comes from the runs; Query details has a "Dashboard filter" row; Copy for AI and Copy SQL carry the filters. A multiselect has no "(No value)" option

### Dashboard filters on the server (`server-side-dashboard-filters`, backend)

- A run and Copy for AI accept `{ filters: [{ filterId, value }] }`; the server reads the column, control and targets from the stored Filter widget and adds the condition to the widget's query as a bound filter where the widget's table has the column (even if the result does not), the type fits and the column is not hidden. The result says what was applied and skipped (`dashboardFilters`); the extras and notes follow the filter; the stored widget is unchanged; no model sees a filter. `@paneloom/data` exports `isHiddenColumn`

### Frontend: the design-system line chart (`line-chart-redesign`, frontend)

- The line chart is the design-system `LineChart`: dates as "12 Jan", a dashed partial segment with a hollow point and a tooltip with the data's dates, a hover and keyboard tooltip, end labels or a legend by the width (none for one series), at most four series ("Showing 4 of N series"), one series at the small size (a widget of at most three rows). The partial note reads "Last week is partial · data until 25 Mar". The "Show as table" toggle stays. The own SVG chart and its colours and dashes are removed

### Spec: x label step (`line-chart-x-label-step`)

- The X labels use the smallest step at which no two 64 px boxes overlap (the merged wording said largest)

### Design system: LineChart (`line-chart-redesign`, design system)

- `LineChart`, `LegendItem` and `ChartTooltip`: 1 to 4 series (at most four drawn), dates as "12 Jan", a dashed partial segment with a hollow point, a hover and keyboard tooltip with a crosshair, a legend or end labels, an optional threshold, 6x4 and 4x3, light and dark, with stories. Pure rules exported: `niceScale`, `xLabelPlan`, `segmentsOf`, `placeTooltip`, `endLabelYs`, `breaches`

### Run result: dates of a partial bucket (`line-chart-redesign`, backend)

- `partialBuckets` also carries `from` and `until` (the first and last day of the filtered data, ISO, UTC) when its first or last bucket is partial; from the extra aggregate that already exists, no new query

### Data-quality notes: order by measure (`data-quality-order`)

- For an average the 0-or-less rows are asked for whatever notes are known and shown first (non-positive, missing, repeats); for a sum or a count the order stays missing, repeats, non-positive and a sum still skips the query when two notes are known. The avg text reads "23 tickets have resolution minutes of 0 or less"

### Data-quality notes on the canvas (`data-quality-notes`, frontend)

- A widget shows up to two data-quality notes in the order missing values, repeating ids ("Ticket no repeats: 400 rows, 380 distinct"), non-positive rows ("23 tickets have a resolution minutes of 0 or less", "2 tickets have a negative amount"); the partial-buckets note stays separate and a KPI card still shows one line. Shown to people only: not sent to a model, not in Copy for AI, not audited

### Data-quality facts in the run result (`data-quality-notes`, backend)

- The run result can carry `repeats` (id-like columns of the widget's table that repeat, with rows and distinct counts) and `nonPositive` (rows of an avg or sum field that are 0 or less or negative), found by at most two extra aggregates after the main query within its remaining time. Counts and a column name only; hidden and personal columns are never compared; no prompt change. `@paneloom/data` exports `idLikeColumns`

### Eval: two cases no longer reject correct answers (`fix-strict-eval-cases`)

- `crm-created-in-month` also allows `between` on `created_at` (the value is still guarded by `result_scalar` in execute mode). The checks `has_component`, `limit_at_most` and `result_values` take `component` as a string or a list (any of them), checked when a case file loads, and `infra-top-3-cpu-hosts` accepts a `DataTable` or a `BarChart` while keeping `limit_at_most` 3 (a limit of 6 is still caught). Eval-only: no prompt text changed and no committed run record edited; the next owner run is the new baseline.

### Bar chart money: one format per chart (`bar-money-per-chart`)

- A bar chart's value labels in the source's currency share one format, like a table column: if the largest absolute value among the labels is 1,000 or more no label shows fraction digits, otherwise all show the currency's digits; its "Show all" table follows the same rule. This replaces the per-label rule for bar charts; a KPI card keeps its own.

### Money formatting by size (`choices-copy-and-money-format`, part 3)

- A KPI card and a bar label in the source's currency show fraction digits only under 1,000 ("€12.50", "€1,344,500"; rounded, not truncated; `decimals` still wins). A table currency column uses one format for the whole column: the currency's digits for every value when any value has a fraction, otherwise none. The line axis keeps its rule.
- A shortened KPI value has a tooltip with its exact value, reachable with the keyboard, and the Query tab's Result row shows it ("1 row · €1,344,500.00"); one row now reads "1 row", not "1 rows".

### Design system: the KPI value's exact-value tooltip (`choices-copy-and-money-format`, part 2)

- `KpiCard` accepts `valueTitle`, the exact text of a shortened value. When it differs from `value`, the value gets a tooltip with it and takes the keyboard focus (with the control focus ring); otherwise nothing changes and there is no extra tab stop. Nothing passes it yet (the money formatting follows).

### Copy for AI groups the choices; an unknown author reads "Set manually" (`choices-copy-and-money-format`, part 1)

- The copied text lists a widget's choices in up to two groups instead of marking each line: "Set by the user (keep):" (what is pinned) and "AI assumptions (check):" (everything else), from the same rows as the Choices list (`choiceGroups`), without any name; an empty group is left out and the period row stays out.
- In the Query tab's Choices a pin whose author is unknown reads "Set manually" (it read "Set by a person").

### Source currency: the backend (`source-currency`, part 1)

- A source has an optional `currency`, an ISO 4217 code (migration `0009`), set when a source is created (PostgreSQL and CSV) or changed by an admin with the new `PATCH /sources/:id` (`{ currency }`, the one field a source can change); every source route returns it, and the run result of a widget carries it so the widgets can format money values (the frontend follows). A code is valid when `Intl.supportedValuesOf("currency")` knows it.

### Sort by: names a person reads (`sort-by-and-labels`, follow-up)

- The options of "Sort by", the history text and the Choices row now name a measure or a category as a name ("Lead count", "Owner") and not the raw alias ("lead_count"); a table column keeps its own label. "Sort: Lead count, highest first", history `Set "Owner, descending"`.

### Sort by, empty-category labels and the focus ring (`sort-by-and-labels`, frontend)

- The Edit tab's Sort is "Sort by": a select of what to sort by and an icon toggle for the direction (hidden for "Natural order"). It writes `query.orderBy` (and a bar chart's `categoryOrder`: `value_desc` for its measure descending, `natural` otherwise; a table's `props.sort`); `categoryOrder` keeps its two values. A bar chart's sort is pinned by `/query/orderBy` and `/props/categoryOrder`.
- A category with no value reads "(No owner)" (or "(No value)") instead of "(empty)", in the subtle text colour in a bar row and a table cell. An AI refine reads `Refined: "<request>"` in the history. The control "Change" focuses shows the focus ring even after a mouse click.
- The Period row of Choices reads "Period: Created at, 1 to 28 Feb 2025" (the field as a person reads it, the dates as in the empty title), and the notes under a widget have the same spacing under every kind of widget.

### Source currency: the frontend (`source-currency`, part 2)

- Money values (`format` or `yFormat` `currency`, a table column of type `currency`) are formatted in the source's currency, for example "$1,344,500.00"; a widget's own `unit` still wins and with neither the plain number stays. A line chart's value axis drops the fraction digits from 1,000 up.
- Sources: an admin sets a currency on the add forms (PostgreSQL and CSV) and per source with a select that saves at once (the common codes first, then every other code); other roles see it as text.

### Source currency: the backend (`source-currency`, part 1)

- A source has an optional `currency`, an ISO 4217 code (migration `0009`), set when a source is created (PostgreSQL and CSV) or changed by an admin with the new `PATCH /sources/:id` (`{ currency }`, the one field a source can change); every source route returns it, and the run result of a widget carries it so the widgets can format money values (the frontend follows). A code is valid when `Intl.supportedValuesOf("currency")` knows it.

### Design system: sort icons, subtle empty-category labels, the ring after programmatic focus (`sort-by-and-labels`, design system)

- New `SortDescIcon` and `SortAscIcon` (Lucide `arrow-down-wide-narrow` and `arrow-up-narrow-wide`) for the sort direction toggle. `BarChartRow` and `BarRow` take `empty` (the category label is drawn in the subtle text colour, the bar unchanged) and a table cell value can be `{ text, muted: true }` (also subtle).
- A `Button`, `IconButton` or `SegmentedControl` segment with `data-focus-ring` shows the focus ring when it has focus, for focus the code moves (a mouse click leaves `:focus-visible` unmatched). Nothing uses these yet (the Edit tab and the charts follow).

### Empty results and data notes: the canvas (`empty-results-and-data-notes`, part 3)

- An empty run is now the widget shell's `empty` state: the title names the condition ("No leads from 1 to 28 Feb 2025"), the subline gives the data range ("Data covers Jan–Mar 2026") and "Change period" opens the Query tab at a new Period row of Choices. A result a dashboard filter narrows to nothing, and a Filter widget, keep their old look.
- Under a widget: "The first and last weeks may be partial" for a line chart whose edge buckets are cut (no chart marker yet), and "<missing> of <total> <table> have no <field>" for a sum or an average with missing values (the KPI note, or a note under a chart or table).

### Design system: the empty state's title and action (`empty-results-and-data-notes`, part 2)

- `WidgetShell` accepts `emptyTitle` (default "No rows for this period") and `emptyAction` (`{ label, onClick }`, default the "Widen to last 90 days" action), so the empty state can name the condition and offer "Change period". Nothing uses them yet (the canvas follows).

### Empty results and data notes: catalog and backend (`empty-results-and-data-notes`, part 1)

- `@paneloom/catalog` writes the empty title of a query (`emptyTitle`: "No leads from 1 to 28 Feb 2025 where stage is won"), the data range (`dataCoversText`: "Jan–Mar 2026") and finds a query's period (`periodOf`); `choiceRows(widget, { period: true })` adds a derived Period row for the Query tab.
- The run result can carry `dataBounds` (an empty result with a period), `partialBuckets` (a line chart with week, month, quarter or year buckets) and `missing` (sum and avg fields with missing values). Each comes from at most one extra single-row aggregate query in the same source call, with the run's timeout, limit and cancel signal, no extra budget unit or audit row; a failed extra query never fails the run. The widget's own SQL in the result is unchanged. The notes and the empty state in the UI follow.

### The Query tab lists Choices (`query-choices`, part 3)

- "Assumptions" is now "Choices": the AI's assumptions, the generated direction lines and one row for each pinned Title and Sort, every row with a badge that says who made the choice ("AI", "You", "Set by <name>", or "Set by a person" when no one is known) and, for editors, a "Change" button that opens the matching field. A person's name is shown to everyone who can open the dashboard.

### Choices: the rows and the actor of a version (`query-choices`, part 1)

- `choiceRows(widget)` in `@paneloom/catalog` lists everything a widget rests on with its source: the stored assumptions and unpinned direction lines are the AI's, a pinned direction, Title or Sort is a person's. Copy for AI now has a "Choices:" section where each line ends with "(AI)" or "(set by a person)", never a name.
- Migration `0008` records the actor (`actor_id`, `actor_kind`, `actor_label`) of every new version (create, generate, save, edit, revert). `GET /dashboards/:id/widgets/:widgetId/choices` says, for each pinned path, who pinned it: `{ you, label }` or `null`; no actor id leaves the server, and a label that holds an `@` (an identity provider may put an address in `preferred_username`) is cut before it when it is written on a version. The Query tab and the badge follow in later changes.

### Design system: ChoiceSource (`query-choices`, part 2)

- New `ChoiceSource` badge (`who` `ai` or `you`, optional `label`) with a story and tests, including its contrast in both themes. Nothing uses it yet (the Query tab follows).

### The Edit tab: Settings, pins and History (`edit-tab-settings-and-pins`, part 3)

- The Edit tab is now "Refine this widget" (the AI field, button "Refine"), "History" and "Settings". Settings changes a widget by hand, saved at once: Title, "Which change is good" (a segmented control, per delta column for a table) and Sort (a bar chart's category order, a table's sort). Each field has a pin toggle; an edit pins its field so later AI edits keep it.
- History lists this widget's versions with who and when, and Undo restores this widget from the version before its latest entry without touching other widgets (no redo).
- The Direction select left the Query tab; the generated direction line there now has "Change" for editors, which opens the matching Settings field. The canvas "Undo last change" records the undo in the widget's history.

### Design system: SegmentedControl, pin and undo icons, IconButton tooltip (`edit-tab-settings-and-pins`, part 2)

- New `SegmentedControl` (a radiogroup with arrow-key selection), `PinIcon`, `PinFilledIcon` and `UndoIcon`, and an optional `tooltip` on `IconButton` for a toggle whose tooltip says its state while its name stays fixed. Stories and tests; nothing uses them yet (the Edit tab follows).

### The pin contract and the change record (`edit-tab-settings-and-pins`, part 1)

- `pinned` also accepts `/props/columns/<field>/polarity`, the direction of one `delta` column of a `DataTable` (an error where the widget has no such column); an AI edit restores it like the other pins, and drops the pin when the model removed the column. The dashboard version does not change. The JSON schema and `docs/catalog.md` follow.
- Migration `0007` adds `dashboard_versions.change`. `PUT /dashboards/:id` and `POST /dashboards/:id/revert` accept an optional `change` (`widgetId`, `action` `edit` / `pin` / `unpin` / `undo`, `field`, a short `value`); `GET /dashboards/:id/versions` returns `widgetId`, `change` and the cut `request` for each version, and `?widgetId=` limits it to the versions that changed one widget and the generation that created it. The inspector's history and the Settings section follow in later changes.

### Fix: a date-only value on a timestamp column names the whole day (`fix-period-end-on-timestamps`)

- A period such as `between "2025-02-01" and "2025-02-28"` on a `timestamp` or `timestamptz` column used to read the end as midnight and drop most of the last day. The compiler now writes `>= start AND < end + 1 day` for `between`, `< next day` for `lte` and `>= next day` for `gt` when the value is date-only. `date` columns, values with a time, `lt`, `gte`, `eq` and `9999-12-31` are unchanged; Query details and Copy for AI keep "from ... to ...". Dashboards with such a period now include their last day.

### A category with no value is labelled (`label-empty-category`)

- A bar for a `NULL` category (for example leads with no owner) had an empty label, tooltip and accessible name. It now reads `(empty)`, as do text cells of a table and of the "Show all" table, the x label of a line chart point with no value (and its table view) and the matching option of a `Filter` widget. Number, date and delta cells keep their display. Frontend only: the data stays `NULL`, nothing sent or copied changes.

### Eval gate: tolerated drops (`relax-eval-gate`)

- `paneloom-eval compare` no longer blocks on a case that lost exactly one run at the same repeat (5/5 to 4/5) or that was at most 1 of 5 before; every other drop still blocks, and `--require-gain` and the one re-run stay (the re-run is judged by the same rule). Tolerated drops are printed apart, in the output and in `compare.md`. `docs/model.md`, the pull request template and the CI step name follow. No committed run record is changed.

### A low-confidence widget carries a reason, and the direction line comes from the field (`low-confidence-reason-and-polarity-line`)

- `@paneloom/catalog` exports `LOW_CONFIDENCE` (0.6, used by the frontend). A new opt-in validator option `requireReason` makes a widget below it with no assumptions invalid (`missing_assumptions`, a `Filter` exempt); it is on for the widgets the model produces (generation, edit and their repairs) and off for stored documents, so old dashboards stay readable.
- The "Direction ..." line in Assumptions and in Copy for AI is generated from `props.polarity` (a KpiCard) and from each `delta` column (a DataTable), so it is always current. It has no "Change" button; the Direction control changes a KpiCard direction. The one old model-written sentence "Direction unclear: a rise is not marked as good or bad." is hidden on a KpiCard or DataTable; other stored text is shown as written.
- Prompt: the model no longer writes the direction in `assumptions`; prompt versions are 5. The eval check `polarity_neutral_when_unclear` no longer needs a note about the direction. Measurement pending the owner's yes.

### Prompt: decline a request for the future (`decline-forecast-requests`)

- Where the prompt allows a question, the system text now tells the model that a request to forecast, predict or project values of a period that has not happened (or anything the stored rows cannot contain) is not answered with a dashboard of past values: it replies with one clarification that says the data holds only what has happened and offers what it can show instead. One example, from a library. Where a question is not allowed, and for requests about the past or the present, nothing changes. Prompt versions are 4. No catalog, validator or contract change. **Measurement pending** (the billed eval run needs the owner's yes).

### Category values by default (`default-samples-for-naming-columns`)

- Even with sample values off, the model now gets the distinct values of category columns (a text column with at most 20 distinct values of at most 64 characters, read from the first 10 000 non-null rows), so it can write a filter that matches the data instead of guessing (`"cpu_usage"` for `cpu_percent`). Never for hidden columns, columns the default redaction pattern matches, or columns whose name suggests personal data, free text (subject, body, description, comment, note, message, text, title, summary, content) or people (owner, assignee, agent, manager, rep, author, reviewer, approver ...). Postgres and CSV.
- **This sends more data to the model by default.** A new setting `categoryValues` (default on, migration `0006`) is changed by an admin in Settings ("Send category values"); Settings says under "Where your data goes" whether they are sent. `introspect` gets a `values` option; the prompt data block gets `values`; `describeEgress` reports `categoryValues`. A new upgrade fixture generation `0005-v2` backs the migration. `paneloom-eval`: every case sends the category values of its seed by default (`--no-category-values` runs without them); the ten `infra-*` metric cases no longer need `includeSamples`.

### The request is visible to everyone who can open the dashboard (`share-request-with-viewers`)

- "Copy for AI" holds the request lines (the generation request and the AI-edit instructions of the widget) for every role, a viewer included; before, only editors and admins got them. A dashboard with no stored request has none. **Requests already stored become readable to viewers through "Copy for AI".**
- The Build screen says under the request field: "Your request is kept with the dashboard and is visible to everyone who can open it." No migration, no contract change.

### Eval: samples for the infra cases that pin a metric value

- Ten `infra-*` cases check a filter on `metric` with an exact value (`cpu_percent`, `memory_percent`, `disk_percent`) but sent no sample values, so no model could know the value; they now set `includeSamples`. Eval-only: no prompt change. New baseline for these cases (`docs/eval-runs/infra-samples/before`).

### Eval case `crm-direction-source-table`

- The request now says what to compare ("a delta column that compares the total amount with the average amount of a lead"). It used to make the model ask a question in most runs, so it never tested the polarity of a `delta` column. Eval-only: no prompt change. One-case Haiku runs: 0 of 5 on `generate@2` (the new checks, and one invalid widget), 5 of 5 on `generate@3`, the prompt that asks for notes and polarity; the record is `docs/eval-runs/source-table-case/baseline`.

### Prompt: assumptions and polarity (`prompt-assumptions-and-polarity`, step 2)

- The system prompt asks the model to write `assumptions` (1 to 6 short sentences: definition, period, exclusions, direction) and to set `polarity` on a `KpiCard` and on `delta` columns, with `neutral` plus a direction assumption when it cannot tell (one example from a delivery business). Prompt versions are 3. No catalog, validator or contract change.
- Measured on `claude-haiku-5-5`, 5 repeats, 58 cases: 172 of 290 runs before, 208 of 290 after; the seven KPI cases about direction go from 0/5 to 5/5; one case dropped once and held in the one re-run. Record in `docs/eval-runs/assumptions-polarity`.

### Inspector visual fixes

- The text "Show query" button looks pressed (accent wash, as the icon button does) while its panel is open; `aria-expanded` stays.
- The KPI sparkline no longer collapses to a dot in a small card: the plot has a minimum height of `--space-7`, so a 3 x 2 card shows a line through all points.
- The first and last x-axis labels of a line chart are anchored to the plot edges, so they stay inside the chart at every width.

### Eval cases for assumptions and polarity (`prompt-assumptions-and-polarity`, step 1)

- `paneloom-eval`: four checks (`assumptions_present`, `polarity_set`, `polarity_not_inverted`, `polarity_neutral_when_unclear`) and eight new cases (58 in all) with stored good answers. No prompt changes and no prompt version change; the next measured run is the new baseline for the prompt change that follows.

### Polish of the widget inspector (`polish-widget-inspector`)

- The SQL in the Query tab is laid out one clause per line (`displaySql` in `@paneloom/data`, whitespace only; the SQL that runs is unchanged), so the 5-line collapse works. The run result carries `displaySql` next to `sql`.
- "Copy SQL" is SQL only, in the display form: the `-- for reading; not meant to be run` line is gone. "Copy for AI" gets a "What it shows" block and a line that the SQL is for reading.
- "Show all" under a bar chart switches the widget to a table of every fetched row; "Show as chart" goes back. The expanded-bars view is gone.
- `docs/catalog.md`: the designer's polarity `none` is `neutral`.

### Anthropic provider (`add-anthropic-provider`)

- `MODEL_PROVIDER=anthropic`: Claude through the Anthropic Messages API, with `ANTHROPIC_MODEL`, `ANTHROPIC_API_KEY` or `_FILE`, `ANTHROPIC_EFFORT`, `ANTHROPIC_MAX_TOKENS`, `ANTHROPIC_TIMEOUT` and `ANTHROPIC_MIN_INTERVAL_MS`. Always remote (`MODEL_ALLOW_REMOTE=true`). No `temperature`, `top_p`, `thinking`, `seed` or prefill; the system prompt is cached. `paneloom-eval run --provider anthropic`; the eval report shows cache reads.
- New runtime dependency `@anthropic-ai/sdk`, pinned to an exact version (typed errors and request types, no retries, loaded on the first call). No contract change, no migration.

### Widget inspector (`add-widget-inspector`)

- A 400 px inspector panel replaces the inline "Show query" box: Query and Edit tabs (the Edit tab is the existing form), assumptions with "Change", query details, SQL with "Copy SQL", parameters, "Copy for AI", and a hand-set direction for a KPI card that is pinned. It is beside the canvas from 1024 px, over it from 640 px, a modal sheet below. "Show query" now opens without a successful run.
- The grid follows the width of the canvas (12 columns from 960 px, 6 from 600, else 1), so the panel does not force a reflow at 1440.
- Design system: `Tabs`, `InspectorPanel` and `CopyButton` with stories; `WidgetShell` gets `editPressed`.
- Catalog: `queryDetails` (the lines of `describeQuery` by part; `describeQuery` output is unchanged). Backend: the text of "Copy for AI" starts with one fixed line. No contract change, no migration, no new dependency.

### Production readiness: required checks, restore, upgrade test, alerts

- `docs/ci-gates.md`: the required checks (the job ids of `ci.yaml`) and the owner steps to protect `main` (0 approvals, up to date on). Nothing in the repository changes a GitHub setting; a test keeps the list equal to the workflow. `deploy/postgres-init/` is now a `server` path of `scope`, so a change to the init script runs `integration`.
- `scripts/restore-test.sh` and the CI job `restore`: a dump of the store is restored into a new database, served with the same `SECRET_KEY` and checked, then served with another key to show the credential is refused without a leak; `scripts/test-restore-test.sh` shows it fails on a bad dump and cleans up. `docs/operations.md` describes what a backup holds (dump, key, sandbox roles) and a restore into a new database; `--clean` is not shown for a live one.
- Upgrade test: a dump of a store written by the previous version (migrations to `0004`, dashboards at version 1) is restored, migrated and read by the current build; old rows stay byte for byte, a save and a revert write version 2 rows. A test requires a new fixture generation for every new migration or dashboard version. This changes no behaviour of the service.
- `deploy/monitoring/paneloom.rules.yaml`: eleven alert rules on the metrics that exist (thresholds are starting values), checked by `promtool` in the job `manifests`, a test that every series exists, and a runbook per alert in `docs/operations.md` with the metrics listed from the code.
- `docs/go-live.md`: the gates before production and the evidence each one needs. The eval pass rate, the real OIDC run, branch protection, the restore drill and the threat model review are open.

### Larger eval set, `paneloom-eval compare` and the eval gate

- The eval set grows from 13 to 50 cases in ten categories (`kpi`, `trend`, `comparison`, `table`, `filters`, `mixed_quantities`, `ambiguous`, `unanswerable`, `messy`, `injection`); every case file has a `category`, and the 13 present cases keep their ids, prompts and checks. A case may set `includeSamples` to send the sample values of its seed under the limits of `docs/model.md`.
- A third seed, `helpdesk` (`seeds/helpdesk.sql`, schema `eval_helpdesk`, 400 tickets), messy on purpose: mixed case and padded text, sentinel values, mixed SLA units, a text copy of the date, duplicated ticket numbers, instruction-like text and a column named as an instruction. The seeds `crm` and `infra` are unchanged.
- Five check types: `status_in`, `not_uses_column`, `result_row_count`, `text_excludes`, `filter_on_any`. A partial answer with every widget in error now counts as `failed`.
- The report adds `repeat`, `promptVersions`, per case `category` and `tokens`, and `byCategory` and `byDataset.helpdesk` in the summary; `reportVersion` stays 1 and older reports are still read.
- `paneloom-eval compare <before-dir> <after-dir>` prints per case the passed runs before and after and exits 1 when a case drops (exact, so 5 and 10 repeats compare), 2 for a usage error or reports that cannot be compared. Options: `--out`, `--min-repeat`, `--require-gain`, `--current` (ties the after report to the prompt versions and case ids of the checkout), `--rerun` (the owner's decision: one re-run of only the dropped cases, a drop in it blocks) and `--across-models` (two models on the same cases, no verdict).
- CI job `eval-gate`, only for a pull request that changes `packages/model/src/prompt.ts` or `catalog-description.ts`: it needs the ticked `Eval:` line in the description, a committed run record under `docs/eval-runs/` and a clean `compare --min-repeat 5 --require-gain --current`. It uses no secret and calls no model; the hosted run is a manual step of the owner. The pull request template carries the `Eval:` line.
- `docs/model.md`: the run record layout, the manual steps, the model comparison procedure and the cost estimate. Support and ticketing is now a domain that cases use, so an example in a prompt must come from a fourth domain. The prompts are unchanged.

### Dependency advisory: glob

- `pnpm-workspace.yaml` overrides `glob` to `14.0.3` (fixes GHSA-3g3m-2fjr-6pw4, Dependabot alert 3) and raises the `minimatch` override to `11.0.5`, which `glob` 14 needs. `glob` came only through the Storybook docgen plugin (dev only, not in the image); `pnpm audit` is clean and `pnpm why glob -r --prod` is empty. No `minimumReleaseAgeExclude`.

### BarChart and DataTable contract, dashboard version 2

- Dashboard version 2. `BarChart`: exactly one measure and one dimension without a bucket, `limit` at most 50; props `title`, `yFormat`, `categoryOrder` (`value_desc` or `natural`), `summable` and `top` (3 to 20); `variant` and `showLegend` are removed. `DataTable`: `columns` is a required list of 1 to 8 objects `{ field, label, type, priority, polarity?, previous? }`, with optional `sort` and `threshold`; `pageSize` is removed. `delta` columns need `previous`.
- Migration 1 to 2 in `migrateDashboard`: a bar chart over time becomes a line chart, several measures keep the first, a table's alias list becomes column objects. The backend migrates a stored document when it reads it and never rewrites the row; a save or a revert writes version 2.
- The generated files are `schema/dashboard.v2.schema.json` and `schema/catalog.v2.json`; the version 1 fixtures stay as migration inputs, `fixtures/v2/` is new.
- The `usage` text of both components describes the new contract, so the prompts are `generate@2`, `repair@2`, `edit@2` and `edit-repair@2`. This change must not be merged before the measured before and after eval of `docs/model.md` (at least 5 repeats) shows no case that drops.
- The app draws the bar chart and the table with the design-system components (see "Frontend bar chart and table" below).

### Frontend bar chart and table

- The `BarChart` and `DataTable` widgets render the design-system `BarChart`, `DataTable` and `DataNote`. The mapping is the pure module `src/canvas/data-widgets.ts`: `foldOther` with `categoryOrder`, `summable` and `top` (7 when unset), `yFormat`, cells by column type, `delta` from `previous`, `threshold`, `sort`, and the note text.
- The user's sort and "Show all" are view state only: not saved, not sent, not stored; lost on reload and when the widget's props change. The table shows the rows that fit its body (`visibleRowCount`) and "Show all" scrolls inside the widget.
- Removed: the frontend's own SVG bar chart, its "Show as table" toggle, `barRects`, and the table pager ("Previous page", "Next page"). `LineChart` keeps its toggle.

### Query details and Copy for AI

- `describeQuery` in the catalog package turns a widget's query into plain lines (measures, grouping with its bucket, filters, period, sort, limit), without a model or a database.
- A widget accepts an optional `assumptions`: up to 6 sentences of 1 to 160 characters, written by the model only, not pinnable. It is additive: the dashboard version does not change and older dashboards stay valid. The prompts are unchanged, so the model does not write assumptions yet.
- Migration `0005` keeps the request of a generation and the instruction and widget id of an AI edit with the dashboard version (`request`, `widget_id`). A manual save, a revert and earlier versions have neither.
- `POST /api/v1/dashboards/{id}/widgets/{widgetId}/copy` (viewer) returns `forAi` and `sql` as text: the SQL with parameters filled in, the source's name instead of the technical `csv_<hex>` schema, the schema without redacted columns, never a sample value or a row. Nothing is executed on the source. Request lines are in `forAi` only for editor and admin.

### DataTable column widths

- `DataTable` computes column widths from the content and the width it has, with the pure `columnWidths(columns, rows, width)`: number, currency, percent, date and delta columns take the width of their content (72 to 120 px), text columns share the rest (the first twice as much as the others, each at least 120 px), what does not fit is hidden by priority, and few columns stretch to fill the width. Without a `width` the table measures its container with `ResizeObserver`.
- `columnWidths` replaces `visibleColumns` and the fixed `COLUMN_WIDTH` table. The `muted` column and cell type is removed; use `text`.
- Storybook: the two table stories no longer cut a column or the note.

### Licence

- Apache-2.0: `LICENSE` with the full text, and `NOTICE` with the copyright line and the credit for design and engineering.

### Credits

- Designer credit in the README, `AUTHORS` and `docs/README.md`, in the wording she approved.

### Storybook

- New development-only package `@paneloom/storybook` (`storybook` and `@storybook/react-vite` 10.6.5, no addons): `pnpm storybook` and `pnpm build-storybook`. One story file per exported design-system component, with every state, in light, dark or side by side. Telemetry, crash reports and update notices are off; fonts and tokens come from the repository, nothing from the network. Not part of the image, `pnpm build` or CI.

### BarChart, DataTable and DataNote

- Design system: `BarChart` with `BarRow`, `DataTable` with `TableHeaderCell` and `TableCell`, and `DataNote`, from the designer's Figma file. Horizontal bars with `Other` last, a sortable table with columns shown by priority, and a note under both that says what was folded, cut or sorted.
- Pure helpers `foldOther`, `barRatios`, `visibleColumns`, `visibleRowCount`, `nextSort` and `sortRows`, tested without a browser. The app does not use the new parts yet.

### KPI reading and navigation

- A KPI reads its rows in time order (oldest first) when its query has a time dimension, so a query that returns the newest month first no longer shows the oldest month as current.
- `KpiCard` accepts an optional `polarity` (`higher_is_better`, `lower_is_better`, `neutral`); the app passes it to the card, and the change stays neutral without it. The model does not set it yet.
- Links in the main navigation use the default text colour; only the active tab has the accent fill.

### Pinned widget fields

- A widget accepts an optional `pinned`: up to 8 paths a person set by hand (`/props/<key>` for a prop of its component, `/query/orderBy`). The dashboard version stays 1; older dashboards stay valid.
- An AI edit puts pinned fields back to their old values before validating, keeps the old `pinned`, and returns `restored` (the pinned paths the answer had changed, paths only). A generation strips `pinned` from the model's widgets. The prompts are unchanged.
- A hand edit and an unpin are an ordinary dashboard save, so they are versions and a revert restores them.

### Group 1: skeleton and container

- Monorepo with seven packages, strict TypeScript, ESLint, Vitest, exact dependency pins and a release-age policy.
- Backend service with health endpoints (`/startupz`, `/livez`, `/readyz`), configuration from variables with fail-fast validation, internal-store migrations and graceful shutdown.
- Hardened container image (non-root, read-only filesystem, digest-pinned base) and deploy examples for Compose, Kubernetes and ECS.
- CI: lint, typecheck, tests, integration tests, audit, image build and smoke test, manifest checks.

### Group 2: catalog and dashboard description

- The dashboard description, the five components, the validator with machine-readable issues, layout rules and versioned JSON Schemas generated from zod.
- Layout tokens exported as CSS variables.

### Group 3: data layer

- `DataSourceAdapter` with a conformance suite, a read-only PostgreSQL adapter, schema introspection with sample values off by default, the `QuerySpec` compiler and read-only enforcement in layers.
- CSV loader into a sandbox database with size, row and column limits; no cell is ever evaluated.

### Group 4: model layer

- Provider interface and an Ollama client, versioned prompts, repair retry, clarification flow, egress description and the remote-model opt-in.
- Eval harness with seed datasets.

### Group 6a: app backend

- HTTP API under `/api/v1` with bearer-token authentication, sources (PostgreSQL and CSV upload), settings, versioned dashboards with revert, generation, point edit, widget runs, audit log and an OpenAPI document.
- Source credentials encrypted with `SECRET_KEY`. New variables: `AUTH_TOKEN`, `SECRET_KEY`, `SANDBOX_WRITER_URL`, `SANDBOX_READER_URL`, `QUERY_TIMEOUT`, `QUERY_MAX_ROWS`. Migration `0002_app`.

### Group 6b: app frontend

- The app: sign-in, sources and data overview, build with clarification, dashboard canvas with every state, query view, point edit with undo, dashboards list, settings.
- The backend serves the built app (`STATIC_DIR`) with a strict Content Security Policy; the image builds the frontend into `/app/public`. Interim theme until the design system arrives.

### Access control

- `AUTH_MODE=oidc`: sign-in through an OpenID Connect provider (code flow with PKCE, sealed cookie session, CSRF protection), roles `viewer`, `editor` and `admin`, API tokens stored as hashes, and the audit log names who acted. `token` mode is unchanged. New variables: `AUTH_MODE`, `OIDC_*`, `PUBLIC_URL`, `SESSION_TTL`. Migration `0004_access`.

### Limits and metrics

- Rate limits per actor (`RATE_LIMIT_REQUESTS`, `RATE_LIMIT_MODEL`), a failed sign-in limit per client address (`RATE_LIMIT_AUTH_FAILURES`, `TRUST_PROXY`), budgets for source queries and model tokens shared through the store (`SOURCE_QUERY_BUDGET`, `MODEL_TOKEN_BUDGET`), a Prometheus endpoint on its own port (`METRICS_PORT`) and `traceparent` propagation. Migration `0003_usage`. Audit entries gain `traceId`.

### Group 7: hardening and docs

- Threat model, security model, install, operations, upgrade and extending guides, a rewritten README, community files, release checklist and a secrets scan.
- A complete Compose quick start with an optional Ollama service and the CSV sandbox, and a smoke test for it in CI.

### Dark theme tokens and widget states

- The token command reads an optional dark theme file and writes the differences under `data-theme` and `prefers-color-scheme`; the light output is unchanged.
- `widgetStates` (ready, loading, error) exported from the catalog package; the dashboard description and its version do not change.

### Token export files

- The token command reads a directory and merges one file per collection and mode (`color.light.json`, `color.dark.json`, `dimension.json`, and so on); a duplicate token or a misspelt file name fails the build. Output for the committed tokens is unchanged.
- Tokens under the root `dimension` get CSS names without it (`--space-1`), matching the code syntax Figma shows; other roots are unchanged.
- Token naming decided: dashes, `{color.surface-canvas}` aliases, CSS name equal to the Figma name.

### Typography and shadow tokens

- Typography tokens become one CSS variable per property, shadows one `box-shadow` value (lists as layers, aliases inside); a Figma code syntax value that differs from the CSS name, or two tokens with the same CSS name, fail the build.

### Design system: controls and widget shell

- `@paneloom/design-system` ships `Button`, `IconButton`, `ShowQuery` and `WidgetShell` (seven states and a selected form) as React components with one stylesheet, `styles.css`, that uses only the exported token variables. Hover and focus are CSS, disabled is a colour, motion respects `prefers-reduced-motion`.
- `widgetStates` in `@paneloom/catalog` lists the seven states (`assembling`, `slow`, `empty` and `low_confidence` are new); the dashboard description and its version are unchanged.
- A drift test fails when a stylesheet uses a variable that the token export does not have.
- `KpiCard` with `Delta`, `Sparkline` and `ThresholdMeter`: the card takes plain numbers and computes the change, its colour (by polarity) and the meter state itself; the sparkline breaks at missing values.
- `Tooltip`, used by `IconButton` and `ShowQuery` without a label. `Delta`: neutral polarity shows up or down in grey, a change under 0.5 % is flat, a previous of 0 shows the absolute change. `ThresholdMeter` takes a `unit`; `max` is required unless it is `%`.
- Self-hosted Geist and Geist Mono (variable `woff2`, OFL 1.1 licence and checksums beside them), declared in `fonts.css`; no CDN.
- `GENERATE_ATTEMPTS` (default 2): a generation is tried again while a widget does not validate, and the attempt with the most valid widgets is returned. `paneloom-eval` takes `--provider openai-compatible` and `--repeat <n>`, and reports runs passed and issue codes per case.
- Model provider `openai-compatible` for hosted models (Google's Gemini through its OpenAI-compatible endpoint, or any `POST /chat/completions` server): key from the environment or a file, remote needs `MODEL_ALLOW_REMOTE=true`, optional spacing between calls for low-rate plans.
- The designer's token export (2026-11-07) is committed in `packages/catalog/tokens/export/`; the frontend builds its variables from it for both themes, its interim `theme.css` is gone, and the fonts moved to `packages/design-system/src/fonts/`.
- One focus ring for every surface: a 2 px gap in the colour of the surface behind the control (`--ring-offset`, canvas by default; `WidgetShell` sets its own fill), then a 4 px accent ring.
- Frontend polish: the "model could not be reached" sentence names no provider, Sources and Access show no `primary` button behind a dialog (one per layer), and `widgetErrorCode` maps backend widget failures to `E_*` codes with fixed sentences (listed in `docs/ui.md`).
- The widget frame of the frontend is the design-system `WidgetShell` (with the `E_*` error code, the low-confidence hint and per-widget names for Show query and Edit) and the KPI body is the design-system `KpiCard`.

### Design system: accessible shell parts

- `WidgetShell` renders its title as a heading (`titleLevel` 2 to 4), takes `showQueryLabel`, `editLabel`, `queryOpen` and `queryDisabled`, and the error message is an alert. `ShowQuery` takes `ariaLabel`, `expanded` and `disabled`. No visual change.

### Release hardening

- `docs/support.md`: what is supported, what is tested, what is not promised.
- The CI `image` job writes an SPDX software bill of materials for the scanned image and keeps it as a build artifact; nothing is signed or published.
- Sign-in is tested against a real provider: a CI job starts Keycloak (digest-pinned, test realm in the repository) and a test runs the code flow with PKCE, the role mapping, the default role, a refused sign-in and logout.
