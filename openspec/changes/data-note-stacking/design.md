## Context

Source: the designer's comment on issue #1106 of 2026-12-21, https://github.com/sotream/paneloom/issues/1106#issuecomment-7907855178, copied:

> Re item 4 (gap between notes) and the KPI label question.
>
> Measured on the "Revenue and paying accounts" dashboard, LineChart "MRR by month, $": 16 px between the texts of the two notes, about the same as from the axis labels to the first note. So the notes do not read as a group.
>
> **Decision:** stacked notes form one block. The first note stays 28 px; each next one adds 20 px (16 px text + `space-1`), so the texts sit 4 px apart. BarChart reserves its note height the same way.
> **Why:** grouping works only when the gap inside the group is clearly smaller than the gap around it.
> **Rejected:** keeping 28 px per note; a divider line between notes.
>
> Re KPI label in the missing-values note:
>
> **Decision:** on a KPI the note names the column by its human name ("Amount"), not the KPI title. Charts and tables keep the widget's label, as shipped.
> **Why:** the note describes the data. A KPI title is free text, so "9 of 3,436 rows have no Leads" is wrong about the column.
> **Rejected:** using the KPI title.
>
> One more: a currency suffix in a column name becomes the format, so `mrr_usd` reads "MRR, $", not "MRR usd" (as in the original issue).

The third item has no Decision/Why/Rejected block; it is one sentence.

## Decisions taken here (the comment left a choice)

- **The block geometry.** Today each note is a 28 px box with its 16 px text centred (6 px above and below), stacked with `space-1` between boxes, so the texts are 6 + 4 + 6 = 16 px apart. With "28 px, then +20 px", the first text spans 6–22 px, the second 26–42 px (4 px apart), and the block is 48 px for two notes; the last text keeps 6 px under it, as a single note does. `noteStackHeight(n) = 28 + 20 × (n − 1)` is the one formula; the CSS is the implementer's choice as long as the positions in the `data-note` scenarios hold.
- **BarChart.** `BAR_NOTE_HEIGHT` stays 36 (8 px gap + one note). `visibleBarCount` gets a third parameter `notes` (default 1) with room `8 + noteStackHeight(notes)`. LineChart's `NOTE_BLOCK` (36) is the same for one note; the canvas lays its notes out under the chart, so the chart body gets the block's height and this change touches no LineChart internals.
- **Currency suffixes: usd, eur, gbp, uah.** These are the currencies the product's docs and specs already format (`number-formats`, `line-chart`: "$", "UAH"; `source` currency examples USD, EUR, UAH). Any ISO code is selectable as a source currency (`packages/frontend/src/currencies.ts`, about 150 codes), but short codes collide with ordinary words (`try`, `all`, `top`, `pen`, `mad`, `cup`, `lak`): `total_all` must not become "Total, ALL". So the list is the four above, fixed. `humanColumn` is a new function and `humanField` is not changed, so a table, join, source or file name never gets a comma (`sales_usd.csv` stays "Sales usd"). The sign for `eur` and `gbp` is what `Intl.NumberFormat("en-US", { style: "currency" })` writes ("€", "£"; `uah` writes "UAH"); it is written out in the spec so the check is exact.
- **Only the last word, and not alone.** `mrr_usd_2024` and `usd` are not suffixes; the format is the last word of a key of two or more words, so "Price, €" never loses its name.
- **KPI: the title is left in Query details.** The comment is about the missing-values note. "Sum of <title>" in Query details stays as #1122 shipped it (the title is the KPI's own name for the measure there); see the open question in the pull request.
- **Where `humanColumn` applies.** Wherever a column is named: the `aliasName` fallback, Query details and the empty title (`describeQuery` is not touched: its raw SQL-like text keeps keys), the missing-values note, and the suggestions the model package makes from column names ("MRR, $ per month").

## Not decided here

Widget content fit (#1189). See the proposal.

## Replaced sentences

- `data-notes`, "Notes for partial buckets and missing values": "The label SHALL be the widget's stored label for the first measure of the query with that field (the `label` of the `DataTable` column that shows it, the `title` of a `KpiCard`), as written; with no stored label it SHALL be `humanField` of the field (`readable-names`: "MRR usd" for `mrr_usd`), never the raw name." is replaced by the rule in the delta: a KPI never uses its title; `humanColumn` gives "MRR, $".
- `data-notes`, scenario "A KPI with missing values": 'a KPI titled "MRR, $" ... its note reads "9 of 3,436 rows have no MRR, $", with no table name and no "mrr usd"' is replaced by a KPI titled "Monthly revenue" (the text is the same, now from the column name, not the title). Scenario "A line chart with no stored label": '"9 of 3,436 rows have no MRR usd"' becomes '"9 of 3,436 rows have no MRR, $"'.
- `query-details`, "Aggregation names the measure by its label": 'with the human name of the field (`humanField`)' becomes 'with the name of the field made by `humanColumn`'; scenario "A line chart with no stored label": '"Sum of MRR usd" (the `humanField` result)' becomes '"Sum of MRR, $"'.
- `bar-chart`, "Bars that fit": "`visibleBarCount(bodyHeight, total)`" and "`floor((bodyHeight − 36) / 28)`" become `visibleBarCount(bodyHeight, total, notes = 1)` and `floor((bodyHeight − room) / 28)` with room `8 + noteStackHeight(notes)`; the one-note values are the same.
- `readable-names`: unchanged text; `humanField("mrr_usd")` is still "MRR usd" and its scenarios hold. A new requirement adds `humanColumn`.
