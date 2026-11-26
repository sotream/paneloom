## Context

Input: issue #716 and the Figma nodes it names, read through the Figma MCP (SelectMenu 615:24257 description "Currency specifics", the examples 617:24376 and 617:24738, Dialog type=currency 617:24338, Upload 383:4180, Sources ⋯ menu 589:21670). Only design decisions are taken from them.

Today (`main` at 39e4de30):

- Storage and API: `sources.currency` is a nullable column (`0009_source_currency.sql`). `POST /api/v1/sources` and `POST /api/v1/sources/csv` take an optional `currency` and store `null` without one (`readCurrency(...) ?? null` in `packages/backend/src/api/sources.ts`). `PATCH /api/v1/sources/:id` takes only `{ currency }`, a code or `null`, is admin only (`sources-api` "A source has an optional currency") and needs `use` on the source (`grants.ts`, which every admin has). A code is valid when `Intl.supportedValuesOf("currency")` of the server's Node contains it.
- Formatting: `formatValue` (`packages/frontend/src/charts/format.ts`) formats a `currency` value by the widget's `unit`, else the source's code through `Intl.NumberFormat("en-US", { style: "currency" })`, else the plain number ("1,344,500", `number-formats` "Neither"). The run result carries the source's `currency`.
- UI: `CurrencySelect` in `Sources.tsx` is a native `SelectInput` with "None" (value ""), "Common currencies" (9 codes) and "All other currencies" (every runtime code), labels "USD · US Dollar"; `CurrencyDialog` is a `Dialog type="upload"` titled "Currency of <name>"; the ⋯ item reads "Currency"; the hint reads "Formatting only, nothing is converted. You can change it later."

What the runtime reports (Node 26.13, ICU 78.3, CLDR 48, the same data as current Chrome): `Intl.supportedValuesOf("currency")` has 162 codes, with withdrawn ones (`HRK`, `ZWL`, `SLL`, `CUC`); it has no `XAU` (the metal codes are not in it) and lacks `VED`, which ISO lists as active. `Intl.DisplayNames(["en"], { type: "currency" })` gives title case names ("US Dollar", "Ukrainian Hryvnia", "United Arab Emirates Dirham", "British Pound"), with exceptions ("Caribbean guilder"). The narrow symbol of UAH is "₴", of AED "AED", of AFN "؋", of MXN, ARS, CLP "$". With the default `currencyDisplay` (what widgets use), 1240.5 is "$1,240.50", "€1,240.50", "UAH 1,240.50", "MX$1,240.50", "¥1,241", "KWD 1,240.500".

## Answer to the designer's question

