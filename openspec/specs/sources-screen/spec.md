# sources-screen Specification

## Purpose
TBD - created by archiving change source-currency. Update Purpose after archive.

## Requirements

### Requirement: An admin sets a source's currency

The currency field SHALL be a searchable `SelectInput` ("The searchable select" of `form-components`) labelled "Show money values in", in Connect's "Advanced" section and as the last field of "Upload CSV", starting on "None". A create request SHALL carry `currency` only when a code is chosen; with "None" the source gets `currency` `null`. Every card shows its currency in its meta line. An admin SHALL change it from "Currency…" in the card's ⋯ menu ("The Currency dialog"); others have no ⋯ and no field.

#### Scenario: Add with a currency

- **WHEN** an admin uploads a CSV, opens "Show money values in", types "usd", presses Enter and presses Upload
- **THEN** the trigger shows "USD · US Dollar" and the request carries `currency=USD`

#### Scenario: Add with None

- **WHEN** an admin connects a PostgreSQL source and leaves "Show money values in" on "None — show plain numbers"
- **THEN** the create request has no `currency` key, and the new card's first meta line has no currency segment

#### Scenario: In Connect, inside Advanced

- **WHEN** an admin opens Connect and then "Advanced"
- **THEN** "Show money values in" is in the Advanced section after "CA certificate", and is not visible while the section is closed

#### Scenario: In Upload CSV, last

- **WHEN** an admin opens Upload CSV
- **THEN** the fields are, in order, the file, Name and "Show money values in" on "None — show plain numbers"

#### Scenario: Change in the menu

- **WHEN** an admin chooses "Currency…" in a card's menu, picks "Euro" and presses Save
- **THEN** one `PATCH /api/v1/sources/:id` carries `{ currency: "EUR" }`, the dialog closes and the card's first meta line ends with "EUR"

#### Scenario: Back to None

- **GIVEN** a source with `currency` "UAH"
- **WHEN** the admin opens "Currency…", picks "None — show plain numbers" and presses Save
- **THEN** one `PATCH` carries `{ currency: null }` and the card's meta line has no currency segment

#### Scenario: Change at once

- **WHEN** an admin changes the value in the dialog from "None" to "Euro"
- **THEN** no request is sent until Save, and Save sends one `PATCH` with `{ currency: "EUR" }`

#### Scenario: Cancel

- **WHEN** the admin cancels the Currency dialog
- **THEN** no request is sent and the currency is unchanged

#### Scenario: A viewer

- **WHEN** a person with the role `viewer` or `editor` opens Sources
- **THEN** the currency is part of the card's meta text and there is no ⋯ menu, no "Currency…" and no currency field

### Requirement: The currency list

The rows SHALL come from a static list in `packages/frontend/src/currencies.ts`, not from `Intl.supportedValuesOf("currency")`: the active codes of ISO 4217 List One (published by SIX), sorted by code, each with the ISO 3166 alpha-2 codes of the entities List One names for it (`EU` for the European Union). Fund codes and the X-codes that are no country's money SHALL be left out; the regional currencies `XAF`, `XCD`, `XCG`, `XOF` and `XPF` stay.

#### Scenario: The list is sound

- **WHEN** the unit test of `currencies.ts` runs
- **THEN** the codes are unique and sorted, every region code has an English name from `Intl.DisplayNames` with `type: "region"`, none of `BOV`, `CHE`, `CHW`, `CLF`, `COU`, `MXV`, `USN`, `UYI`, `UYW`, `XAG`, `XAU`, `XBA`, `XBB`, `XBC`, `XBD`, `XDR`, `XPD`, `XPT`, `XSU`, `XTS`, `XUA`, `XXX` is present, `XAF`, `XCD`, `XCG`, `XOF`, `XPF`, `UAH`, `USD`, `EUR` and `GBP` are present, and there are between 140 and 170 entries

### Requirement: Keeping the currency list current

The header comment of `currencies.ts` SHALL name the List One amendment and its date. A code SHALL be in the list only when the server's check (`Intl.supportedValuesOf("currency")` of the Node version the image ships) accepts it, so every row can be saved; a code List One has and that runtime lacks (`VED` on Node 26) is left out with a comment naming it. The list SHALL be updated by a pull request when SIX publishes an amendment; nothing is fetched at build or run time.

#### Scenario: Every row can be saved

- **WHEN** the unit test of `currencies.ts` runs
- **THEN** every code of the list is in `Intl.supportedValuesOf("currency")` of the running Node, and the file names its List One amendment and date

### Requirement: A stored currency outside the list

A stored currency that is not in the list (set through the API, for example `HRK`) SHALL still be shown in the trigger and SHALL be one more row of "All currencies" at its place by code, so the value is never lost and Save without a change sends nothing.

#### Scenario: A stored code outside the list

