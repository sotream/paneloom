## Why

The designer's issue #873 (https://github.com/sotream/paneloom/issues/873, decisions of 27 Nov and 6 Dec, answers of 6 Dec evening; Figma Dialog `type=report`): the report dialog lists every dashboard the person can edit, also those with no KPI card, and has no answer for "nothing can send this report". This change specs her items 1-12. Spec only; code follows after approval.

## What Changes

- Report dialog, new report: Dashboard becomes a searchable select (`SelectMenu`, as the source picker in Ask AI) of dashboards with at least one KPI card, newest change first, rows "name" with "<source> · <date>" (day first, "4 Dec"; with the time for identical rows), trigger "<name> · <source>", and a pinned line "Dashboards without KPI cards aren't listed.".
- No dashboard with a KPI card: a read-only Dashboard "No dashboards with KPI cards", no menu, a line in place of the cards, Create disabled. A saved report that lost its last KPI card shows the line and saves as usual; the ids of deleted cards are dropped before saving.
- A dashboard with no KPI card, opened from "⋯ → Email report…": the menu item stays enabled; the dialog explains in place of Cards and "Create report" is disabled.
- No working channel (email off, no webhooks): one warning Notice instead of the email field and the webhook list, the Notice first with the per-channel warnings hidden, a disabled Create / Save / Send test with the tooltip "Nothing can send this report" (Preview email stays enabled), and the "Add at least one address or one webhook" error only when a channel exists.
- Design system, `SelectMenu`: a `note` slot pinned under the search field; the `actions` block pinned at the bottom of the menu, outside the scrolling list.
- No API change: `GET /dashboards` already carries `layout[].type`, `updatedAt` and `sourceId`; the source name comes from `GET /sources`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `alerts-screens`: "The report dialog" (all its scenarios kept), and the added requirements "The Dashboard select", "The cards of a dashboard with no KPI card", "When nothing can send the report".
- `form-components`: "Searchable select props", "The SelectMenu popup", "Actions under the list of a SelectMenu" (modified), "The pinned note and pinned actions" (added).

## Impact

- `packages/design-system` (`SearchableSelect`, `SelectMenu`, `combobox.css`, stories), `packages/frontend` (`report-dialog.tsx`, `SelectInput` in `src/ui`, the Reports and dashboard header callers, messages). No backend, no data-source, no new write path.
- Related, not repeated: the approved, not yet built change `settings-and-view-data` specs the Webhooks tab (Settings → Webhooks, "Add webhook" as a tab action, the off-on-the-server Notice) that the link of the admin text points to, and lists the select `trailing` text for duplicate titles in Activity (its task 2.3). The `trailing` option of `SearchableSelect` already exists; this change only uses it.
