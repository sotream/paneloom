## MODIFIED Requirements

### Requirement: The report dialog

The report dialog (`Dialog` `type=report`) SHALL be titled "Email report" for a new report and "Edit report" for an existing one. It opens from "New report" and a row of the Reports page, and from "Email report…" of the dashboard menu (`app-navigation` "Dashboard page header"). Opened from the dashboard menu, it is the new-report dialog with that dashboard chosen, and that dashboard cannot be changed (a report belongs to one dashboard). In a new report, from either entry, Name SHALL start empty with the hint "e.g. Weekly sales summary" (a placeholder: shown while the field is empty, also while it is focused, and gone once the person types), Cards SHALL start at "All KPI cards" with no card list shown, and "Create report" SHALL be disabled while Name is empty or only spaces. It SHALL have these fields, in order:

- **Name.**
- **Dashboard**: a Select of the dashboards the caller can edit, from "New report". From the dashboard menu, and for an existing report (`dashboardId` cannot change), it SHALL be the read-only select of `form-components` ("The read-only select") showing the dashboard's title.
- **Cards**: a SegmentedControl "All KPI cards" | "Choose cards". "All KPI cards" sends `widgetIds: null` and sends every card, including ones added later, in layout order. "Choose cards" shows a checkbox per KPI card in layout order, at most 12 checked. The hint is "Up to 12 cards. Charts and tables can't be in a report yet."
- **Repeat**: a SegmentedControl "Daily" | "Weekly" | "Monthly". Weekly shows "Days" (the DayPicker, sent as ISO `weekdays`, 1 is Monday). Monthly shows "Day of month" (a Select of "1st" … "28th" and "Last day", sent as `dayOfMonth` 1 to 28 or `"last"`).
- **Time** (a 112 px TextField, 24-hour `HH:MM`) and **Time zone** (the searchable select of `form-components`, "The searchable select", with the rows of "Time zone rows" to "Stored and saved time zones"), sent as `schedule.time` and `timezone`.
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


#### Scenario: Choosing a time zone by search

- **GIVEN** the dialog "Email report" opened by a viewer whose browser reports `Europe/Kyiv`
- **WHEN** the person opens Time zone, types "lisb", presses Enter, fills the rest and presses "Create report"
- **THEN** Time zone showed "Kyiv · UTC+2" before, shows "Lisbon · UTC+0" after Enter, and `POST /reports` is sent with `timezone: "Europe/Lisbon"`

## ADDED Requirements

### Requirement: Time zone rows

The Time zone field SHALL hold one row per id of `Intl.supportedValuesOf("timeZone")`, each mapped to its current IANA name through `ZONE_RENAMES`, a checked-in table of renamed zones in `packages/frontend/src/time-zones.ts` (`Europe/Kiev` to `Europe/Kyiv`, `Asia/Calcutta` to `Asia/Kolkata` and the other renames a browser still reports), with no zone twice. A `UTC` row is added when the list has none, and a stored zone (renamed) when the list does not hold it. A row's value is its current name.

#### Scenario: Old names become current names

- **WHEN** the Time zone menu is opened in a browser that lists `Europe/Kiev`, `Asia/Calcutta`, `America/Sao_Paulo` and `Europe/Lisbon`, and no `UTC`
- **THEN** the rows are Kyiv, Kolkata, Sao Paulo, Lisbon and UTC with the values `Europe/Kyiv`, `Asia/Kolkata`, `America/Sao_Paulo`, `Europe/Lisbon` and `UTC`, and no row is "Kiev" or "Calcutta"

#### Scenario: A browser with current names

- **WHEN** the same menu is opened in a browser that lists `Europe/Kyiv` and `UTC`
- **THEN** there is one Kyiv row and one UTC row

#### Scenario: The rename table is sound

- **WHEN** the unit test of `time-zones.ts` runs
- **THEN** for every pair of `ZONE_RENAMES` both names are accepted by `Intl.DateTimeFormat` and have the same offset on 15 January and 15 July of the current year

### Requirement: Time zone labels and order

A row's label SHALL be the last segment of its current name with "_" as a space ("Ho Chi Minh"), and "UTC" for `UTC`. Its trailing text is the UTC offset when the dialog opens: "UTC+2", "UTC+5:30", "UTC−3" (minus sign U+2212), "UTC+0" at zero, minutes only when not zero. Rows are ordered by offset, then label, then name. With no query, "Your time zone" holds the browser's zone (renamed) and "All time zones" the rest. The trigger shows "<label> · <offset>".

