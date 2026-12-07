## MODIFIED Requirements

### Requirement: The report dialog

The report dialog (`Dialog` `type=report`) SHALL be titled "Email report" for a new report and "Edit report" for an existing one. It opens from "New report" and a row of the Reports page, and from "Email report…" of the dashboard menu (`app-navigation` "Dashboard page header"). Opened from the dashboard menu, it is the new-report dialog with that dashboard chosen, and that dashboard cannot be changed (a report belongs to one dashboard). In a new report, from either entry, Name SHALL start empty with the hint "e.g. Weekly sales summary" (a placeholder: shown while the field is empty, also while it is focused, and gone once the person types), Cards SHALL start at "All KPI cards" with no card list shown, and "Create report" SHALL be disabled while Name is empty or only spaces. It SHALL have these fields, in order:

- **Name.**
- **Dashboard**: from "New report", a searchable select (`SearchableSelect` of `form-components`, the `SelectMenu` of the source picker in Ask AI; not the native select) of "The Dashboard select". From the dashboard menu, and for an existing report (`dashboardId` cannot change), it SHALL be the read-only select of `form-components` ("The read-only select") showing the dashboard's title.
- **Cards**: a SegmentedControl "All KPI cards" | "Choose cards". "All KPI cards" sends `widgetIds: null` and sends every card, including ones added later, in layout order. "Choose cards" shows a checkbox per `KpiCard` of the dashboard, and only those, in layout order, at most 12 checked. A dashboard with no `KpiCard` shows "The cards of a dashboard with no KPI card" in place of the cards. The hint is "Up to 12 cards. Charts and tables can't be in a report yet."
- **Repeat**: a SegmentedControl "Daily" | "Weekly" | "Monthly". Weekly shows "Days" (the DayPicker, sent as ISO `weekdays`, 1 is Monday). Monthly shows "Day of month" (a Select of "1st" … "28th" and "Last day", sent as `dayOfMonth` 1 to 28 or `"last"`).
- **Time** (a 112 px TextField, 24-hour `HH:MM`) and **Time zone** (the searchable select of `form-components`, "The searchable select", with the rows of "Time zone rows" to "Stored and saved time zones"), sent as `schedule.time` and `timezone`.
- **Email**: the RecipientsField, or the email Notice of the Alerts tab when email is off.
- **Webhooks**: a checkbox per destination; absent when there is none.

When email is off and there is no webhook, Email and Webhooks are replaced by one `Notice` at the top of the dialog ("When nothing can send the report").
- **Preview** (existing reports only): the `subject` and `text` of `POST /reports/{id}/run` as plain text, "Subject: <subject>", an empty line and the text, in `code` on `surface-sunken`, with the hint "What the next email will say, read now. Nothing was sent." The preview SHALL be read when "Preview email" is pressed, not when the dialog opens.

Above the fields of an existing report, below the "can't be sent" Notice of "When nothing can send the report" when that is shown, a paused report whose `disabledReason` is not `manual` SHALL show the `Notice` warning of its reason for the caller's role, and a report in `error` the `Notice` error of its `lastErrorClass` ("The words of the job screens"). A report in the `no_widgets` error SHALL show only that error Notice and not the line of "The cards of a dashboard with no KPI card".

The footer of a new report SHALL be "Cancel" and "Create report". The footer of an existing report SHALL be "Preview email" (ghost, play), "Send test" (ghost, send), "Cancel" and "Save". Preview email and Send test appear only once the report exists. The Send test result is the Notice of the alert form, above the footer. The errors follow the alert form's rule, with the addition of "When nothing can send the report" for the footer buttons Create report, Save and Send test, and the error "Add at least one address or one webhook".

#### Scenario: A weekly report

- **WHEN** an editor creates "Monday KPIs" on "Shop sales", Choose cards with "Orders today" and "Revenue", Weekly with Mon–Fri, 08:30, Europe/Kyiv, and one address
- **THEN** `POST /reports` is sent with `widgetIds` of those two cards, `schedule { frequency: "weekly", time: "08:30", weekdays: [1,2,3,4,5] }` and `timezone: "Europe/Kyiv"`, and the row reads "Mon–Fri at 08:30" over "Europe/Kyiv"

#### Scenario: Preview

