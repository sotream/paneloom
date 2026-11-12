## Context (verified in the repository)

- `widget.pinned` is the list of paths a person set by hand (`edit-tab-settings-and-pins`: an edit pins its field; the pin toggle can pin an unchanged AI value). The model never writes it.
- `dashboard_versions` has `reason`, `document`, `request`, `widget_id` and `change`; it has no actor. The `audit` table has `actor_id`, `actor_kind`, `actor_label`, filled from `req.actor`. An `Actor` is `{ id, kind: static | token | user, role, label }`; `id` is a hash for an OIDC user, `label` the display name (`name`, else `preferred_username`, else the part of the email before `@`, never the full address, control characters removed, at most 80 characters), the token's name for an API token, and `static token` for the static token. `GET /session` already returns the caller's `label`.
- The Query tab shows "Assumptions": the stored assumptions (the legacy direction sentence hidden) then the generated direction lines, each with "Change" for editors (an assumption opens the AI field prefilled, a direction line opens the "Which change is good" field).
- Copy for AI lists "Assumptions:" with the same stored assumptions and direction lines.

## Decisions

### 1. Source of truth: the pinned list

1. A choice has a **source**: `you` when its path is in `widget.pinned`, `ai` otherwise. A pin pressed on an unchanged AI value counts as `you`, because the person chose to keep it. The AI's assumptions are always `ai`. The generated direction line follows the pin of `/props/polarity` (a `KpiCard`) or of `/props/columns/<field>/polarity` (a delta column of a `DataTable`).
2. **Rows**, in this order (`choiceRows(widget)`, one helper in `@paneloom/catalog/reading`, used by the frontend and by the backend's Copy for AI):
   - the stored assumptions (the legacy direction sentence hidden), source `ai`, text as stored;
   - the direction lines (`directionLines`), source by the pin above;
   - one row per pinned field the Settings section can set and that is not a direction (Title, Sort), "`<field label>`: `<value>`", source `you`. A pinned direction is not repeated: it is the direction line. The value is the title text, or the Sort option text of the Settings section ("Largest first", "Natural order", "Created, descending", "Not sorted"). The helpers that name a sort option and a direction move from the frontend's `settings-model.ts` to the same catalog file so there is one wording.
   - a pinned path that Settings cannot set gets no row (out of scope).
3. **Heading and texts:** "Choices"; subtitle "What AI decided and what you set. Check these first."; when there is no row at all (for example a line chart with no assumptions and no pin) the line "Nothing to check here." replaces "The AI left no notes for this widget." (the wording is an open question for the designer).
4. **"Change" on every row, for editors.** An assumption keeps today's behaviour (opens the Edit tab, the AI field prefilled with `Change this: "<note>". Instead: `). A direction line opens the Edit tab with the "Which change is good" field focused (the column's row for a table), a Title row the Title field, a Sort row the Sort field (the same focus request as `edit-tab-settings-and-pins`, with the field ids `title`, `sort`, `polarity`, `polarity:<alias>`). Viewers see no "Change".

### 2. Who: the actor of a version

5. **Record the actor on every version.** Migration `0008_version_actor.sql` adds `actor_id text`, `actor_kind text` and `actor_label text` (nullable) to `dashboard_versions`; an upgrade fixture generation `store-0007-v2.sql` covers it (the repository rule). `insertDashboard` (reason `create` and `generate`) and `addVersion` (reasons `save`, `edit`, `revert`) take the request's actor and store it. Versions written before this change have none.
6. **Who pinned a path.** New read-only route `GET /api/v1/dashboards/:id/widgets/:widgetId/choices`, open to every role that can read the dashboard. It returns `{ "pinned": [ { "path": "/props/title", "by": { "you": true, "label": "Ana" } | null } ] }`, one entry per path in the widget's current `pinned` list, in list order. For each path the server walks the dashboard's versions from the newest (at most the latest 200) and finds the oldest version of the unbroken run, ending at the current version, in which the path is pinned for this widget; the actor of that version is `by`. `you` is true when that actor's `id` equals the caller's actor `id` (the id is never returned). `by` is `null` when that version has no actor (an old version, or a pin from before this change), or the run starts before the 200 versions scanned. A revert or an undo that brings a pin back starts a new run, so the person who reverted is the one named; that is accepted.
7. **Label shown.** Row text of the badge: `You` when `you` is true; otherwise `Set by <label>`; when `by` is `null`: `Set by a person` (**the fallback wording is an open question for the designer**). A source `ai` row shows `AI`. A viewer sees `Set by <label>` for a choice another person made; the badge text is set through the component's `label` property, not by the component.
8. **Privacy.** `label` is exactly what the authentication layer already calls that actor: an OIDC user's display name (never a full email address, see above), a token's name, or `static token`. No email, no id, no issuer data is returned. This is the same label an admin already sees in the audit log; showing it to every role that can open the dashboard is a new exposure. The Copy for AI text never carries a name (decision 11). **Open question for the owner:** show the label to viewers (the frames do) or show "Set by a person" to viewers and the label only to editors and admins. Default: as the frames.
9. **No cost on the dashboard read.** The choices route is called by the Query tab when it opens, once per widget and version, not on every canvas load.

### 3. The ChoiceSource component

10. `ChoiceSource` (design system): props `who: "ai" | "you"` and optional `label` (a string that replaces the default text "AI" or "You"; the caller builds "Set by Ana"). It renders a small badge with the text; `you` also draws a filled pin icon (`PinFilledIcon`, `aria-hidden`), so the two differ in shape and text, not only in colour. It has no role of its own and no `aria-label`: its text is its accessible text, so a row reads "Title: Won leads, You, Change". `ai` uses the sunken surface with muted text; `you` uses the accent wash with default text; all colours and sizes are token variables, and a test checks the text colour against its fill at 4.5:1 in both themes. Stories show both sources, a custom `label` and a long label (it truncates with an ellipsis and keeps the full text in a `title`).

### 4. Copy for AI

11. The section of `forAi` is **"Choices:"** (it is "Assumptions:" today) and lists `choiceRows` as `- <text> (AI)` or `- <text> (set by a person)`, in the same order, with no name. The section appears when there is any row. The text leaves the app, so no actor label is ever put in it. The rest of `forAi` is unchanged. (Existing tests that expect "Assumptions:" are updated.)

## Risks / Trade-offs

- Names are shown to more people than before (decision 8); the open question lets the owner narrow it.
- The run-scan is a heuristic over the version history; a long history beyond 200 versions yields "Set by a person" for a very old pin.
- Pins set through the API on other props have no row, though they are honoured.
- The "Choices" wording and the "Nothing to check here." sentence are the spec's picks.

## Open questions

- For the designer: the fallback "Set by a person" when no actor is known, and "Nothing to check here.".
- For the owner: whether viewers see the label (default yes, as in the frames).
