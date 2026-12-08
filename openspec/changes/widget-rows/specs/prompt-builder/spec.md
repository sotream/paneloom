## MODIFIED Requirements

### Requirement: The catalog description

`describeCatalog(capabilities?)` SHALL return a string derived from the generated `catalog.v2.json` of `@paneloom/catalog`: the line `Layout: widgets sit in rows of 1 to 4 that fill the 12 columns and share one height; widgets with the same "row" are one row, in the order of "col"; w is a widget's share of the 12 columns and h its row's height in rows; the app sets the sizes, so change w or h, or move a widget, only when the request asks; a new widget goes below the others unless the request names a place, and joins a row by taking its "row"; at most 24 widgets.` (the numbers from `rowRules.maxPerRow`, `layout.columns` and `layout.maxWidgets`; this replaces `Layout: 12 columns, rows 0..199, sizes are columns x rows, widgets must not overlap, at most 24 widgets.`), then for each component in the order of `componentNames` a block after one blank line:

```
Component <name>: <usage>
  size <min w>x<min h> to <max w>x<max h>; measures <range>; dimensions <range> (<kind text>)[; at most <maxTotal> columns]
  props: <prop>, <prop>, ...
```

The size of `KpiCard`, `LineChart`, `BarChart` and `DataTable` SHALL come from `rowRules` (`layout-rules` "Row rules"): `<minW>x<minH> to 12x<maxH>`, so `2x2 to 12x8` for `KpiCard` and `3x3 to 12x8` for the other three; the size of `Filter` from its catalog entry (`2x1 to 6x2`). `<range>` is `<min>` when the minimum equals the maximum, else `<min> to <max>`. The part `; at most <maxTotal> columns` is written only when `maxTotal` is below the sum of the largest numbers of measures and dimensions (DataTable). `kind text` is `every dimension needs a bucket` for `time`, `a bucket is optional` for `any`, `no bucket` for `plain`. Each `<prop>` is `<name> (<type>[, required])` in the order of the props schema, with `<type>`: `string <min>..<max>` (`0` when there is no minimum), `integer <min>..<max>`, `number <min>..<max>`, `boolean`, `a|b|c` for an enum (no `one of`), `array of <item type> <min>..<max>` (the item type of a string with a pattern is plain `string`), and `{ key: type, key?: type }` for an object. The variants are not listed on a line of their own: the `variant` prop lists them, the renderer default first. The description SHALL end with the query vocabulary: `Aggregations: <list>.`, `Operators: <list>.`, `Buckets: <list>.` (comma separated, from `capabilities` or the default), each on its own line after a blank line.

The `usage` of each catalog entry (`@paneloom/catalog`, `component-catalog` "Catalog entries", and so `catalog.v2.json`) SHALL be, word for word:

| Component | usage |
| --- | --- |
| `KpiCard` | One headline number, such as a total or an average; one time dimension only to show a trend next to it. |
| `LineChart` | A trend of 1 to 4 measures over one time dimension with a bucket, such as per day or per month; with several measures the layout is at least 4 rows high. |
| `BarChart` | One measure over one dimension without a bucket (a trend over time is a LineChart) and at most 50 categories, so a query limit of 50 or less. Bars sort largest first; categoryOrder natural keeps the query order; top, set only when the request names how many, is how many bars show before Other. summable only for a count or a total, never an average, a ratio or a percentage, nor when unsure. |
| `DataTable` | Records or many fields at once. Rows and their order come from the query (orderBy and limit for a ranking or the latest records); sort only marks the sorted column. A measure only aggregates a number. field is a query alias; label is the header text, 1 to 24 characters, readable, with the unit after a comma ("Amount, $"), never the raw field name; priority 1 always shows, 2 or 3 drop first. |
| `Filter` | A control that narrows other widgets by the values of one plain column; place it above the widgets it controls. |

Each is one line of 20 to 400 characters. What the earlier usage notes said and these do not is said elsewhere: the column object, its `type` list and the shapes of `sort` and `threshold` by the `props` line; what a delta column shows, and that its `previous` needs no column, by the delta rule of `model-prompt` "The shortened system text"; that a list of records has a dimension per column and no measure by the records rule there; that a threshold needs a number, currency or percent column by the validator (`invalid_value` at `/props/threshold/field`, which a repair receives).

#### Scenario: The KpiCard block

- **WHEN** `describeCatalog()` is called
- **THEN** it contains the block `Component KpiCard: One headline number, such as a total or an average; one time dimension only to show a trend next to it.\n  size 2x2 to 12x8; measures 1; dimensions 0 to 1 (every dimension needs a bucket)\n  props: title (string 1..80, required), format (number|percent|currency), unit (string 1..16), decimals (integer 0..6), variant (default|compact), polarity (higher_is_better|lower_is_better|neutral)`

#### Scenario: The Filter block

- **WHEN** `describeCatalog()` is called
- **THEN** it contains the block `Component Filter: A control that narrows other widgets by the values of one plain column; place it above the widgets it controls.\n  size 2x1 to 6x2; measures 0; dimensions 1 (no bucket)\n  props: label (string 1..80, required), control (select|multiselect|date_range, required), targets (array of string 1..23), variant (default)`

#### Scenario: The BarChart block says when to set top

- **WHEN** `describeCatalog()` is called
- **THEN** it contains the line `Component BarChart: One measure over one dimension without a bucket (a trend over time is a LineChart) and at most 50 categories, so a query limit of 50 or less. Bars sort largest first; categoryOrder natural keeps the query order; top, set only when the request names how many, is how many bars show before Other. summable only for a count or a total, never an average, a ratio or a percentage, nor when unsure.`, the BarChart `usage` of `catalog.v2.json` is 392 characters, and no text of the description contains `top is how many bars show before the rest is folded into Other.`