- **WHEN** "Preview email" is pressed in Edit report
- **THEN** `POST /reports/{id}/run` is sent once, and the Preview shows "Subject: [Paneloom] Report: Monday KPIs" followed by the returned text and the hint

#### Scenario: Opening the dialog runs nothing

- **GIVEN** a saved report on a PostgreSQL source with the source's statement log on
- **WHEN** an editor opens Edit report from its row and closes it without pressing Preview email or Send test, and then opens New report
- **THEN** no `POST /reports/{id}/run` or `…/test` was sent, the source's statement log has no new statement, the budget counter is unchanged, and the report's runs list has no new `manual` run

#### Scenario: New report has no preview

- **WHEN** the dialog is opened from "New report"
- **THEN** its title is "Email report", its footer is Cancel and Create report, and there is no Preview, Preview email or Send test

#### Scenario: From the dashboard menu

- **WHEN** an editor chooses "Email report…" in the ⋯ menu of the dashboard "Shop sales"
- **THEN** the dialog "Email report" opens with Dashboard read-only showing "Shop sales" (no chevron, no list to open), Name empty with the hint "e.g. Weekly sales summary", Cards on "All KPI cards" with no checkbox shown, the footer Cancel and a disabled "Create report", no Preview, Preview email or Send test, and no request to `/reports` is sent

#### Scenario: The hint while focused and typing

- **GIVEN** the dialog opened from the dashboard menu of "Shop sales"
- **WHEN** Name is focused
- **THEN** the hint "e.g. Weekly sales summary" is still shown
- **WHEN** the person types "M"
- **THEN** the hint is gone and "Create report" is enabled

#### Scenario: A name of spaces only

- **GIVEN** the dialog opened from the dashboard menu
- **WHEN** Name holds only spaces and the person presses Enter in Name or clicks "Create report"
- **THEN** "Create report" is disabled and no `POST /reports` is sent

#### Scenario: Creating from the dashboard menu

- **GIVEN** the dialog opened from the dashboard menu of "Shop sales"
- **WHEN** the person types "Weekly sales summary" and presses "Create report"
- **THEN** `POST /reports` is sent once with the `dashboardId` of "Shop sales", `name: "Weekly sales summary"` and `widgetIds: null`

#### Scenario: New report from the Reports page

- **WHEN** the dialog is opened from "New report" of the Reports page
- **THEN** Dashboard is an editable searchable select of the dashboards the caller can edit that have a KPI card (or, with none, the read-only state of "The Dashboard select"), Name is empty with the hint "e.g. Weekly sales summary", Cards is on "All KPI cards", and "Create report" is disabled until a name that is not only spaces is typed

#### Scenario: Edit report shows its dashboard read-only

- **WHEN** the dialog is opened from the row of "Monday KPIs" on "Shop sales" as "Edit report"
- **THEN** Dashboard is read-only showing "Shop sales" (no chevron, no list to open, not `disabled`, in the tab order), and a save sends no `dashboardId`

#### Scenario: Choosing a time zone by search

- **GIVEN** the dialog "Email report" opened by a viewer whose browser reports `Europe/Kyiv`
- **WHEN** the person opens Time zone, types "lisb", presses Enter, fills the rest and presses "Create report"
- **THEN** Time zone showed "Kyiv · UTC+2" before, shows "Lisbon · UTC+0" after Enter, and `POST /reports` is sent with `timezone: "Europe/Lisbon"`


## ADDED Requirements

### Requirement: The Dashboard select

