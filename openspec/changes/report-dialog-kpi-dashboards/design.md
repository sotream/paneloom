## Context

Issue #873: https://github.com/sotream/paneloom/issues/873 (decisions of 27 Nov and 6 Dec). Today `report-dialog.tsx` loads `GET /settings`, `GET /dashboards` (filtered to `level` edit) and `GET /webhooks`, shows a native `SelectInput` for Dashboard, loads the chosen dashboard for its `KpiCard`s, and shows `EMAIL_OFF` or the RecipientsField and the webhook list. `GET /dashboards` rows hold `id`, `sourceId`, `title`, `version`, `updatedAt`, `restricted`, `level`, `layout[{x,y,w,h,type}]` and `widgetCount`, ordered by `updatedAt` descending then `id`.

## Decisions

### Designer decisions (#873)

**Decision: a dashboard without KPI cards keeps "Email report…" enabled and the dialog explains (item 7).** Why: a disabled menu item gives no reason, and a tooltip on a menu item works neither by touch nor by keyboard. Rejected: a disabled menu item. (#873)

**Decision: a saved report with no working channel gets the same Notice and a disabled Save (items 8-9).** Why: the server would refuse the save anyway (`channel_unavailable`). Rejected: an enabled Save that fails. (#873)

**Decision: the "not listed" line is pinned at the top of the menu (items 5, 11).** Why: at the bottom of a long list nobody sees it without scrolling; at the top it is read before the search. Rejected: a line at the end of the list. (#873)

**Decision: Dashboard is a searchable `SelectMenu`, as the source picker in Ask AI (item 1).** Why: stated as the change itself, in place of the native select. Rejected: none stated (the native select is what it replaces). (#873)

**Decision: only dashboards with at least one KPI card, newest change first (item 2).** Why: only KPI cards can be in a report. Rejected: none stated. (#873)

**Decision: a row is the name with "<source> · <date of the last change>" as `trailing`, for example "Sales CRM · Dec 4"; the same name twice is allowed; no ids (item 3). The trigger is "<name> · <source>" (item 4).** Why: the trailing text tells equal names apart. Rejected: none stated (ids are excluded). (#873)

**Decision: "Choose cards" lists only `KpiCard`s (item 6); the no-KPI dashboard shows "This dashboard has no KPI cards. Add one to email this dashboard." in place of the cards, with "Create report" disabled (item 7).** Why: as above. Rejected: none stated. (#873)

**Decision: with no way to send, one warning `Notice` at the top replaces the email field and the webhook list; titles "A report can't be sent yet" (new) and "This report can't be sent" (saved); admin and editor bodies as written in #873 item 8; Create / Save disabled with the tooltip "Nothing can send this report"; a saved report can still be paused or deleted from its row menu (items 8-9).** Why: see the second decision. Rejected: none stated. (#873)

**Decision: "Add at least one address or one webhook" only when a channel exists and Create / Save was pressed with none chosen (item 10).** Why: without a channel the button is disabled and the Notice says why. Rejected: none stated. (#873)

**Decision: `SelectMenu` gets a `note` slot, one line pinned under the search field outside the scrolling list (`caption`, `text-subtle`, `space-3` at the sides as the options), and its `actions` block is pinned at the bottom outside the scrolling list, with the divider above it (items 11-12).** Why: today the actions scroll with the list, so with many sources they are out of sight. Rejected: none stated. (#873)

### Engineering decisions

**Decision: no API change.** `GET /dashboards` already gives KPI presence (`layout[].type === "KpiCard"`), the last change (`updatedAt`, the time of the last stored version, which is what "the last change" is) and `sourceId`; the source name comes from `GET /sources`, which the Ask AI picker already reads. Why: a list-only read with no new field means no OpenAPI or backend task. Rejected: a `kpiCount` field (derivable), a source name on each row (a second place to keep in step).

**Decision: the dialog reads the list once and does not open each dashboard.** Only the chosen dashboard is read for its cards, as now.

**Decision: the dialog still preselects the first (newest) listed dashboard in a new report**, as it preselects the first today.

**Decision: date text "Dec 4", with the year ("Dec 4, 2025") only for another year than the current one, in the viewer's time zone.** The issue gives the example only.

**Decision: the disabled Create / Save is `aria-disabled`, not `disabled`.** Why: she asks for a tooltip, and a `disabled` button takes no focus and shows nothing to the keyboard, the same flaw she names for menu items. Pressing it does nothing. Rejected: a `disabled` button with a `title`.

**Decision: "nothing can send" is decided from `jobs.email.available` and the webhook list actually returned** (webhooks off or an empty list), not from the stored recipients of a saved report.

**Decision: the pinned parts keep the existing keyboard model.** The actions stay `role="option"` rows in one group inside the `listbox`; only their place in the layout changes. The note is outside the key order and describes the combobox.

**Decision: Settings → Webhooks is the existing route `#/settings/webhooks`**, spec'd by `settings-and-view-data` (the Webhooks tab for `editor` and `admin`; "Add webhook" is an admin action). This change does not touch that tab.

## Open questions

1. A new report when no dashboard has a KPI card: the issue gives no empty text for the select. Proposed: the menu opens with the pinned line only, nothing is preselected, "Create report" stays disabled; the owner or designer may add a copy line.
2. A saved report whose dashboard lost its last KPI card: proposed as the same line in place of the cards, Save unchanged. Not decided in #873.
3. The date format for another year ("Dec 4, 2025") and the time zone of the date: proposed above, not stated.
4. Where the channel Notice sits relative to the paused / error Notices of a saved report: proposed first ("at the top of the dialog").
5. Whether the Reports page "New report" button itself should say something when no dashboard has a KPI card: not in #873, not specced.
6. Does the Figma frame show the tooltip on the disabled button for touch? Proposed: shown on focus and hover only.