Yes, a source can have no currency, and that is the default. `currency` is `null` unless someone chooses one; "None" already maps to `null` (the select's "" is sent as no `currency` on create and as `{ currency: null }` on PATCH); a money value of such a source is shown as a plain number ("1,344,500"), and the card's meta line has no currency segment. No API, storage or formatting change is needed.

## Decisions

1. **The list is a checked-in copy of ISO 4217 List One**, as she asked, in `currencies.ts`: code and the alpha-2 region codes of the entities List One names. Names come from `Intl.DisplayNames` (her rule), region names too (`type: "region"`), so the file holds no English text to keep up. The header comment names the List One amendment and date; it is updated by a pull request when SIX publishes an amendment (a few a year, usually a new or withdrawn code). A unit test checks that every code is accepted by the server's check, so the UI never offers a code the PATCH would refuse; that is why `VED` is left out on Node 26.
2. **Which X-codes stay.** Her text excludes "X-codes for metals and funds". Five X-codes are the money of countries (`XAF`, `XOF` CFA francs, `XCD`, `XCG`, `XPF`), so they stay; the metals, bond units, SDR, test and "no currency" codes go, and so do the fund codes that are not X-codes (`BOV`, `CLF`, `MXV`, …).
3. **The server's check does not change.** It keeps accepting any runtime code, so a source stored with `HRK` (possible today) stays valid; the UI shows such a value as one more row instead of losing it. Narrowing the API to the list is not needed for anything she drew (decided by the owner, item 1 below).
4. **The hint shows what the widgets show.** The example is 1240.5 through the same `formatValue` as a table cell. For UAH that is "UAH 1,240.50", not the drawn "₴1,240.50": widgets use the default symbol display, which writes the code where the symbol is ambiguous in English. A hint that promised "₴" while the dashboard showed "UAH" would be wrong. For "None" it is "Money values show as plain numbers: 1,240.5" (the plain number widgets show; #723 replaced "Formatting only, nothing is converted. Example: 1,240.5", which does not fit when nothing is formatted). The trailing text of a row is the code only, for the same reason: the symbol stays searchable but is not shown (#723).
5. **`leading` in `SearchableSelect`** carries "None" (Figma: first row, outside sections, not in results). It is generic, like the other props; the time zone field does not pass it.
6. **Dashboard names**: the count is the card's `dashboardCount` (already loaded, exact), the names come from `GET /api/v1/dashboards?sourceId=` made by the dialog (as the delete dialog does). An admin sees every dashboard (`per-resource-access`), so the names are complete. At most three names, then "and K more": the line stays one or two lines in a 440 px dialog. Failure or loading only drops the names; the dialog is still usable (designer question 4).
7. **Save without a change sends nothing**; the old dialog always sent a PATCH, which only wrote a log line.
8. **Who may change it**: admin only, as today. `PATCH /sources/:id` checks the role `admin` and `use` on the source; creating a source is admin only too. Per-resource access adds nothing here: grants never give an editor admin rights on a source. Decided by the owner, item 2 below.
9. **Field order in Upload CSV.** Figma 383:4180 draws Name, File, then the currency field; the code has File, then Name (prefilled from the file name, `readable-names-ui`), then the currency field. The currency field is last in both, so the code's order stays (designer question 5).

## Designer follow-up (#723)

On #716 the designer agreed answers 1, 2, 4 and 5: Intl names as they are; the hint shows what widgets show; at most three dashboard names, then "and K more."; the app's Upload CSV order. Answer 3 ("None") changed in #723: trailing text is the code only ("UAH", not "UAH · ₴"; "₴" still finds UAH, the trigger "UAH · Ukrainian Hryvnia" is unchanged), and the "None" hint is "Money values show as plain numbers: 1,240.5"; with a currency the hint stays "Formatting only, nothing is converted. Example: UAH 1,240.50". Correction: Node 26's `Intl.supportedValuesOf("currency")` does not contain `XAU`; the server accepts exactly what that call returns.

## Non-goals

- Converting values, a per-widget currency, a currency per column.
- Narrow symbols in widgets (a `number-formats` change, if wanted).
- The time zone field, the Ask AI source select.

## Decided by the owner (2026-11-25)

1. The server does not refuse codes outside the list: create and `PATCH` keep accepting any code of `Intl.supportedValuesOf("currency")`, as today (decision 3).
2. Changing the currency stays admin only (decision 8).

## Open questions

For the designer (to batch on #716):

1. Names: `Intl.DisplayNames` gives "US Dollar", "Ukrainian Hryvnia", "British Pound", "United Arab Emirates Dirham", while Figma shows "US dollar", "UAE dirham". Recommendation: take Intl's names unchanged (her own rule, no text table to keep), so the trigger reads "UAH · Ukrainian Hryvnia". Lowercasing would break "US", and short forms like "UAE dirham" would need our own table of about 155 names.
2. The example's symbol: widgets show "UAH 1,240.50", so the hint does too (decision 4); "₴1,240.50" would need widgets to use narrow symbols, where MXN, ARS, CLP, COP and USD all become "$". Recommendation: keep the widgets' format and the honest hint.
3. "None": hint "Formatting only, nothing is converted. Example: 1,240.5", trigger "None — show plain numbers". Recommendation: as written; a shorter trigger "None" would hide what it means.
4. Many dashboards: at most three names, then "and K more." Recommendation: as written.
5. Upload CSV order: File, Name, then "Show money values in" (code), not Name, File (Figma). Recommendation: keep the code's order, since Name is prefilled from the file.
