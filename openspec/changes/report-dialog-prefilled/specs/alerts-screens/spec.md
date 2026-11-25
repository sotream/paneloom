## MODIFIED Requirements

### Requirement: The report dialog

The report dialog (`Dialog` `type=report`) SHALL be titled "Email report" for a new report and "Edit report" for an existing one. It opens from "New report" and a row of the Reports page, and from "Email report…" of the dashboard menu (`app-navigation` "Dashboard page header"). Opened from the dashboard menu, it is the new-report dialog with that dashboard chosen, and that dashboard cannot be changed (a report belongs to one dashboard). In a new report, from either entry, Name SHALL start empty with the hint "e.g. Weekly sales summary" (a placeholder: shown while the field is empty, also while it is focused, and gone once the person types), Cards SHALL start at "All KPI cards" with no card list shown, and "Create report" SHALL be disabled while Name is empty or only spaces. It SHALL have these fields, in order:

- **Name.**
- **Dashboard**: a Select of the dashboards the caller can edit, from "New report". From the dashboard menu, and for an existing report (`dashboardId` cannot change), it SHALL be the read-only select of `form-components` ("The read-only select") showing the dashboard's title.
- **Cards**: a SegmentedControl "All KPI cards" | "Choose cards". "All KPI cards" sends `widgetIds: null` and sends every card, including ones added later, in layout order. "Choose cards" shows a checkbox per KPI card in layout order, at most 12 checked. The hint is "Up to 12 cards. Charts and tables can't be in a report yet."
- **Repeat**: a SegmentedControl "Daily" | "Weekly" | "Monthly". Weekly shows "Days" (the DayPicker, sent as ISO `weekdays`, 1 is Monday). Monthly shows "Day of month" (a Select of "1st" … "28th" and "Last day", sent as `dayOfMonth` 1 to 28 or `"last"`).
- **Time** (a 112 px TextField, 24-hour `HH:MM`) and **Time zone** (a Select of the IANA zones of the browser, the viewer's zone first), sent as `schedule.time` and `timezone`.
- **Email**: the RecipientsField, or the email Notice of the Alerts tab when email is off.
- **Webhooks**: a checkbox per destination; absent when there is none.
- **Preview** (existing reports only): the `subject` and `text` of `POST /reports/{id}/run` as plain text, "Subject: <subject>", an empty line and the text, in `code` on `surface-sunken`, with the hint "What the next email will say, read now. Nothing was sent." The preview SHALL be read when "Preview email" is pressed, not when the dialog opens.

Above the fields of an existing report, a paused report whose `disabledReason` is not `manual` SHALL show the `Notice` warning of its reason for the caller's role, and a report in `error` the `Notice` error of its `lastErrorClass` ("The words of the job screens").

The footer of a new report SHALL be "Cancel" and "Create report". The footer of an existing report SHALL be "Preview email" (ghost, play), "Send test" (ghost, send), "Cancel" and "Save". Preview email and Send test appear only once the report exists. The Send test result is the Notice of the alert form, above the footer. The errors follow the alert form's rule.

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
- **THEN** Dashboard is an editable select of the dashboards the caller can edit, Name is empty with the hint "e.g. Weekly sales summary", Cards is on "All KPI cards", and "Create report" is disabled until a name that is not only spaces is typed

#### Scenario: Edit report shows its dashboard read-only

- **WHEN** the dialog is opened from the row of "Monday KPIs" on "Shop sales" as "Edit report"
- **THEN** Dashboard is read-only showing "Shop sales" (no chevron, no list to open, not `disabled`, in the tab order), and a save sends no `dashboardId`

