## Why

The designer decided three things on issue #1106 (https://github.com/sotream/paneloom/issues/1106#issuecomment-7907855178), the last of the thread:

1. Stacked notes did not read as a group: the texts sat 16 px apart, as far as the axis labels from the first note. They become one block, with the texts 4 px apart.
2. On a KPI, the missing-values note named the column by the KPI's title ("9 of 3,436 rows have no Leads" for a sum of `amount`). It names the column by its human name.
3. `mrr_usd` read "MRR usd". A currency suffix becomes the format: "MRR, $".

## What Changes

- Stacked notes form one block: the first note is 28 px, each next one adds 20 px (a 16 px text line and `space-1`), so the texts are 4 px apart. `BarChart` reserves its notes' height the same way (`visibleBarCount` takes the number of notes). No divider line; a single note is unchanged.
- The missing-values note on a `KpiCard` uses `humanColumn(field)`, never the title. A `DataTable` column label and the stored label rules of charts stay as shipped (#1122). **This changes what #1122 shipped for a KPI.**
- New `humanColumn(key)` in `@paneloom/catalog`: `humanField` plus the currency suffix. Suffixes: `usd` "$", `eur` "€", `gbp` "£", `uah` "UAH" (the last word of a key of two or more words). Used wherever a column is named; `humanField` itself, table, join, source and file names are unchanged.
- Existing texts change as a result: a line chart's missing-values note and Query details name `mrr_usd` "MRR, $" instead of "MRR usd".

## Not in this change

The parallel change for #1189 (widget content fit: nothing clipped, nothing running into the next row) also touches notes. This change keeps to the note geometry (the block height and the BarChart reserve) and the names; it does not decide how a widget's content is clipped or fitted. Where both touch the same file (`canvas.css` `.data-notes`, `bars.ts`), whichever lands second rebases; `noteStackHeight` is the one place the note height lives, so #1189 can read it.

Also not changed: Query details keeps a KPI's title as the measure's label ("Sum of <title>"), `describeQuery`, `queryDetails`, "Copy for AI" and the non-positive and repeats notes.

## Impact

- Specs: `data-note` (a requirement added), `bar-chart` ("Bars that fit" modified), `data-notes` (the missing-values requirement modified), `readable-names` (a requirement added), `query-details` (one requirement modified: a text of its scenario).
- Code: `packages/design-system` (`bars.ts`, new `NOTE_STEP` / `noteStackHeight`, `data-note.css`), `packages/frontend` (`canvas/data-notes.ts`, `canvas/canvas.css`, `canvas/index.tsx`), `packages/catalog` (`describe-query.ts`, `reading.ts`), `packages/model/src/suggestions.ts`; tests in each.
