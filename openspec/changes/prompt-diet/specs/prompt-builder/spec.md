## ADDED Requirements

### Requirement: Prompt versions of the shortened text

Every system text of `generate`, `repair`, `edit`, `edit-repair`, `chat` and `chat-repair` changes with `model-prompt` "The shortened system text" and with the catalog text of "The catalog description", so all eight version tables SHALL take new values, the next free numbers per kind, one new id per kind, family and question setting:

| Table | Family | Question allowed | Versions |
| --- | --- | --- | --- |
| `promptVersions` | plain | no | `{ generate: 35, repair: 35, edit: 35, "edit-repair": 35, chat: 33, "chat-repair": 33 }` |
| `joinPromptVersions` | relations | no | `{ generate: 36, repair: 36, edit: 36, "edit-repair": 36, chat: 34, "chat-repair": 34 }` |
| `signalPromptVersions` | data checks | no | `{ generate: 37, repair: 37, edit: 37, "edit-repair": 37, chat: 35, "chat-repair": 35 }` |
| `signalJoinPromptVersions` | both | no | `{ generate: 38, repair: 38, edit: 38, "edit-repair": 38, chat: 36, "chat-repair": 36 }` |
| `clarifyPromptVersions` | plain | yes | `{ generate: 43, repair: 43, edit: 43, "edit-repair": 43, chat: 41, "chat-repair": 41 }` |
| `clarifyJoinPromptVersions` | relations | yes | `{ generate: 44, repair: 44, edit: 44, "edit-repair": 44, chat: 42, "chat-repair": 42 }` |
| `clarifySignalPromptVersions` | data checks | yes | `{ generate: 45, repair: 45, edit: 45, "edit-repair": 45, chat: 43, "chat-repair": 43 }` |
| `clarifySignalJoinPromptVersions` | both | yes | `{ generate: 46, repair: 46, edit: 46, "edit-repair": 46, chat: 44, "chat-repair": 44 }` |

`PromptId` SHALL gain those forty-eight ids. Every earlier id (`@1` to `@34` and `@39` to `@42`, chat `@1` to `@32` and `@37` to `@40`; `@27` to `@34`, `@39` to `@42`, chat `@25` to `@32` and `@37` to `@40` named earlier wordings of this change, measured in its billed runs before the final text) stays in `PromptId` for the traces and reports that recorded it and is never built again; no new id reuses a number that named another text. The family is chosen after the fit as before, and an id still names one kind (`repair@43` and `generate@43` are two texts); the scoped chat turn and the capabilities stay inputs of the text, as before. Where another requirement or scenario names an id of the tables before this change for a prompt built now, the id is the one of the same kind, family and question setting in the table above.

The promises of the earlier requirements that a text of an older id stays byte for byte the same when lines are removed, swapped back or an id is mapped back ("Prompt versions for sources with relations", "Prompt versions for schemas with data checks", "Prompt versions of the question and widget rules", "Prompt versions of the filter-only rule", and the scenarios that build on them) SHALL be withdrawn: no older text is built any more, and its wording stays in the history of the repository and in the eval records that measured it. The tests SHALL record the new texts instead: one table of hashes (the first 16 hex digits of the sha256 of the system message) for each of `generate`, `repair`, `edit`, `edit-repair`, `chat` unscoped, `chat` scoped and `chat-repair`, for each of the four families, with 0 and with 2 earlier clarifications (56 hashes), built from fixed test fixtures, and the existing hash tables (`join-prompt.test.ts`, `selection-fit-same.test.ts`) SHALL be recorded again from the new texts and ids, without any line removal, swap or id mapping. Old texts SHALL NOT be kept reachable in the tests: no test builds or reconstructs a text of an older id. `buildSelectionPrompt`, `selectionPromptVersions` (`select@2`) and `selectionLimits` SHALL be unchanged, and the recorded hashes of `select@2` keep passing as they are. `promptLimits` SHALL be unchanged (`budgetChars` and `chatBudgetChars` 24 500).

#### Scenario: Ids with a question allowed

- **WHEN** the six kinds are built with `priorClarifications` 0 for a schema with no relation and no data checks, one with a relation, one with data checks, and one with both
- **THEN** the ids are `generate@43`, `repair@43`, `edit@43`, `edit-repair@43`, `chat@41`, `chat-repair@41`; then `@44` (`chat@42`); then `@45` (`chat@43`); then `@46` (`chat@44`), and `clarificationAllowed` is `true`

#### Scenario: Ids with no question allowed

- **WHEN** the same four schemas are built with `priorClarifications` 2
- **THEN** the ids are `@35`/`@33`, `@36`/`@34`, `@37`/`@35` and `@38`/`@36`, and `clarificationAllowed` is `false`

#### Scenario: Recorded hashes of the new texts

- **WHEN** the 56 system messages of the hash table are built
- **THEN** each hash equals the recorded one, and the table holds exactly those 56 rows

