# Catalog and dashboard description

Reference for `@paneloom/catalog` (`packages/catalog`): the contract between designer, renderer and model. Nothing renders that is not in the catalog. Sizes, variants, props and the pairing rule below are **draft values**; the designer owns them and confirms them with the design-system work (task group 5).

## Dashboard description

```
Dashboard { version: 2, title, widgets: Widget[0..24] }
Widget    { id, component, props, query, layout: {col, row, w, h}, confidence, pinned?: string[0..8], assumptions?: string[0..6], periodReading?: { said, chose }, spellings?: { assumption, column }[0..6], unasked?: int[0..20] }
QuerySpec { source, table, joins?: { table, as?, via? }[0..4], measures[], dimensions[], filters[], orderBy[], limit }
```

- All objects are strict: an unknown key is an error. No default is ever applied; every array and `limit` is required, even when empty.
- Every string rejects control characters, line separators, zero-width characters, the byte-order mark and bidirectional controls.
- A query is plain data. Nothing in it is SQL; a `field` is only a name, checked against a source schema when one is supplied.
- `joins` is optional (a dashboard without it is valid and unchanged; the version stays 2). Each join is many-to-one along one foreign key, always a `LEFT JOIN`, and its key is never written: there is no `on`, `type` or other key. At most 4 joins and 3 steps from the base table; `table` names the table to join, `as` (`[a-z][a-z0-9_]{0,62}`) renames it and is needed for a self-join or a second join to the same table, `via` names the relation when two lead from the same table to the same one. A measure with a `field`, a dimension and a condition may carry `table`, the base table or a join (`as`, else `table`); absent means the base table. `resolveJoins(query, relations, { maxJoins })` builds the join tree and is the one function the validator and the compiler share. A Filter has no joins and no `table`.
- `layout` is 0-based on a 12-column grid (`col` 0 to 11, `row` 0 to 199, `w` 1 to 12, `h` 1 to 40). `confidence` is a number from 0 to 1.
- `pinned` is optional (a dashboard saved without it stays valid; adding it did not change the version). It lists the paths a person set by hand: at most 8, no duplicates, each `/query/orderBy`, `/props/<key>` where `<key>` is a prop the widget's component accepts (a pin on `/props/polarity` of a `LineChart` is an error at `/pinned/<index>`), or `/props/columns/<field>/polarity` where `<field>` is a `delta` column of a `DataTable` (the direction of one column; a path that names no delta column of the widget, or a widget that is not a table, is `invalid_value`; adding this path did not change the version). Nothing else can be pinned: not `component`, `layout`, `id`, `confidence` or the rest of `query`. A pin is a path, not a value; a pinned path the widget does not have means "keep it absent". Only people set `pinned` (a dashboard save); the model neither sets nor changes it, see `docs/model.md`.
- `assumptions` is optional (a dashboard saved without it stays valid at version 2; there is no migration): at most 6 sentences of 1 to 160 characters that pass the safe-text rule, for how the model read the request ("Latest month is Nov 2026", "Higher is better"). Only a model writes it; a person does not edit it and it cannot be pinned. The prompts do not ask for it yet, so a generated widget has none until a prompt change is measured (`docs/model.md`).
- `spellings` is optional (a dashboard saved without it stays valid at version 2): at most 6 entries `{ assumption, column }` and no other key. `assumption` is the index of one of the widget's `assumptions` (each index at most once, below their count), `column` is 1 to 64 characters of safe text and a column of one of the widget's tables. Only a model writes it, and only for an assumption about how the spellings of a column are counted or merged (`value-rules-in-prompt`); the code hides such an assumption in Choices while a value rule exists for that column. It is not pinnable. An entry with an index out of range or repeated fails at `/spellings/<index>/assumption`, an unknown column at `/spellings/<index>/column`, more than 6 entries at `/spellings`.
- `unasked` is optional (`asked-filters`; an additive key, the version stays 2): distinct indexes of the widget's `query.filters`, each below their number, at most 20: the filters the person did not ask for in their own words. Only code writes it, after every model answer that adds or changes the widget (`packages/backend/src/api/asked-filters.ts`); what a model answers in it is dropped, it is never sent to a model and it cannot be pinned. Absent means that nothing is known (a widget from before the key) or that there is nothing to mark. An index with no filter or a repeated one fails at `/unasked`. A run counts the rows these filters leave out (`notCounted`, [api.md](api.md)).
- `periodReading` is optional: `{ said, chose }`, each 1 to 40 characters of safe text, written by the model when the request names a period that can be read in more than one way (`said` quotes the person's words, `chose` is the reading: "February" and "2025"). It is words, never a value from the data; a Filter cannot have it (`invalid_value`); the generation prompt asks for it in that case only. The empty state of a period outside the data shows it as "AI read “February” as 2025.".
- `describeQuery(query)` (pure, no model, no database) turns a query into plain lines: the table and source, each measure ("sum of mrr as total"), each dimension ("by month of created_at as month"), the period of a date `between`, each filter in words, the sort ("highest total first") and the limit. It states facts of the query only; what the model meant is in `assumptions`. `queryDetails(query)` returns the same lines by part (`period`, `filters` without the period condition, `aggregation`, `grouping`, `sort`, `limit`) for a screen that labels each row; the frontend imports it from `@paneloom/catalog/describe-query` (resolved to the source by the frontend's own configuration), which carries no schema code, so the bundle stays free of `zod`. `deriveSourceKey` has the same kind of entry, `@paneloom/catalog/source-key`, for the hint under Name in the Connect and Upload dialogs. With joins it adds a line "joined: customers, addresses (as billing)" (`QueryDetails.joins`, `null` without joins), writes a field of a joined table as `<name>.<field>` and an empty joined column as "is empty or has no match", and matches the period by (table, field).
- Readable names (`readable-names-ui`): `humanField(key)` is the one rule that turns a key into a name a person reads: separators to spaces, camel case split (`SalesOrderID` is "Sales Order ID"), the whole words `id`, `url`, `ip`, `sku`, `uuid` and `api` in capitals, the first letter capital, a name that is already a name left as it is. `inSentence(name)` lower-cases the first letter of a name inside a sentence. `aliasName` (a stored column label, else the rule) and `nameFromFile` call it. `readableQueryDetails(widget)` (`@paneloom/catalog/reading`) is `queryDetails` in those words ("Count of rows", "Month of Date", "Lead source is not Partner", "Total, highest first") with no alias and no key; `queryDetails`, `describeQuery` and Copy for AI keep the keys. Nothing is stored: a name is made when it is shown, and a stored text (source name, title, label) is never passed through the rule.
- Aggregations: `count`, `count_distinct`, `sum`, `avg`, `min`, `max`, `sum_last`; `field` is optional for `count` only. `sum_last` (`{ agg, field, dateField, alias }`, optional `table`) is the sum of `field` across the other columns within each day of `dateField`, then the value of the last day that has data in each group of the query (each time bucket; the whole filtered range with no dimension): the total of a level on a date (MRR, balance). `field` is a number column, `dateField` a date or timestamp column of the same table; every measure of such a query is `sum_last` with the same `dateField` and no dimension has the `hour` bucket (`invalid_query`); it needs `features.windowFunctions`. A widget saved with `sum` keeps its meaning. Time buckets: `hour`, `day`, `week`, `month`, `quarter`, `year`. Condition operators: `eq`, `neq`, `gt`, `gte`, `lt`, `lte`, `contains`, `starts_with`, `in`, `not_in`, `between`, `is_null`, `is_not_null`.

## Components

| Component | Variants | Size min | Size max | Measures | Dimensions | Props |
| --- | --- | --- | --- | --- | --- | --- |
| `KpiCard` | `default`, `compact` | 2 x 2 | 4 x 3 | 1 | 0 to 1, with a bucket | `title` (required), `format`, `unit`, `decimals`, `variant`, `polarity` |
| `LineChart` | `default`, `area` | 4 x 3 | 12 x 8 | 1 to 4 | exactly 1, with a bucket | `title`, `yFormat`, `showLegend`, `variant` |
| `BarChart` | `default` | 4 x 3 | 12 x 8 | exactly 1 | exactly 1, without a bucket (`limit` at most 50) | `title`, `yFormat`, `categoryOrder`, `summable`, `top` |
| `DataTable` | `default`, `compact` | 4 x 3 | 12 x 12 | 0 to 12 | 0 to 12 (at most 12 columns together) | `title`, `columns` (required), `sort`, `threshold`, `variant` |
| `Filter` | `default` | 2 x 1 | 6 x 2 | 0 | exactly 1, without a bucket | `label` (required), `control` (required), `targets`, `variant` |

The sizes in this table are `catalog[name].size`, the values of `catalog.v2.json`, which stay as they are (a public, versioned file). Since `widget-rows` the prompt and the validator use the row bounds of `rowRules` for `KpiCard`, `LineChart`, `BarChart` and `DataTable` instead: `KpiCard` 2 x 2 to 12 x 8, the other three 3 x 3 to 12 x 8 (a stored `DataTable` is valid up to 12 high). The `Filter` size is the catalog's for both.

`polarity` of a `KpiCard` is `higher_is_better`, `lower_is_better` or `neutral`; it tells the card whether a rise is favourable. It is optional, and without it the change is shown as neutral. A dashboard saved without it stays valid. The designer's `none` is `neutral`: the contract keeps `neutral`, because stored dashboards use it. A `BarChart` has no polarity: there is no visual definition of a favourable or unfavourable bar yet.

### LineChart

One to four measures over exactly one time dimension with a bucket. The renderer names the series itself: none for one series, end labels or a legend for two to four by the width of the widget, and a small widget (4 x 3) draws the first series only; at most four series are drawn. So `showLegend` has no effect (it stays accepted so stored dashboards and the prompt are unchanged), and `variant: "area"` has no visual effect until the design has one. A threshold line exists in the design system but not in this contract: nothing in a dashboard sets one.

### BarChart

One series of bars over one category: one measure, one dimension without a bucket (a trend over time is a `LineChart`; a bucket is an error that says so) and a query `limit` of at most 50 (`/query/limit`; more categories belong in a table). `categoryOrder` is `value_desc` (the default, largest first) or `natural` (the order of the query). `top` is an integer from 3 to 20, the number of bars shown before the rest is folded or cut. `summable` (default false) says that the measure can be summed, a count or a total; with it the rest is folded into `Other`, without it the rest is cut at `top` and the note offers "Show all". Set it only for a count or a total, never for an average, a ratio or a percentage, and leave it off when unsure. `variant` and `showLegend` do not exist: each is an error at `/props/<name>`. The folding itself is code in the design system, not part of the description.

### DataTable

`columns` is required: 1 to 8 objects, in display order.

| Key | Meaning |
| --- | --- |
| `field` | an alias of one of the query's measures or dimensions; distinct across the columns (`/props/columns/<i>/field`) |
| `label` | the header text, 1 to 24 characters of safe text, with the unit after a comma ("MRR, $"); a raw field name is never a header |
| `type` | `text`, `number`, `currency`, `percent`, `date` or `delta` (a `currency` value is shown with the widget's `unit` if it has one, else in the source's currency, else as a plain number) |
| `priority` | 1, 2 or 3; the columns that do not fit are hidden, 3 first |
| `previous` | `delta` only, required: the alias of another measure of the query that `field` is compared with; that measure need not be shown as a column |
| `polarity` | `delta` only, optional: `higher_is_better`, `lower_is_better` or `neutral` |

`sort` is `{ field, direction }` (`asc` or `desc`) and `field` is the `field` of one of the columns (`/props/sort/field`). `threshold` is `{ field, value, direction }` (`above` or `below`), `value` a finite number and `field` a `number`, `currency` or `percent` column. `pageSize` does not exist. Which rows and columns fit is computed from the size, in the design system.

The usage note of each component, meant for the model, is `catalog[name].usage`.

## Layout rules

12 columns, row unit 72 px, gutter 16 px, widget padding 20 px (the `layout.*` tokens), at most 200 rows and 24 widgets. Widgets must stay inside the grid, respect the size limits of their component (the row bounds, above) and must not overlap. One pairing rule: a `Filter` sits on a row that is not below the row of any widget it targets.

### Rows

Widgets sit in rows of one to four that fill the 12 columns and share one height. The stored shape stays `{ col, row, w, h }`: widgets that start on the same `row` are a row. The functions below are pure and exported, also from the light entry `@paneloom/catalog/rows` (no zod) that the frontend imports; the canvas, the thumbnail and the server use the same ones.

- `rowRules`: `maxPerRow` 4, `kpiShareW` 3, `defaultH` (KPI card 2, charts 4, table 5), `minW` and `minH` (KPI card 2, the others 3), `maxH` 8, `minWidthPx` (KPI card 200, charts 300, table 320), `rowsFromPx` 600, `longLine` (3 lines, 90 points). A LineChart with several measures needs 4 rows. Not part of `catalog.v2.json`.
- `layoutRows(widgets)`: the widgets other than `Filter` in the order of `(row, col)`, grouped by `row`, more than four split evenly; a row in row form (widths add up to 12, one height, within the bounds) keeps its sizes, any other gets the default sizes. Reading never changes the stored layout.
- `toLayout(rows, filters)`: the `Filter` widgets in a band at the top, then the rows one under the other. `toLayout(layoutRows(ws))` of a layout in rows equals it. A row that would pass row 200 is made lower to end there (reachable only with many tables stored 12 high).
- `rowLines(row, widthPx)`: how a row is drawn at a canvas width: one line when every widget fits its minimum width, else two or more, split evenly; a line of KPI cards only is 2 rows then. Below 600 px every widget is a line of its own.
- `modelLayout(widgets)`: the layout of a dashboard the AI builds: the order and the neighbours of the model's layout, KPI cards in rows of their own, a LineChart with 3 or more measures or more than 90 known points alone, the default sizes.
- `mergeLayout(stored, answer)`: the layout of a later model answer: untouched widgets keep their rows and sizes; a new widget goes into the first KPI row with room (KPI card), beside a chart alone in the last row (chart), or a new last row, or joins the row whose `row` it names; a size or a place asked for is applied within the rules.
- `moveWidget(rows, id, target)` and `resizeWidget(rows, id, change)`: the one rule for a move or a resize, by hand, by keyboard or from `mergeLayout`.

Every version saved from a model answer is laid out by `modelLayout` or `mergeLayout` (`generation-api` "A version saved from a model answer has no empty row"); `PUT`, the layout save, revert and Undo store what they are given.

## Validating

```ts
import { validateDashboard, validateWidget } from "@paneloom/catalog";

const result = validateDashboard(modelOutput, { schema }); // schema is optional
if (result.ok) use(result.value);
else repair(result.errors); // at most 50 issues; result.truncated says if there were more
```

`validateWidget(widget, { schema, others })` checks one replacement widget for a point edit; `others` are the other widgets of the dashboard (without the one being replaced).

Both take `positions`: `"grid"` (the default) checks every layout rule; `"order"` leaves out `layout_overlap` and `layout_out_of_bounds`, for a model answer, whose positions give only the order and the rows. Every save by a person is checked with the default.

An issue is `{ code, path, message, widgetIndex?, widgetId?, expected?, received?, allowed? }`. `path` is a JSON Pointer. Issues are sorted by widget, then path, then code. New codes may be added without a version bump: treat an unknown code as a generic failure.

| Code | Meaning |
| --- | --- |
| `invalid_type` | wrong JSON type; `expected` and `received` are type names |
| `required` | a required key is missing |
| `unknown_key` | a key that is not allowed; for `assumptions` directly under a widget's `props` the message is `Move "assumptions" out of "props": it is a key of the widget, beside "query" and "layout".`, any other key `Unknown key "<key>".` |
| `invalid_value` | value outside an enum, pattern or the text-safety rule; `allowed` for enums |
| `too_small` | below a minimum; `expected` the minimum, `received` the length or value |
| `too_big` | above a maximum |
| `unknown_component` | `component` is not in the catalog; `allowed` lists the names |
| `unsupported_version` | `version` is an integer other than the supported one |
| `duplicate_id` | a widget id used by an earlier widget |
| `duplicate_alias` | an alias used twice in one query |
| `duplicate_value` | a repeated item in `props.columns` or `props.targets` |
| `unknown_alias` | `orderBy` or `props.columns` names no alias of the query |
| `unknown_source` | the source is not in the supplied schema |
| `unknown_table` | the table is not in that source |
| `unknown_column` | a field is not a column of the table |
| `type_mismatch` | a column type that does not fit an aggregation, bucket, operator or value (a value for a `date` or `timestamp` column that is not ISO 8601 gets a message that names the format: "Write it as ISO 8601: 2025-02-01." or "... 2025-02-01 or 2025-02-01T00:00:00Z.") |
| `data_requirement` | the query does not fit the component (measure or dimension count, bucket) |
| `invalid_target` | a Filter target that is unknown, itself, or another Filter |
| `layout_out_of_bounds` | the widget leaves the grid |
| `layout_too_small` | below the component's minimum size (the row bounds), or a LineChart with several measures in fewer than 4 rows (a shorter widget is drawn at the small size, which shows one series) |
| `layout_too_large` | above the component's maximum size |
| `layout_overlap` | the widget overlaps an earlier widget |
| `missing_assumptions` | model output only (option `requireReason`): a widget with `confidence` below `LOW_CONFIDENCE` (0.6) has no assumptions; a `Filter` is exempt, a stored document is never checked |
| `filter_too_many_values` | with a schema that knows `distinct` for a column: a `Filter` with `control` `select` or `multiselect` on a column with more than 50 distinct values (`expected` 50, `received` the count); a `date_range` Filter and a column with no count are not reported |
| `pairing` | a pairing rule is broken |
| `join_no_relation` | a joined table has no usable relation to a table attached before it (or the source lists no relations); the message does not say whether one exists that is not usable; `allowed` lists the tables that can be joined |
| `join_ambiguous` | two or more relations fit a join: `allowed` lists their names, say which with `via` |
| `join_fan_out` | the join would go from one row to many (a one-to-many step); the message names the table to start from |
| `join_limit` | more joins than allowed (`/joins`), or a joined table more than 3 steps from the base (`/joins/<k>`) |
| `join_alias` | a join's name (`as`, else `table`) equals the base table's or another join's; a self-join needs `as` |
| `join_disabled` | joins are turned off (`maxJoins` 0) and the query has one |
| `alias_shadows_column` | model output only (option `requireReason`): a dimension, or a measure with a `field`, has an alias that differs from its field and equals another column of the table it reads (case-insensitive); `received` the alias; a count with no field, a column of another table, a hidden column and the `id` of a join aliased `<join name>_id` (its `as`, else its table; `manager.id` as `manager_id`) are not reported; when the shadowed column is a relation key (`<stem>_id` with a relation from the table to one whose name starts with the stem, a final y dropped), the message names the field to use (and `"table": U, "field": "id"` when U has an id column) and offers no rename |
| `invalid_query` | a `sum_last` query whose measures are not all `sum_last` over the same `dateField` (at the measure's `/agg`), or that groups by an `hour` bucket (at the dimension's `/bucket`) |

Source schemas are plain data: `{ sources: { [id]: { tables: { name, columns: { name, type }[] }[], relations?: { name, from, to }[] } } }` (a relation is a many-to-one foreign key from the table `from` to the table `to`, composite keys included as one) with column types `number`, `text`, `boolean`, `date`, `timestamp`, `other`. Without one, only structure, layout and data requirements are checked.

## Widget states

A widget is drawn inside a shell, a frame that the renderer adds around every widget. The model never emits the shell, so it is not a component and not part of the dashboard description; the version does not change. The states are exported as `widgetStates` from `@paneloom/catalog`, and the design system builds one shell around them.

| State | Meaning | Shell props |
| --- | --- | --- |
| `ready` | The data arrived and the component shows it. | `title` |
| `loading` | The query is running; the shell shows a progress bar and a short message. | `title` |
| `assembling` | The model is still building the widget; the shell shows placeholders and what is done so far. | `title`, `progress` |
| `error` | The widget could not be shown; the shell shows a short message and a code, never raw error text. | `title`, `errorCode` |
| `slow` | The query runs longer than expected; the shell shows the elapsed time and offers to cancel. | `title`, `elapsed` |
| `empty` | The query returned no rows; the shell says so and offers a wider period. | `title`, `emptyDetail` |
| `low_confidence` | The model made an assumption it is unsure about; the shell shows the body and the assumption. | `title`, `hint` |

The remaining cases in the spec (partial data, truncation) are added as they are designed. `selected` is not a state: it is a boolean that combines with any state.

## Tokens and themes

`pnpm --filter @paneloom/catalog build:tokens` turns the token files in `tokens/export/` (the designer's export, unchanged) into CSS custom properties in `dist/tokens.css`. A group path joins with dashes, so `color.surface.canvas` becomes `--color-surface-canvas`, and an alias such as `{color.neutral.0}` becomes `var(--color-neutral-0)`. The format is one JSON file per theme in the DTCG shape (`$value`, `$type`).

Token names use dashes, also in Figma, so a name needs no mapping: the alias `{color.surface-canvas}` points at the token whose CSS variable is `--color-surface-canvas`. A slash or an uppercase letter in a name is an error.

The command reads a directory (by default `packages/catalog/tokens`) and groups the files by name: `name.json` and `name.light.json` are the base and the light theme, `name.dark.json` is the dark theme. The designer's export is one file per collection and mode, for example `color.light.json`, `color.dark.json`, `data.light.json`, `data.dark.json` and `dimension.json`. All base files are merged into one tree and all dark files into another, so a token may alias a token of another file. Two files that define the same token, or a `.json` file with another name (a misspelt mode, say), fail the build and name the files. Files that are not JSON are ignored. Typography and shadow tokens have composite values and are mapped as follows.

- **Typography** (`$type: typography`, an object) becomes one variable per property, in this order: `--typography-data-font-family`, `-font-size`, `-font-weight`, `-line-height`, `-letter-spacing` (when given) and `-font-variant-numeric` (when an extension of any namespace carries `fontVariantNumeric`, for example `tabular-nums`). `fontFamily`, `fontSize`, `fontWeight` and `lineHeight` are required; any other property is an error. A family is written unquoted when it is a plain name and double-quoted otherwise. Sizes are strings with units (`"12px"`), the line height is a number.
- **Shadow** (`$type: shadow`, an object or a list of objects) becomes one variable holding a `box-shadow` value in the order `offsetX offsetY blur spread color`, with `inset` in front when set and `spread` defaulting to `0px`. A list becomes comma-separated layers, the first layer on top, as in CSS. A whole shadow may alias another shadow.
- **Aliases inside a composite** (a colour, a size) must point at a plain token, never at a typography or shadow token. Any other object value, or a string that could close a declaration (`;`, braces, a line break, `/*`), is an error that names the token.
- **Roots in names.** The root of a token file is part of the CSS name (`color.surface-canvas` becomes `--color-surface-canvas`), except `dimension`, which is a Figma collection name only: `dimension.space-1` becomes `--space-1`, as Figma shows it. A `number` token is written without a unit.
- **Code syntax.** A token that carries `$extensions` with `com.figma.codeSyntax` and a `WEB` value must have exactly `var(--<name>)` there; a difference fails the build and names the token, the value in the file and the CSS name. This is the check that the name in Figma and the name in code are the same.
- Two tokens that produce the same CSS variable name fail the build and name both.

The dark theme may be complete or partial. The files `name.json` and `name.light.json` are the base and the light theme, `name.dark.json` the dark theme (the committed export has `color`, `data`, `dimension`, `typography` and `effect`). A dark file may be complete or partial; only values that differ from the base are written, under `:root[data-theme="dark"]` and under `prefers-color-scheme: dark` for a visitor who has not chosen a theme (an explicit `data-theme="light"` wins). A token that exists only in the dark file is an error, so a rename that reaches one file and not the other fails the build.

## Generated files

`packages/catalog/schema/dashboard.v2.schema.json` is the JSON Schema of the description (draft 2020-12). It carries the structural rules only; layout, data-requirement, alias, filter-target and schema-aware rules need `validateDashboard`. `packages/catalog/schema/catalog.v2.json` lists the components and layout constants as data. Both are generated from the zod schemas and committed; a test fails when they are stale. Regenerate with:

```
pnpm --filter @paneloom/catalog build:schemas
```

## Versioning

A dashboard carries `version`, a positive integer, currently `2`. `validateDashboard` accepts only the current version. `migrateDashboard(input, { migrations, target })` brings a stored dashboard forward through a chain of `{ from, to: from + 1, up }` steps and does not validate or change its input; the shipped list is `dashboardMigrations` (one step, 1 to 2).

The backend migrates a stored document when it reads it (a read of a dashboard, of a version, a revert) and validates the result; a document that does not migrate to a valid dashboard is answered as `migration_failed`. Stored rows are never rewritten: version 1 documents stay as written, and a save or a revert writes version 2.

### Migration 1 to 2

Version 2 is the BarChart and DataTable contract. The migration never invents a delta, a threshold or a polarity.

- A `BarChart` over a dimension with a bucket becomes a `LineChart` with the same query and the props `title` and `yFormat` only.
- A `BarChart` with several measures keeps the first and drops the `orderBy` entries that named a dropped alias. A `limit` above 50 is cut to 50. `variant` and `showLegend` are dropped.
- A `DataTable` gets column objects from its alias list (when it has none, every measure then every dimension of the query): `type` is `number` for a measure, `date` for a dimension with a bucket and `text` otherwise; `label` is the alias with underscores as spaces and the first letter upper-cased, cut to 24 characters; `priority` is 1 for the first three columns, 2 for the next two and 3 for the rest; columns beyond the eighth are dropped. `sort` is the first `orderBy` entry whose alias is a kept column. `pageSize` is dropped.
- A `pinned` path of a prop that was dropped is dropped with it.

- A change that makes a previously valid description invalid, or changes what a valid one means, bumps `version`, adds a `Migration` from the previous version, adds a new `fixtures/vN/` directory and keeps the old one while migrations from it exist.
- An additive change does not bump the version: a new optional prop, a new variant, a new component, a new issue code.
- The files in `packages/catalog/fixtures/v1/` are inputs of the migration and must keep migrating to a valid dashboard for as long as version 1 is supported; `fixtures/v2/` holds the current version.

## Later: a dashboard inside a page

Not built, and not part of the first release. A dashboard is a self-contained document (`version`, `title`, `widgets`) and nothing in it refers to its surroundings: the layout (`col`, `row`, `w`, `h`) and the filter `targets` only mean something inside the dashboard. A page of the app that holds dashboards, and navigation around them, can therefore be a new document type that contains or references a dashboard, without changing the dashboard description. Adding a document type is an additive change and does not bump `version`. What would need a look is the renderer, which today lays a dashboard out over the full width of 12 columns; a nested dashboard may need another width. Navigation components would follow the same rules as widgets (variants and limits) and are for the designer to propose.

## Adding a component

Add its props schema in `src/props.ts`, its widget variant in `src/schema.ts`, its entry in `src/catalog.ts`, run `pnpm --filter @paneloom/catalog build:schemas`, add tests, and list it here.