#### Scenario: Labels, offsets and order (Figma 615:24258, 615:24322)

- **GIVEN** the date is 25 November 2026 and the browser lists `Europe/Kiev`, `Asia/Calcutta`, `America/Sao_Paulo`, `Europe/Lisbon` and `Asia/Ho_Chi_Minh`, and reports its own zone as `Europe/Kiev`
- **WHEN** the menu opens with no query, in the light and the dark theme
- **THEN** "Your time zone" holds "Kyiv" `UTC+2`, and "All time zones" holds, in this order, "Sao Paulo" `UTC−3` (U+2212), "Lisbon" `UTC+0`, "UTC" `UTC+0`, "Kolkata" `UTC+5:30` and "Ho Chi Minh" `UTC+7`, with no second "Kyiv"; the trigger of a new report showed "Kyiv · UTC+2"

#### Scenario: Texts

- **WHEN** the menu is open
- **THEN** the search field's placeholder and name are "Search time zones", and a query "  Atlantis " with no match shows "No time zones match “Atlantis”."

### Requirement: Time zone search

A query SHALL match, case-insensitively, a row whose label, current name, or an old name that `ZONE_RENAMES` maps to it contains it, with "_" and a space alike. A query of an offset (an optional "UTC" or "GMT", a sign "+", "-" or "−", hours, optional ":" and minutes; spaces allowed) matches the rows of that offset: with hours only, every offset with that sign and those hours (`+5` matches UTC+5, UTC+5:30, UTC+5:45); with minutes, only that offset. Countries are not searched.

#### Scenario: Search by city, id, old name and offset

- **WHEN** the person types, in turn, "kyiv", "Kiev", "europe/kyiv", "ho chi", "+5:30", "UTC+2", "GMT+2", "+2" and "−3"
- **THEN** "kyiv", "Kiev" and "europe/kyiv" each show "Kyiv"; "ho chi" shows "Ho Chi Minh"; "+5:30" shows only rows of `UTC+5:30`; "UTC+2", "GMT+2" and "+2" each show exactly the rows of `UTC+2`, "Kyiv" among them; "−3" shows the rows of `UTC−3`; each time the list has no section and its first row is active

#### Scenario: Hours only

- **WHEN** the person types "+5"
- **THEN** the rows of `UTC+5`, `UTC+5:30` and `UTC+5:45` are listed and no other

#### Scenario: No country search

- **WHEN** the person types "Ukraine"
- **THEN** the menu shows "No time zones match “Ukraine”."

### Requirement: Stored and saved time zones

A new report SHALL start on the browser's zone, renamed (`Europe/Kyiv` where the browser reports `Europe/Kiev`). An existing report whose stored zone is an old name shows its current row ("Kyiv · UTC+2", the check on Kyiv). A choice sends the row's current name; choosing the row of the zone already stored, under either name, sends no `timezone`, so the stored value is kept.

#### Scenario: A new report in a browser with old names

- **GIVEN** a browser that reports its zone as `Europe/Kiev`
- **WHEN** an editor creates a report without touching Time zone
- **THEN** `POST /reports` is sent with `timezone: "Europe/Kyiv"`

#### Scenario: A stored old name

- **GIVEN** a saved report "Monday KPIs" whose stored `timezone` is `Europe/Kiev`
- **WHEN** an editor opens Edit report, opens Time zone, chooses "Kyiv" and presses Save with no other change
- **THEN** the trigger showed "Kyiv · UTC+2" with the check on "Kyiv", no `PATCH /reports/{id}` is sent (nothing changed, the dialog closes), and the report keeps `Europe/Kiev`

#### Scenario: A stored old name, changed

- **GIVEN** the same report stored with `Europe/Kiev`
- **WHEN** the editor chooses "Lisbon" and presses Save
- **THEN** `PATCH /reports/{id}` is sent with `timezone: "Europe/Lisbon"`

#### Scenario: Keyboard, screen reader and widths

- **WHEN** the report dialog is opened in the light and the dark theme, at 1440 px and at 375 px, and the person tabs to Time zone, presses ArrowDown, types "lisbon" and presses Enter
- **THEN** the trigger's accessible name is "Time zone Kyiv · UTC+2" before and "Time zone Lisbon · UTC+0" after, focus returned to the trigger, the menu fits the viewport with no horizontal page scroll, and the browser a11y suite finds no violation with the menu open
