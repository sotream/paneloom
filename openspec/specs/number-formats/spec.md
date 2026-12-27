# number-formats Specification

## Purpose
TBD - created by archiving change source-currency. Update Purpose after archive.

## Requirements

### Requirement: Currency values use the source's currency

A value whose format is `currency` (a KPI card `format`, a chart `yFormat`, a table column of type `currency`) SHALL be formatted by precedence: the widget's `unit`, when it has one, as `<unit> <number>` as today; otherwise the run result's `currency` through `Intl.NumberFormat("en-US", { style: "currency", currency })` with that currency's own number of fraction digits, or exactly `decimals` digits when the widget sets it; otherwise the plain number as today. A line chart's value axis and a bar chart's value labels SHALL use the compact format ("Compact format of chart labels") instead; the tooltip and the table view keep this one. A `number` or `percent` format and a `delta` cell SHALL be unchanged, and a currency code `Intl` does not know SHALL fall back to the plain number.

#### Scenario: A currency and no unit

- **WHEN** the format is `currency`, the value 1344500 and the source currency `USD`
- **THEN** a KPI reads "$1,344,500.00"; with `EUR` "€1,344,500.00"; with `JPY` "¥1,344,500"

#### Scenario: The unit wins

- **WHEN** the widget has the unit "UAH" and the source currency is `USD`
- **THEN** the value reads "UAH 1,344,500", as before

#### Scenario: Neither

- **WHEN** there is no unit and no currency
- **THEN** the value reads "1,344,500", as before

#### Scenario: Decimals

- **WHEN** the widget sets `decimals` 0 and the currency is `USD`
- **THEN** the value reads "$1,344,500"

#### Scenario: A chart axis

- **WHEN** a line chart's values are in the millions and the currency is `USD`
- **THEN** its axis labels read "1M" with "USD" once above the axis, while its tooltip and table view keep "$1,000,000.00"

### Requirement: Fraction digits of money by size, and one format per table column

A value in the source's currency (no widget `unit`, no explicit `decimals`) on a KPI card SHALL show fraction digits only when its absolute value is under 1,000, and otherwise be rounded to a whole number, with no K or M abbreviation ("€12.50", "€999.99", "€1,000", "€1,344,500"). An explicit `decimals` SHALL win, a `unit` SHALL keep its own format, and with neither currency nor unit the plain number SHALL be unchanged. A table column of type `currency` SHALL use one format for all its values: the currency's fraction digits when any value of the column has a non-zero fraction in them, otherwise none. The value axis of a line chart and the value labels of a bar chart follow the compact format instead. The exact value SHALL be the currency format with the currency's own fraction digits.

#### Scenario: A KPI

- **WHEN** the value is 1344500 in EUR, and then 12.5
- **THEN** it reads "€1,344,500" and "€12.50"

#### Scenario: Rounding, not truncating

- **WHEN** the value is 1000.6 in EUR
- **THEN** it reads "€1,001"

#### Scenario: decimals wins

- **WHEN** the widget sets `decimals` 2 and the value is 1344500
- **THEN** it reads "€1,344,500.00"

#### Scenario: A table column

- **WHEN** a currency column holds 1200, 890.4 and 5
- **THEN** it reads "€1,200.00", "€890.40" and "€5.00"; when it holds 1200, 890 and 5 it reads "€1,200", "€890" and "€5"

#### Scenario: Bar labels

- **WHEN** a bar chart holds 1344500 and 890.4
- **THEN** its labels read "€1.34M" and "€890", and its "Show all" table "€1,344,500" and "€890"

### Requirement: A bar chart's labels share one format

A bar chart's value labels in the source's currency (no `unit`, no `decimals`) SHALL use the compact format ("Compact format of chart labels"); labels under 1,000 then follow "Bar labels share one number of decimals". The "Show all" measure column SHALL keep full numbers by one decision over every fetched row: no fraction digits when the largest absolute value is 1,000 or more, else the currency's own. A value with a `unit` or no currency keeps its own format there.

#### Scenario: A large value decides

- **WHEN** a chart in EUR has the values 1344500 and 890.4
- **THEN** its labels read "€1.34M" and "€890", and the "Show all" table reads "€1,344,500" and "€890"

#### Scenario: Only small values

- **WHEN** the values are 890.4 and 12
- **THEN** the labels read "€890" and "€12"; the "Show all" table reads "€890.40" and "€12.00"

#### Scenario: The boundary and the sign

- **WHEN** the largest absolute value is exactly 1000, or -1500
- **THEN** the labels read "€1,000" and "-€1,500", and the "Show all" table shows no fraction digits

#### Scenario: Other decides

- **WHEN** the rows folded into "Other" sum to 2400 and each shown row is under 1000
- **THEN** the "Other (n)" label reads "€2,400", each shown label by its own value, and the "Show all" table shows no fraction digits

#### Scenario: Show all

- **WHEN** a person opens "Show all" of that chart
- **THEN** the measure column is formatted by one decision over every fetched row, with full numbers

### Requirement: The KPI exact-value tooltip appears only when the shown number is rounded

The exact-value tooltip of a KPI value SHALL appear only when the shown number is rounded (today only a currency value from 1,000 up, shown without its fraction digits); a value that is not rounded SHALL have no tooltip and no extra tab stop.

#### Scenario: Rounded

- **WHEN** a KPI shows "€1,344,500" for 1344500
- **THEN** its tooltip reads "€1,344,500.00"

#### Scenario: Not rounded

- **WHEN** a KPI shows "€12.50"
- **THEN** it has no tooltip and is not a tab stop

### Requirement: Compact format of chart labels