#### Scenario: The selection prompt is unchanged

- **WHEN** `buildSelectionPrompt` is built with 0 and 2 earlier clarifications
- **THEN** its id is `select@2` and its recorded hashes pass unchanged

#### Scenario: More room for the schema

- **WHEN** the `shop` chat cases `chat-join-replace-selected`, `chat-join-add-widget` and `chat-join-add-by-market` are built offline at the budget of 24 500
- **THEN** each first prompt is at most 20 100 characters (24 041, 23 995 and 23 995 before `prompt-diet`), and every case of the `simple` tier fits its budget with at least 4 400 characters to spare

## MODIFIED Requirements

### Requirement: The catalog description

`describeCatalog(capabilities?)` SHALL return a string derived from the generated `catalog.v2.json` of `@paneloom/catalog` (so it cannot drift from the validator): the line `Layout: 12 columns, rows 0..199, sizes are columns x rows, widgets must not overlap, at most 24 widgets.` (numbers from `layout`), then for each component in the order of `componentNames` a block after one blank line:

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
| `BarChart` | One measure over one dimension without a bucket (a trend over time is a LineChart) and at most 50 categories, so a query limit of 50 or less. Bars sort largest first; categoryOrder natural keeps the query order; top is how many bars show before the rest is folded into Other. summable only for a count or a total, never an average, a ratio or a percentage, nor when unsure. |
| `DataTable` | Records or many fields at once. Rows and their order come from the query (orderBy and limit for a ranking or the latest records); sort only marks the sorted column. A measure only aggregates a number. field is a query alias; label is readable header text with the unit after a comma ("Amount, $"), never the raw field name; priority 1 always shows, 2 or 3 drop first. |
| `Filter` | A control that narrows other widgets by the values of one plain column; place it above the widgets it controls. |

Each is one line of 20 to 400 characters. What the earlier usage notes said and these do not is said elsewhere: the column object, its `type` list and the shapes of `sort` and `threshold` by the `props` line; what a delta column shows, and that its `previous` needs no column, by the delta rule of `model-prompt` "The shortened system text"; that a list of records has a dimension per column and no measure by the records rule there; that a threshold needs a number, currency or percent column by the validator (`invalid_value` at `/props/threshold/field`, which a repair receives).

#### Scenario: The KpiCard block

- **WHEN** `describeCatalog()` is called
- **THEN** it contains the block `Component KpiCard: One headline number, such as a total or an average; one time dimension only to show a trend next to it.\n  size 2x2 to 4x3; measures 1; dimensions 0 to 1 (every dimension needs a bucket)\n  props: title (string 1..80, required), format (number|percent|currency), unit (string 1..16), decimals (integer 0..6), variant (default|compact), polarity (higher_is_better|lower_is_better|neutral)`

#### Scenario: The Filter block

- **WHEN** `describeCatalog()` is called
- **THEN** it contains the block `Component Filter: A control that narrows other widgets by the values of one plain column; place it above the widgets it controls.\n  size 2x1 to 6x2; measures 0; dimensions 1 (no bucket)\n  props: label (string 1..80, required), control (select|multiselect|date_range, required), targets (array of string 1..23), variant (default)`

#### Scenario: All components and the layout line

- **WHEN** `describeCatalog()` is called
- **THEN** it starts with `Layout: 12 columns, rows 0..199, sizes are columns x rows, widgets must not overlap, at most 24 widgets.`, the `Component ` lines appear in the order `KpiCard`, `LineChart`, `BarChart`, `DataTable`, `Filter`, every `usage` and the size limits of `catalog.v2.json` appear, every variant of a component that has a `variant` prop appears in that prop (BarChart has no `variant` prop; its only variant is `default`), and no line starts with `  variants:` or `  data:`

#### Scenario: Matches the generated file

- **WHEN** the component names, usage notes, variants, sizes and data limits in `describeCatalog()` are compared with `packages/catalog/schema/catalog.v2.json`
- **THEN** they are equal, and `catalog.v2.json` is the file that the catalog build writes from `catalog.ts`

#### Scenario: Shorter

- **WHEN** `describeCatalog()` is measured with the default capabilities
- **THEN** it is 2 896 characters (4 563 before `prompt-diet`)

#### Scenario: Vocabulary

- **WHEN** `describeCatalog()` is called, and `describeCatalog({ aggregations: ["count"], operators: ["eq", "in"], buckets: ["day"] })`
- **THEN** the first ends with `Aggregations: count, count_distinct, sum, avg, min, max.`, `Operators: eq, neq, gt, gte, lt, lte, contains, starts_with, in, not_in, between, is_null, is_not_null.` and `Buckets: hour, day, week, month, quarter, year.` (each on its own line); the second ends with `Aggregations: count.`, `Operators: eq, in.`, `Buckets: day.`