- **GIVEN** a source whose `currency` is `HRK`
- **WHEN** the admin opens its Currency dialog and then the menu
- **THEN** the trigger shows "HRK · Croatian Kuna", the row "Croatian Kuna" is in "All currencies" between `HNL` and `HTG` with the check, and Save without a change sends nothing

### Requirement: Currency row texts

Each row SHALL have the label `new Intl.DisplayNames(["en"], { type: "currency" }).of(code)` unchanged (the code when there is no name) and the trailing text the code alone ("UAH"), never the symbol: widgets show "UAH 1,240.50", so a symbol in the list would promise a look the dashboards do not have. The symbol stays a search term (the narrow symbol, see "Currency search"). The trigger SHALL show "<code> · <label>".

#### Scenario: Labels, trailing texts and the trigger

- **WHEN** the rows of UAH, USD, AED and AFN are shown and UAH is chosen
- **THEN** they read "Ukrainian Hryvnia" `UAH`, "US Dollar" `USD`, "United Arab Emirates Dirham" `AED` and "Afghan Afghani" `AFN`, no trailing text contains a symbol, and the trigger reads "UAH · Ukrainian Hryvnia"

### Requirement: Currency order

With no query the list SHALL start with "None — show plain numbers" outside any section ("A first option outside the sections" of `form-components`; `null` on the wire), then the section "Suggested": the locale's currency followed by USD, EUR and GBP, no code twice, then "All currencies": every other row by code. The trigger for "None" SHALL read "None — show plain numbers". (Figma 617:24376 light, 617:24558 dark.)

#### Scenario: Opening on UAH with a Ukrainian browser

- **GIVEN** the browser's language is `uk-UA` and the value is `UAH`
- **WHEN** the menu opens
- **THEN** the rows read, from the top: "None — show plain numbers" with no trailing text, the section "Suggested" with Ukrainian Hryvnia (checked and active), US Dollar, Euro and British Pound, then the section "All currencies" starting with United Arab Emirates Dirham and Afghan Afghani, and no Suggested code appears again under "All currencies"

#### Scenario: None is chosen

- **GIVEN** a source with `currency` `null`
- **WHEN** its Currency dialog opens and the admin opens the menu
- **THEN** the trigger shows "None — show plain numbers", that row has the check and `aria-selected="true"` and is active

### Requirement: The locale's currency

The locale's currency SHALL be the first row by code whose region codes contain the region of `new Intl.Locale(navigator.language).maximize()`. With no region, or no row for it, "Suggested" SHALL be USD, EUR and GBP.

#### Scenario: An English browser

- **GIVEN** the browser's language is `en-US`
- **WHEN** the menu opens
- **THEN** "Suggested" holds US Dollar, Euro and British Pound, once each

#### Scenario: A German browser

- **GIVEN** the browser's language is `de-DE`
- **WHEN** the menu opens
- **THEN** "Suggested" holds Euro, US Dollar and British Pound, in that order

#### Scenario: A browser with no region

- **GIVEN** the browser's language is `eo`
- **WHEN** the menu opens
- **THEN** "Suggested" holds US Dollar, Euro and British Pound

### Requirement: Currency search

The search field SHALL be named and have the placeholder "Search currencies". The search SHALL match, ignoring case and accents, the label, the code, the narrow symbol and the English names of the row's regions, as substrings. Results SHALL be one flat list in code order; "None — show plain numbers" is never a result. No match SHALL show "No currencies match “<query>”."

#### Scenario: Search "peso" (Figma 617:24738)

- **WHEN** the person types "peso"
- **THEN** the results begin Argentine Peso, Chilean Peso, Colombian Peso, Cuban Peso, Dominican Peso, Mexican Peso, Philippine Peso, Uruguayan Peso, every result's label holds "peso", they are in code order, the first is active, and the value is unchanged

#### Scenario: By code, symbol and country

- **WHEN** the person types "uah", then "₴", then "ukraine", then "germany"
- **THEN** each of the first three lists Ukrainian Hryvnia, and "germany" lists Euro

#### Scenario: Accents

- **WHEN** the person types "bolivar"
- **THEN** Venezuelan Bolívar is listed

#### Scenario: None is not a result

- **WHEN** the person types "none", then "plain"
- **THEN** "None — show plain numbers" is not listed, and with no other match the list shows only "No currencies match “none”." (then “plain”)

### Requirement: The currency hint

The hint of the currency field SHALL be "Formatting only, nothing is converted. Example: <example>" for a currency, <example> being 1240.5 formatted exactly as a table cell of a `currency` column of that source (`formatValue`), and "Money values show as plain numbers: 1,240.5" for "None" (the plain number widgets show). It SHALL follow the value as soon as it changes, before Save. It is the field's `aria-describedby` text, not a live region; an error of the field replaces it.

#### Scenario: The examples