#### Scenario: All components and the layout line

- **WHEN** `describeCatalog()` is called
- **THEN** it starts with the layout line above, no text of it contains `widgets must not overlap` or `rows 0..199`, the `Component ` lines appear in the order `KpiCard`, `LineChart`, `BarChart`, `DataTable`, `Filter`, every `usage` of `catalog.v2.json` and the sizes of `rowRules` (the `Filter` size of `catalog.v2.json`) appear, every variant of a component that has a `variant` prop appears in that prop (BarChart has no `variant` prop; its only variant is `default`), and no line starts with `  variants:` or `  data:`

#### Scenario: Matches the generated file

- **WHEN** the component names, usage notes, variants, sizes and data limits in `describeCatalog()` are compared with `packages/catalog/schema/catalog.v2.json`, and the sizes of the row components with `rowRules`
- **THEN** they are equal (the sizes of the row components to `rowRules`, the `Filter` size to `catalog.v2.json`), and `catalog.v2.json` is the file that the catalog build writes from `catalog.ts`

#### Scenario: Shorter

- **WHEN** `describeCatalog()` is measured with the default capabilities
- **THEN** it is 3 271 characters (2 941 before `widget-rows`, 2 922 before `catalog-top-when-asked`, 4 563 before `prompt-diet`)

#### Scenario: Vocabulary

- **WHEN** `describeCatalog()` is called, and `describeCatalog({ aggregations: ["count"], operators: ["eq", "in"], buckets: ["day"] })`
- **THEN** the first ends with `Aggregations: count, count_distinct, sum, avg, min, max.`, `Operators: eq, neq, gt, gte, lt, lte, contains, starts_with, in, not_in, between, is_null, is_not_null.` and `Buckets: hour, day, week, month, quarter, year.` (each on its own line); the second ends with `Aggregations: count.`, `Operators: eq, in.`, `Buckets: day.`

## ADDED Requirements

### Requirement: Prompt versions of widget-rows

The catalog description is in every system message, so every kind of all eight tables SHALL move to the next free numbers after `filter-line-scope`, in the family order of "Prompt versions of the shortened text": `generate` 123 to 130 and chat 117 to 124. `PromptId` SHALL gain the new ids and keep every earlier id. `select@3` is unchanged (the selection prompt has no catalog description). `docs/model.md` SHALL say what changed: the layout line names rows, the sizes are those of the rows, the model sets a size or a place only when asked.

#### Scenario: The eight tables

- **WHEN** the version tables are read
- **THEN** they are:

  | Table | `generate` | chat |
  | --- | --- | --- |
  | `promptVersions` | 123 | 117 |
  | `joinPromptVersions` | 124 | 118 |
  | `signalPromptVersions` | 125 | 119 |
  | `signalJoinPromptVersions` | 126 | 120 |
  | `clarifyPromptVersions` | 127 | 121 |
  | `clarifyJoinPromptVersions` | 128 | 122 |
  | `clarifySignalPromptVersions` | 129 | 123 |
  | `clarifySignalJoinPromptVersions` | 130 | 124 |

- **AND** `repair`, `edit` and `edit-repair` take the `generate` number, and `chat-repair` the chat number

#### Scenario: Another prompt change came first

- **WHEN** another change took some of these numbers before this one is built
- **THEN** the tables take the next free numbers in the same order, and the pull request and `docs/model.md` say so

#### Scenario: Old ids stay

- **WHEN** `PromptId` is read
- **THEN** it holds every earlier id (`generate@1` to `@122`, chat `@1` to `@116`, `select@1` to `@3`) and the new ones, and `generate` `@111` to `@114`, `@119` to `@122` and chat `@109` to `@116` are no longer built

#### Scenario: Recorded hashes

- **WHEN** the 56 system messages of the hash table are built
- **THEN** all 56 rows are recorded again from the new texts, and `select@3` is unchanged

### Requirement: Size bounds after widget-rows

Every system message SHALL be 330 characters longer than after `filter-line-scope` (the catalog description grows from 2 941 to 3 271), and nothing else in it SHALL change. No text SHALL be cut for room: the bound of `generate`, `repair`, `edit` and `edit-repair` SHALL move from 82 % to 85 % of the length before `prompt-diet`, and the bound of `chat` (unscoped and scoped) and `chat-repair` to 85 % as well. `promptLimits` SHALL be unchanged.

#### Scenario: The growth

- **WHEN** each of the 56 system messages is compared with the same message after `filter-line-scope`
- **THEN** it is longer by exactly 330 characters, and the lengths before are numbers in the test

#### Scenario: Within the bounds

- **WHEN** the six kinds (and the scoped chat turn) are built for the four families with 0 and with 2 earlier clarifications
- **THEN** each is within its bound of 85 %, with a question allowed `generate` plain is 9 879 characters and scoped `chat` plain 12 411, and the test records every length and the room to spare

### Requirement: Room for the schema after widget-rows

The room bounds SHALL move with the 330 characters instead of cutting text: the three `shop` chat cases at most 20 900 characters (was 20 500), and every `simple`-tier case at least 3 700 to spare (was 4 000). `promptLimits` stays 24 500.

#### Scenario: Room for the schema

- **WHEN** the `shop` chat cases `chat-join-replace-selected`, `chat-join-add-widget` and `chat-join-add-by-market` are built offline at the budget of 24 500
- **THEN** their first prompts are at most 20 900 characters, and every case of the `simple` tier fits its budget with at least 3 700 to spare; the test records the numbers