In a new report opened from "New report", Dashboard SHALL be the searchable select of `form-components` (`SelectInput` `searchable`, `SelectMenu` as the source picker in Ask AI), with these rules (#873 items 1 to 5 and her answers of 6 Dec):

- **Which dashboards.** Only the dashboards the caller can edit that have at least one `KpiCard` (a row of `GET /dashboards` whose `layout` holds an item with `type` `"KpiCard"`), newest change first (`updatedAt` descending, as the API orders them; ties by name, then id). A dashboard the caller cannot edit, or with no KPI card, SHALL NOT be listed, also when it is the only one.
- **A row.** The dashboard's title as the label and, as `trailing`, "<source> · <date of the last change>", for example "Sales CRM · 4 Dec". `<source>` is the name of the dashboard's source (`GET /sources`, by `sourceId`); `<date>` is `updatedAt` (the last stored version) in the viewer's time zone, written by the one formatter of `date-formats` (`formatDay`, "unless-current": day first, "4 Dec", and "4 Dec 2025" for another year than the current one). Two dashboards with the same title SHALL both be listed; the trailing text tells them apart. Only rows whose title, source name and date text are all the same as another row's SHALL show the time as well, "<source> · <date>, <time>" ("Shop orders · 4 Dec, 14:30"; "4 Dec 2025, 14:30" for another year; 24 hours, in the viewer's time zone, by `formatDayTime` of `date-formats`); the other rows show no time. No id is shown anywhere.
- **The trigger** SHALL read "<name> · <source>" (the label and the source name, without the date), through `valueText`; for a row that shows the time it SHALL read "<name> · <source> · <date>, <time>", for example "Sales overview · Shop orders · 4 Dec, 14:30".
- **No dashboard with KPI cards.** When the caller can edit no dashboard with a `KpiCard`, Dashboard SHALL be the read-only select of `form-components` ("The read-only select": no chevron, no list, in the tab order) showing "No dashboards with KPI cards"; the menu SHALL NOT open (a menu with only the pinned line looks broken); nothing is chosen; in place of Cards the dialog SHALL show "None of the dashboards you can edit has a KPI card. Add one to a dashboard first." (a line in `body`, `text-muted`); and "Create report" SHALL be disabled. The Reports page button "New report" says nothing about this.
- **The pinned line.** Under the search field, pinned (it does not scroll with the list), the `note` of the select: "Dashboards without KPI cards aren't listed." (`caption`, `text-subtle`). With no match for the query, the list SHALL show the message "No dashboard with KPI cards matches “<query>”." (`MenuMessage` `empty`), and the pinned line stays above it.
- **The search** matches the title, the source name and the date text (also the time of a row that shows it).

The read-only Dashboard (from the dashboard menu, and of a saved report) SHALL be unchanged: the title only, no chevron, no list.

#### Scenario: Only dashboards with KPI cards, newest first

- **GIVEN** an editor who can edit "Sales" (KPI cards, changed 4 Dec), "Ops" (KPI cards, changed 6 Dec) and "Charts only" (a line chart and a table), and can only view "Board" (KPI cards)
- **WHEN** the person opens the report dialog from "New report" and opens Dashboard
- **THEN** the list holds "Ops" and then "Sales" and no other row

#### Scenario: A row and the trigger

- **GIVEN** "Weekly sales" on the source "Sales CRM", last changed 4 Dec of this year
- **WHEN** Dashboard is opened, and the row is chosen
- **THEN** the row shows "Weekly sales" with "Sales CRM · 4 Dec" at its right, and the trigger then reads "Weekly sales · Sales CRM"

#### Scenario: The same name twice

- **GIVEN** two dashboards named "Weekly sales", on "Sales CRM" (4 Dec) and on "Shop DB" (20 Nov)
- **WHEN** Dashboard is opened
- **THEN** both rows are listed, with "Sales CRM · 4 Dec" and "Shop DB · 20 Nov" and no time, and no id is shown

#### Scenario: Identical rows show the time

- **GIVEN** two dashboards named "Sales overview" on "Shop orders", both last changed on 4 Dec of this year, at 14:30 and at 16:05, and a third, "Ops", on "Shop orders"
- **WHEN** Dashboard is opened, and the first is chosen
- **THEN** the two rows show "Shop orders · 4 Dec, 14:30" and "Shop orders · 4 Dec, 16:05", "Ops" shows its date without a time, and the trigger reads "Sales overview · Shop orders · 4 Dec, 14:30"

#### Scenario: Another year with the time

- **GIVEN** two identical rows last changed on 4 Dec of last year
- **WHEN** Dashboard is opened
- **THEN** their rows show "<source> · 4 Dec 2025, <time>" with the year of last year

#### Scenario: No dashboard has a KPI card

- **GIVEN** an editor who can edit only dashboards with no `KpiCard`
- **WHEN** the dialog is opened from "New report"
- **THEN** Dashboard is read-only and shows "No dashboards with KPI cards", pressing it or Enter or ArrowDown opens no menu, Cards shows "None of the dashboards you can edit has a KPI card. Add one to a dashboard first.", and "Create report" is disabled also with a name typed

#### Scenario: The pinned line stays

- **GIVEN** more dashboards than fit in the list
- **WHEN** Dashboard is opened and the list is scrolled
- **THEN** "Dashboards without KPI cards aren't listed." stays under the search field in `caption` and `text-subtle`, and does not scroll with the rows

#### Scenario: No match

- **WHEN** the person types "zzz" in the search field of Dashboard
- **THEN** the list shows "No dashboard with KPI cards matches “zzz”.", the pinned line is still shown, and the value is unchanged

#### Scenario: Read-only from the dashboard menu

- **WHEN** the dialog opens from "Email report…" of the dashboard "Shop sales"
- **THEN** Dashboard is read-only and shows "Shop sales", as before

#### Scenario: No new request for the list

- **WHEN** the report dialog opens from "New report"
- **THEN** the dashboards come from one `GET /dashboards` and the sources from one `GET /sources`, and no `GET /dashboards/{id}` is sent for any row

### Requirement: The cards of a dashboard with no KPI card

Opened from the "Email report…" item of a dashboard's ⋯ menu, a dashboard with no `KpiCard` SHALL keep the item enabled (a disabled menu item gives no reason, and a tooltip on it works neither by touch nor by keyboard) and the dialog SHALL open. The Dashboard field is read-only. In place of Cards (the SegmentedControl, the list and the hint) the dialog SHALL show "This dashboard has no KPI cards. Add one to email this dashboard." (a line in `body`, `text-muted`), and "Create report" SHALL be disabled. The same line replaces the cards of an existing report whose dashboard has lost its last KPI card, with Save as usual (the name, schedule and recipients can still change) and Preview email and Send test unchanged; when that report is already in the `no_widgets` error ("No cards to send"), only the error Notice SHALL be shown and the line SHALL be left out, as they say the same thing. The cards of "Choose cards" are only `KpiCard`s. The checked cards of "Choose cards" SHALL start from `report.widgetIds` without the ids that are no longer a `KpiCard` of the dashboard (deleted, or changed to another type), and a save SHALL send only ids that are `KpiCards` of the dashboard, so that a deleted card cannot cause `422` `not_reportable`.

#### Scenario: The menu item stays enabled

- **GIVEN** a dashboard of a line chart and a table, and an editor
- **WHEN** the editor opens ⋯ of the dashboard
- **THEN** "Email report…" is shown, enabled and not `aria-disabled`

#### Scenario: The dialog explains

- **WHEN** "Email report…" is chosen on that dashboard and a name is typed
- **THEN** the dialog "Email report" opens, Dashboard is read-only, Cards shows no SegmentedControl and instead "This dashboard has no KPI cards. Add one to email this dashboard.", and "Create report" is disabled

#### Scenario: A saved report whose dashboard lost its last KPI card

- **GIVEN** a saved report on a dashboard whose last KPI card was deleted, not in the `no_widgets` error
- **WHEN** it is opened as "Edit report", the name is changed and "Save" is pressed
- **THEN** Cards shows "This dashboard has no KPI cards. Add one to email this dashboard." in place of the cards, Save is enabled, and the save is sent as usual

#### Scenario: No duplicate of the error

- **GIVEN** the same report in the `no_widgets` error
- **WHEN** it is opened as "Edit report"
- **THEN** the error Notice "No cards to send" is shown and the line "This dashboard has no KPI cards. Add one to email this dashboard." is not

#### Scenario: A deleted card is not sent

- **GIVEN** a saved report on "Choose cards" with the cards "Orders" and "Revenue", and "Revenue" deleted from the dashboard
- **WHEN** the report is opened, a card "Refunds" is checked and Save is pressed
- **THEN** one checkbox per remaining `KpiCard` is shown, `PATCH /reports/{id}` carries `widgetIds` of "Orders" and "Refunds" only, and the answer is not `422` `not_reportable`

#### Scenario: Only KPI cards are listed

- **GIVEN** a dashboard of two `KpiCard`s and a line chart
- **WHEN** Cards is set to "Choose cards"
- **THEN** two checkboxes are shown, one per `KpiCard`

### Requirement: When nothing can send the report

When email is not available (`jobs.email.available` false) and no webhook can be chosen (`jobs.webhooks.available` false, or `GET /webhooks` returns none), the report dialog, new or saved, SHALL show one `Notice` with tone warning at the top of the dialog, first, above the paused and error Notices of a saved report and above Name, in place of the Email field and the Webhooks list (#873 items 8 to 10 and her answer of 6 Dec). While it is shown, the per-channel warnings of the report (`report.warnings`) SHALL be hidden, as they repeat it; the paused and error Notices stay:

- the title is "A report can't be sent yet" in a new report and "This report can't be sent" in a saved one;
- the body for an `admin` is "Email isn't set up on this server and there are no webhooks. Set up email on the server, or add a webhook in Settings → Webhooks." where "Settings → Webhooks" is a link to `#/settings/webhooks`;
- the body for an `editor` is "Email isn't set up on this server and there are no webhooks. Ask an admin to set up email or add a webhook." with no link.

"Create report" (new), "Save" and "Send test" (saved) SHALL be disabled while this Notice is shown and carry the tooltip "Nothing can send this report". "Preview email" SHALL stay enabled (it sends nothing). Each of the three buttons SHALL be `aria-disabled="true"` rather than `disabled`, so that it can take keyboard focus and the tooltip shows on focus and on hover; pressing it does nothing. A saved report SHALL still be paused, resumed or deleted from its row menu on the Reports page. The refusal `channel_unavailable` of the server is the reason: an enabled button would only fail. The error "Add at least one address or one webhook" SHALL be shown only when at least one channel exists and the person pressed "Create report" or "Save" with no address and no webhook chosen. When only one of the two channels exists the dialog shows that channel's field as before and no Notice.

#### Scenario: Admin, new report

- **GIVEN** email is off, `jobs.webhooks.available` is true and no webhook exists, and the caller is an `admin`
- **WHEN** the report dialog opens from "New report"
- **THEN** the first thing in the dialog is a warning Notice titled "A report can't be sent yet" with the body "Email isn't set up on this server and there are no webhooks. Set up email on the server, or add a webhook in Settings → Webhooks.", "Settings → Webhooks" is a link to `#/settings/webhooks`, there is no Email field and no Webhooks list

#### Scenario: Editor, saved report

- **GIVEN** the same server and an `editor`
- **WHEN** a saved report is opened from its row
- **THEN** the Notice is titled "This report can't be sent" with the body "Email isn't set up on this server and there are no webhooks. Ask an admin to set up email or add a webhook." and no link

#### Scenario: The button says why

- **GIVEN** the Notice is shown and Name is filled
- **WHEN** the person hovers "Create report", and again focuses it with Tab
- **THEN** the tooltip "Nothing can send this report" shows each time, the button is `aria-disabled="true"`, and pressing it or Enter sends no request

#### Scenario: The Notice comes first and hides the warnings

- **GIVEN** a saved report that is paused for a reason other than `manual`, with a `report.warnings` entry for a channel, on a server where nothing can send it
- **WHEN** the report is opened
- **THEN** the order is the "This report can't be sent" Notice, then the paused Notice, and no per-channel warning is shown; when the report is in `error`, its error Notice stays under the first Notice in the same way

#### Scenario: Send test is disabled, Preview is not

- **GIVEN** the Notice is shown for a saved report
- **WHEN** the person hovers "Send test" and focuses it with Tab, presses it, and then presses "Preview email"
- **THEN** the tooltip "Nothing can send this report" shows each time, "Send test" is `aria-disabled="true"` and sends no request, and "Preview email" sends `POST /reports/{id}/run` once and shows the preview

#### Scenario: A saved report can still be paused or deleted

- **GIVEN** a saved report on that server
- **WHEN** its ⋯ row menu is opened
- **THEN** "Pause" or "Resume" and "Delete report" are offered as before

#### Scenario: One channel exists

- **GIVEN** email is off and one webhook exists
- **WHEN** the dialog opens
- **THEN** there is no Notice, the info Notice of email off and the Webhooks list are shown as before, and "Create report" follows the Name rule only

#### Scenario: The error needs a channel

- **GIVEN** email is on and Name is filled
- **WHEN** "Create report" is pressed with no address and no webhook
- **THEN** the error "Add at least one address or one webhook" is shown as before, and no `POST /reports` is sent
