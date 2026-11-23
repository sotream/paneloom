## MODIFIED Requirements

### Requirement: The catalog description

`describeCatalog(capabilities?)` SHALL return a string derived from the generated `catalog.v2.json` of `@paneloom/catalog`: the line `Layout: 12 columns, rows 0..199, sizes are columns x rows, widgets must not overlap, at most 24 widgets.` (numbers from `layout`), then for each component in the order of `componentNames` a block after one blank line:

```
Component <name>: <usage>
  size <min w>x<min h> to <max w>x<max h>; measures <range>; dimensions <range> (<kind text>)[; at most <maxTotal> columns]
  props: <prop>, <prop>, ...
```

`<range>` is `<min>` when the minimum equals the maximum, else `<min> to <max>`. The part `; at most <maxTotal> columns` is written only when `maxTotal` is below the sum of the largest numbers of measures and dimensions (DataTable). `kind text` is `every dimension needs a bucket` for `time`, `a bucket is optional` for `any`, `no bucket` for `plain`. Each `<prop>` is `<name> (<type>[, required])` in the order of the props schema, with `<type>`: `string <min>..<max>` (`0` when there is no minimum), `integer <min>..<max>`, `number <min>..<max>`, `boolean`, `a|b|c` for an enum (no `one of`), `array of <item type> <min>..<max>` (the item type of a string with a pattern is plain `string`), and `{ key: type, key?: type }` for an object. The variants are not listed on a line of their own: the `variant` prop lists them, the renderer default first. The description SHALL end with the query vocabulary: `Aggregations: <list>.`, `Operators: <list>.`, `Buckets: <list>.` (comma separated, from `capabilities` or the default), each on its own line after a blank line.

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
- **THEN** it contains the block `Component KpiCard: One headline number, such as a total or an average; one time dimension only to show a trend next to it.\n  size 2x2 to 4x3; measures 1; dimensions 0 to 1 (every dimension needs a bucket)\n  props: title (string 1..80, required), format (number|percent|currency), unit (string 1..16), decimals (integer 0..6), variant (default|compact), polarity (higher_is_better|lower_is_better|neutral)`

#### Scenario: The Filter block

- **WHEN** `describeCatalog()` is called
- **THEN** it contains the block `Component Filter: A control that narrows other widgets by the values of one plain column; place it above the widgets it controls.\n  size 2x1 to 6x2; measures 0; dimensions 1 (no bucket)\n  props: label (string 1..80, required), control (select|multiselect|date_range, required), targets (array of string 1..23), variant (default)`

#### Scenario: The BarChart block says when to set top

- **WHEN** `describeCatalog()` is called
- **THEN** it contains the line `Component BarChart: One measure over one dimension without a bucket (a trend over time is a LineChart) and at most 50 categories, so a query limit of 50 or less. Bars sort largest first; categoryOrder natural keeps the query order; top, set only when the request names how many, is how many bars show before Other. summable only for a count or a total, never an average, a ratio or a percentage, nor when unsure.`, the BarChart `usage` of `catalog.v2.json` is 392 characters, and no text of the description contains `top is how many bars show before the rest is folded into Other.`

#### Scenario: All components and the layout line

- **WHEN** `describeCatalog()` is called
- **THEN** it starts with `Layout: 12 columns, rows 0..199, sizes are columns x rows, widgets must not overlap, at most 24 widgets.`, the `Component ` lines appear in the order `KpiCard`, `LineChart`, `BarChart`, `DataTable`, `Filter`, every `usage` and the size limits of `catalog.v2.json` appear, every variant of a component that has a `variant` prop appears in that prop (BarChart has no `variant` prop; its only variant is `default`), and no line starts with `  variants:` or `  data:`

#### Scenario: Matches the generated file

- **WHEN** the component names, usage notes, variants, sizes and data limits in `describeCatalog()` are compared with `packages/catalog/schema/catalog.v2.json`
- **THEN** they are equal, and `catalog.v2.json` is the file that the catalog build writes from `catalog.ts`

#### Scenario: Shorter

- **WHEN** `describeCatalog()` is measured with the default capabilities
- **THEN** it is 2 941 characters (2 922 before `catalog-top-when-asked`, 4 563 before `prompt-diet`)

#### Scenario: Vocabulary

- **WHEN** `describeCatalog()` is called, and `describeCatalog({ aggregations: ["count"], operators: ["eq", "in"], buckets: ["day"] })`
- **THEN** the first ends with `Aggregations: count, count_distinct, sum, avg, min, max.`, `Operators: eq, neq, gt, gte, lt, lte, contains, starts_with, in, not_in, between, is_null, is_not_null.` and `Buckets: hour, day, week, month, quarter, year.` (each on its own line); the second ends with `Aggregations: count.`, `Operators: eq, in.`, `Buckets: day.`

## ADDED Requirements

### Requirement: Prompt versions of the top rule