- **WHEN** the value is USD, EUR, UAH, JPY, KWD and then "None"
- **THEN** the hint reads "Formatting only, nothing is converted. Example: $1,240.50", "… Example: €1,240.50", "… Example: UAH 1,240.50", "… Example: ¥1,241", "… Example: KWD 1,240.500" and, for "None", "Money values show as plain numbers: 1,240.5"

#### Scenario: The example follows the choice

- **GIVEN** the Currency dialog is open on "None"
- **WHEN** the admin picks "Euro"
- **THEN** the hint changes from "Money values show as plain numbers: 1,240.5" to "Formatting only, nothing is converted. Example: €1,240.50" and no request has been sent

#### Scenario: Same as the widgets

- **GIVEN** a source with `currency` "UAH" and a table widget with a `currency` column holding 1240.5
- **WHEN** the dashboard is shown and the source's Currency dialog is opened
- **THEN** the cell's text and the hint's example are the same string

### Requirement: The Currency dialog

"Currency…" SHALL open a `Dialog` of type `currency` (Figma 617:24338) titled "Currency of “<name>”" (curly quotes), holding the currency field (focus on its trigger when it opens), the dashboards line of "The dashboards a currency change touches", and the footer "Cancel" and "Save" (primary, `type="submit"`). Cancel, Close and Escape SHALL close it with no request; a click on the scrim closes it only while the value is unchanged.

#### Scenario: Two dashboards (Figma 617:24338)

- **GIVEN** a CSV source "Shop orders" with `currency` "UAH" used by the dashboards "Sales overview" and "Orders"
- **WHEN** an admin chooses "Currency…"
- **THEN** a dialog named "Currency of “Shop orders”" opens with focus on the trigger "Show money values in UAH · Ukrainian Hryvnia", the hint "Formatting only, nothing is converted. Example: UAH 1,240.50", the line "Changes how money looks on 2 dashboards: Sales overview, Orders." and the buttons Cancel and Save

#### Scenario: Escape with the menu open

- **GIVEN** the dialog is open and the currency menu is open
- **WHEN** the admin presses Escape
- **THEN** the menu closes and the dialog stays open; a second Escape closes the dialog with no request

#### Scenario: Both themes and a phone

- **WHEN** the dialog with its menu open is shown at 1440 px and 375 px wide in the light and the dark theme
- **THEN** at 375 px the dialog is the full width less 16 px on each side, the menu lies inside the viewport, the trailing texts are not cut, the page has no horizontal scroll, and the a11y check (axe) passes with no new allowlist entry in every case

### Requirement: The dashboards a currency change touches

When the source's `dashboardCount` <n> is more than 0, the dialog SHALL show "Changes how money looks on <n> dashboards: <names>." ("1 dashboard"), in `body` and `text-muted`. <names> SHALL be the titles from `GET /api/v1/dashboards?sourceId=<id>`, which the dialog requests, in its order: at most three joined by ", ", then " and <k> more" when <n> is larger. Titles wrap, never cut. While loading or after a failure the line has no names and no error. With <n> 0 there is no line and no request.

#### Scenario: Many dashboards

- **GIVEN** a source used by 5 dashboards
- **WHEN** the dialog has loaded the dashboards
- **THEN** the line names the first three in the answer's order and ends with "and 2 more."

#### Scenario: No dashboards

- **GIVEN** a source with `dashboardCount` 0
- **WHEN** the dialog opens
- **THEN** there is no "Changes how money looks" line and no request to `GET /api/v1/dashboards`

#### Scenario: The list fails

- **GIVEN** `GET /api/v1/dashboards` answers 500
- **WHEN** the dialog of a source used by 2 dashboards opens
- **THEN** the line reads "Changes how money looks on 2 dashboards." and the dialog shows no error

### Requirement: Saving a source's currency

Save SHALL send one `PATCH /api/v1/sources/:id` with `{ currency }` (the code, or `null` for "None") only when the value differs from the stored one, then close the dialog and update the card; with no change it closes with no request. While the request is in flight Save and the field are disabled. A failure SHALL keep the stored value, show "The currency could not be saved. It is unchanged." in an `error` Notice at the top of the body, and keep the dialog open with the chosen value.

#### Scenario: Save with no change

- **WHEN** the admin opens the dialog and presses Save without changing the value
- **THEN** no `PATCH` is sent, the dialog closes and the currency is unchanged

#### Scenario: A failed save

- **GIVEN** `PATCH /api/v1/sources/:id` answers 500
- **WHEN** the admin picks "Euro" and presses Save
- **THEN** the Notice "The currency could not be saved. It is unchanged." is shown in the open dialog, the trigger still shows "EUR · Euro" and the card still shows the old currency

#### Scenario: Keyboard only

- **WHEN** an admin opens the card's ⋯ with the keyboard, chooses "Currency…", presses Enter on the trigger, types "eur", presses Enter, presses Tab to reach Save and presses Enter
- **THEN** one `PATCH` with `{ currency: "EUR" }` is sent and focus returns to the card's ⋯ button