One formatter SHALL write the Y tick labels of `LineChart` and the value labels of `BarChart`, so the axis and the bars round alike. It SHALL live beside `formatValue` in `packages/frontend/src/charts/format.ts` (an option of it or a sibling that reuses its currency handling): the frontend already knows `unit`, `currency` and `decimals` and hands the design system finished strings; no second set of number helpers SHALL be added, and the KPI card's own short form (`kpiShort`) SHALL stay as it is. It is a pure function, locale `en-US` always, for the `number` and `currency` formats (a `percent` is not compacted and keeps `formatValue`); no value or a non-finite one reads "–" as in `formatValue`; `decimals` is ignored. Rules, on the absolute value `a`, rounded half away from zero to at most 3 significant digits:

- Under 1,000: as is with only its significant fraction digits, trailing zeros dropped ("0.125", "1.25", "12.5", "123", "12").
- 1,000 to 9,999: a whole number with a grouping comma ("1,634"), not abbreviated.
- 10,000 to 999,499: thousands with "K" at 3 significant digits ("10K", "11.5K", "90.2K", "147K").
- 999,500 to 999,499,999: millions with "M" ("1M", "1.53M", "147M"); from 999,500,000: billions with "B" ("2.5B", "147B"; above 999B the B stays, "1,230B"; there is no T).
- A value that rounds up into the next unit is written in that unit: 9,999.6 reads "10K", 999,600 reads "1M", never "1,000K".
- Zero reads "0". A non-zero magnitude below 0.001 keeps its 3 significant digits ("0.000123"); it is never shown as "0".
- A negative value takes a leading hyphen-minus: "-25K", "-1,634". With a currency the sign goes where `formatValue` puts it: before a symbol ("-$147K"), after a leading unit ("UAH -147K").
- Currency: with the widget's `unit`, `<unit> <magnitude>` ("UAH 147K", "UAH 1,634"); else with the run result's currency, the symbol or code `Intl.NumberFormat("en-US", { style: "currency", currency })` writes for it followed by the magnitude ("$147K", "UAH 1,634"); else the magnitude alone; an unknown code falls back to the magnitude alone. For the axis the formatter returns the magnitude without the currency, and the caption text is the unit or the currency code.

#### Scenario: The numbers of the report

- **WHEN** the values 147320, 90240, 11510 and 1634 are written in UAH for bars
- **THEN** they read "UAH 147K", "UAH 90.2K", "UAH 11.5K" and "UAH 1,634"

#### Scenario: Axis ticks

- **WHEN** the ticks 0, 25000, 50000, 75000 and 100000 are written for an axis
- **THEN** they read "0", "25K", "50K", "75K" and "100K", with no currency

#### Scenario: Millions and billions

- **WHEN** 1000000, 1534000, 147000000, 999600 and 2500000000 are written
- **THEN** they read "1M", "1.53M", "147M", "1M" and "2.5B"

#### Scenario: Below 10,000

- **WHEN** 9999, 1000, 999.4, 12.5, 0.125 and 0 are written
- **THEN** they read "9,999", "1,000", "999", "12.5", "0.125" and "0"

#### Scenario: Negatives

- **WHEN** -25000 and -1634 are written, and -147320 in USD
- **THEN** they read "-25K", "-1,634" and "-$147K"

#### Scenario: Exact values stay

- **WHEN** a person hovers a bar labelled "UAH 147K", opens the line chart's tooltip, or opens the table view
- **THEN** the exact value ("UAH 147,320") is there, and a KPI card still shows its full number

### Requirement: A share of a total

A share of a total in a note ("40% of total") SHALL be written in whole percent with en-US grouping and no unit. A share above 0 that rounds to 0 SHALL read "<1%". A share below 100% that rounds to 100 SHALL read "99%". Exactly 100% reads "100%". It SHALL be computed by code from the query result and never by the model.

#### Scenario: Ordinary shares

- **WHEN** the shown categories make 6 of 15 equal values
- **THEN** the share reads "40%"

#### Scenario: A tiny share

- **WHEN** the share is 0.3%
- **THEN** it reads "<1%"

#### Scenario: Nearly all

- **WHEN** the share is 99.7%
- **THEN** it reads "99%"

#### Scenario: All

- **WHEN** the rest sums to 0
- **THEN** it reads "100%"

### Requirement: Bar labels share one number of decimals

All bar value labels of one chart that are written without K, M or B SHALL show the same number of decimals, 0 by default, for number, percent and currency, rounded half away from zero. The number SHALL be the fewest at which no non-zero value reads as 0 and no two adjacent bars with different compact labels read equal. It never exceeds what the compact label would show. K, M and B labels are unchanged.

#### Scenario: The smallest bar

- **GIVEN** the values 424, 413, 331, 225, 105 and 29.9
- **THEN** the labels read “424”, “413”, “331”, “225”, “105” and “30”

#### Scenario: Neighbours would look equal

- **GIVEN** adjacent values 30 and 29.9
- **THEN** they read “30.0” and “29.9”, and every other label under 1,000 of the chart has one decimal

#### Scenario: A value would read zero

- **GIVEN** the values 12 and 0.4
- **THEN** they read “12.0” and “0.4”

#### Scenario: Equal values

- **GIVEN** two adjacent values of 29.9
- **THEN** they read “30” and “30”

### Requirement: The exact value stays beside a rounded bar label

A bar label rounded by "Bar labels share one number of decimals" SHALL keep the value in its tooltip and accessible name, and the "Show all" table SHALL be unchanged. The note under the bars ("tied at", "all at") SHALL write values with the same number of decimals as the labels.

#### Scenario: Tooltip

- **WHEN** a person hovers a bar labelled “30” whose value is 29.9
- **THEN** the tooltip reads “29.9”
