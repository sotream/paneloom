## Context

Issue #873: https://github.com/sotream/paneloom/issues/873 (decisions of 27 Nov and 6 Dec). Today `report-dialog.tsx` loads `GET /settings`, `GET /dashboards` (filtered to `level` edit) and `GET /webhooks`, shows a native `SelectInput` for Dashboard, loads the chosen dashboard for its `KpiCard`s, and shows `EMAIL_OFF` or the RecipientsField and the webhook list. `GET /dashboards` rows hold `id`, `sourceId`, `title`, `version`, `updatedAt`, `restricted`, `level`, `layout[{x,y,w,h,type}]` and `widgetCount`, ordered by `updatedAt` descending then `id`.

## Decisions

### Designer decisions (#873)

**Decision: a dashboard without KPI cards keeps "Email report…" enabled and the dialog explains (item 7).** Why: a disabled menu item gives no reason, and a tooltip on a menu item works neither by touch nor by keyboard. Rejected: a disabled menu item. (#873)

**Decision: a saved report with no working channel gets the same Notice and a disabled Save (items 8-9).** Why: the server would refuse the save anyway (`channel_unavailable`). Rejected: an enabled Save that fails. (#873)

**Decision: the "not listed" line is pinned at the top of the menu (items 5, 11).** Why: at the bottom of a long list nobody sees it without scrolling; at the top it is read before the search. Rejected: a line at the end of the list. (#873)

**Decision: Dashboard is a searchable `SelectMenu`, as the source picker in Ask AI (item 1).** Why: stated as the change itself, in place of the native select. Rejected: none stated (the native select is what it replaces). (#873)

**Decision: only dashboards with at least one KPI card, newest change first (item 2).** Why: only KPI cards can be in a report. Rejected: none stated. (#873)

**Decision: a row is the name with "<source> · <date of the last change>" as `trailing`, for example "Sales CRM · 4 Dec"; the same name twice is allowed; no ids (item 3). The trigger is "<name> · <source>" (item 4).** Why: the trailing text tells equal names apart. Rejected: none stated (ids are excluded). (#873)

**Decision: "Choose cards" lists only `KpiCard`s (item 6); the no-KPI dashboard shows "This dashboard has no KPI cards. Add one to email this dashboard." in place of the cards, with "Create report" disabled (item 7).** Why: as above. Rejected: none stated. (#873)

**Decision: with no way to send, one warning `Notice` at the top replaces the email field and the webhook list; titles "A report can't be sent yet" (new) and "This report can't be sent" (saved); admin and editor bodies as written in #873 item 8; Create / Save disabled with the tooltip "Nothing can send this report"; a saved report can still be paused or deleted from its row menu (items 8-9).** Why: see the second decision. Rejected: none stated. (#873)

**Decision: "Add at least one address or one webhook" only when a channel exists and Create / Save was pressed with none chosen (item 10).** Why: without a channel the button is disabled and the Notice says why. Rejected: none stated. (#873)

**Decision: `SelectMenu` gets a `note` slot, one line pinned under the search field outside the scrolling list (`caption`, `text-subtle`, `space-3` at the sides as the options), and its `actions` block is pinned at the bottom outside the scrolling list, with the divider above it (items 11-12).** Why: today the actions scroll with the list, so with many sources they are out of sight. Rejected: none stated. (#873)

**Decision (designer, #873): with no dashboard that has a KPI card, the Dashboard field is read-only and reads "No dashboards with KPI cards"; the menu does not open; in place of the cards "None of the dashboards you can edit has a KPI card. Add one to a dashboard first."; "Create report" is disabled.** Why: a menu with only the pinned line looks broken. Rejected: a menu that opens with only the pinned line (the proposal of the spec). (#873)

**Decision (designer, #873): a saved report whose dashboard lost its last KPI card shows the line "This dashboard has no KPI cards. Add one to email this dashboard." in place of the cards, and Save works as usual (name, schedule and recipients can still change); if the report is already in the `no_widgets` error, only the error Notice is shown and the line is left out.** Why: the two say the same thing. Rejected: none stated. (#873)

**Decision (designer, #873): "Choose cards" drops the ids that are no longer KPI cards of the dashboard before saving.** Why: the selection starts from `report.widgetIds`, so the id of a deleted card stays in it and the save gets `422 not_reportable`. Rejected: none stated. (#873)

**Decision (designer, #873): the "can't be sent" Notice goes first; while it is shown the per-channel warnings (`report.warnings`) are hidden because they repeat it; the paused and error Notices stay; "Send test" is disabled with the same tooltip; "Preview email" stays enabled.** Why: the warnings say the same thing as the Notice. Rejected: none stated. (#873)

**Decision (designer, #873): rows that are identical (same name, source and date) show the time: "Shop orders · 4 Dec, 14:30"; the trigger shows it too: "Sales overview · Shop orders · 4 Dec, 14:30".** Why: two dashboards can share all three, and the rows could not be told apart. Rejected: none stated. (#873)

Confirmed as specced (her 3, 5, 6 of the questions of 6 Dec): the date in the row, no message on the "New report" button when no dashboard has a KPI card, the tooltip by hover and focus only. Her date example was "Dec 4"; the app's one format (`one-date-format`) makes it "4 Dec".

### Engineering decisions

**Decision: no API change.** `GET /dashboards` already gives KPI presence (`layout[].type === "KpiCard"`), the last change (`updatedAt`, the time of the last stored version, which is what "the last change" is) and `sourceId`; the source name comes from `GET /sources`, which the Ask AI picker already reads. Why: a list-only read with no new field means no OpenAPI or backend task. Rejected: a `kpiCount` field (derivable), a source name on each row (a second place to keep in step).

**Decision: the dialog reads the list once and does not open each dashboard.** Only the chosen dashboard is read for its cards, as now.

**Decision: the dialog still preselects the first (newest) listed dashboard in a new report**, as it preselects the first today.

**Decision: the date text is `formatDay` of `date-formats` (merged `one-date-format`, #877): day first, "4 Dec", the year ("4 Dec 2025") only for another year than the current one, in the viewer's time zone; the time "4 Dec, 14:30" by `formatDayTime`.** The frontend has no local date helper. Supersedes the "Dec 4" proposal of this change.

**Decision: the disabled Create / Save is `aria-disabled`, not `disabled`.** Why: she asks for a tooltip, and a `disabled` button takes no focus and shows nothing to the keyboard, the same flaw she names for menu items. Pressing it does nothing. Rejected: a `disabled` button with a `title`.

**Decision: "nothing can send" is decided from `jobs.email.available` and the webhook list actually returned** (webhooks off or an empty list), not from the stored recipients of a saved report.

**Decision: the pinned parts keep the existing keyboard model.** The actions stay `role="option"` rows in one group inside the `listbox`; only their place in the layout changes. The note is outside the key order and describes the combobox.

**Decision: Settings → Webhooks is the existing route `#/settings/webhooks`**, spec'd by `settings-and-view-data` (the Webhooks tab for `editor` and `admin`; "Add webhook" is an admin action). This change does not touch that tab.

## Open questions

None.