This requirement extends "Prompt versions of the shortened text". The catalog text is in every system message of the six kinds, so the eight version tables SHALL move to the next free numbers (`generate` 55 to 62, chat 53 to 60) in the family order of that requirement, and `PromptId` SHALL gain the 48 ids and keep every earlier one, never built again. Each system message SHALL differ from the one before only in the BarChart line, 19 characters longer.

#### Scenario: The eight tables

- **WHEN** the version tables are read
- **THEN** they are:
  - `promptVersions` (plain, no question): `{ generate: 55, repair: 55, edit: 55, "edit-repair": 55, chat: 53, "chat-repair": 53 }`
  - `joinPromptVersions` (relations, no question): `{ generate: 56, repair: 56, edit: 56, "edit-repair": 56, chat: 54, "chat-repair": 54 }`
  - `signalPromptVersions` (data checks, no question): `{ generate: 57, repair: 57, edit: 57, "edit-repair": 57, chat: 55, "chat-repair": 55 }`
  - `signalJoinPromptVersions` (both, no question): `{ generate: 58, repair: 58, edit: 58, "edit-repair": 58, chat: 56, "chat-repair": 56 }`
  - `clarifyPromptVersions` (plain, question allowed): `{ generate: 59, repair: 59, edit: 59, "edit-repair": 59, chat: 57, "chat-repair": 57 }`
  - `clarifyJoinPromptVersions` (relations, question allowed): `{ generate: 60, repair: 60, edit: 60, "edit-repair": 60, chat: 58, "chat-repair": 58 }`
  - `clarifySignalPromptVersions` (data checks, question allowed): `{ generate: 61, repair: 61, edit: 61, "edit-repair": 61, chat: 59, "chat-repair": 59 }`
  - `clarifySignalJoinPromptVersions` (both, question allowed): `{ generate: 62, repair: 62, edit: 62, "edit-repair": 62, chat: 60, "chat-repair": 60 }`

#### Scenario: Old ids stay, and other requirements read the new ones

- **WHEN** `PromptId` is read, and another requirement or scenario names an id of the tables of "Prompt versions of the shortened text" for a prompt built now
- **THEN** `PromptId` holds every earlier id (`@1` to `@54`, chat `@1` to `@52`) and the 48 new ones, no new id reuses a number that named another text, and the named id reads as the one eight higher of the same kind, family and question setting (`generate@51` is now `generate@59`, `chat@45` is now `chat@53`); the family is still chosen after the fit, and an id still names one kind

#### Scenario: Ids with a question allowed

- **WHEN** the six kinds are built with `priorClarifications` 0 for a schema with no relation and no data checks, one with a relation, one with data checks, and one with both
- **THEN** the ids are `generate@59`, `repair@59`, `edit@59`, `edit-repair@59`, `chat@57`, `chat-repair@57`; then `@60` (`chat@58`); then `@61` (`chat@59`); then `@62` (`chat@60`), and `clarificationAllowed` is `true`

#### Scenario: Ids with no question allowed

- **WHEN** the same four schemas are built with `priorClarifications` 2
- **THEN** the ids are `@55`/`@53`, `@56`/`@54`, `@57`/`@55` and `@58`/`@56`, and `clarificationAllowed` is `false`

#### Scenario: Only the BarChart line changed

- **WHEN** each of the 56 system messages of the hash table is built
- **THEN** its length is the length of the same input before this change plus 19 (the lengths before are written into the test as numbers, as `prompt-diet` did; no test builds or keeps the old text), and it holds the new BarChart line once and the old one not at all

#### Scenario: Still within the size bounds

- **WHEN** the six kinds (and the scoped chat turn) are built for each of the four families with 0 and with 2 earlier clarifications and the default capabilities
- **THEN** each system message of `generate`, `repair`, `edit` and `edit-repair` is at most 77 % and each of `chat` (unscoped and scoped) and `chat-repair` at most 80 % of the length before `prompt-diet`, and with a question allowed `generate` is 8 995 (plain), 10 659 (relations), 10 319 (data checks) and 11 983 (both) characters, and `chat` unscoped 12 023, 13 717, 13 347 and 15 041

#### Scenario: Recorded hashes of the new texts

- **WHEN** the 56 system messages of the hash table of "Prompt versions of the shortened text" are built, and the inputs of `join-prompt.test.ts` and `selection-fit-same.test.ts`
- **THEN** each hash equals the one recorded from the new texts and ids, without a line swap, an undo or an id mapping, and the 56-row table holds exactly those 56 rows

#### Scenario: The selection prompt is unchanged

- **WHEN** `buildSelectionPrompt` is built with 0 and 2 earlier clarifications
- **THEN** its id is `select@2`, its recorded hashes pass unchanged, and `selectionLimits` and `promptLimits` (`budgetChars` and `chatBudgetChars` 24 500) are unchanged

#### Scenario: Room for the schema

- **WHEN** the `shop` chat cases `chat-join-replace-selected`, `chat-join-add-widget` and `chat-join-add-by-market` are built offline at the budget of 24 500
- **THEN** each first prompt is at most 20 100 characters, and every case of the `simple` tier fits its budget with at least 4 400 characters to spare
