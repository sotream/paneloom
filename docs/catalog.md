# Catalog and dashboard description

Reference for `@paneloom/catalog` (`packages/catalog`): the contract between designer, renderer and model. Nothing renders that is not in the catalog. Sizes, variants, props and the pairing rule below are **draft values**; the designer owns them and confirms them with the design-system work (task group 5).

## Dashboard description

```
Dashboard { version: 1, title, widgets: Widget[0..24] }
Widget    { id, component, props, query, layout: {col, row, w, h}, confidence, pinned?: string[0..8] }
QuerySpec { source, table, measures[], dimensions[], filters[], orderBy[], limit }
```

- All objects are strict: an unknown key is an error. No default is ever applied; every array and `limit` is required, even when empty.
- Every string rejects control characters, line separators, zero-width characters, the byte-order mark and bidirectional controls.
- A query is plain data. Nothing in it is SQL; a `field` is only a name, checked against a source schema when one is supplied.
- `layout` is 0-based on a 12-column grid (`col` 0 to 11, `row` 0 to 199, `w` 1 to 12, `h` 1 to 40). `confidence` is a number from 0 to 1.
- `pinned` is optional (a dashboard saved without it stays valid at version 1; there is no migration). It lists the paths a person set by hand: at most 8, no duplicates, each `/query/orderBy` or `/props/<key>` where `<key>` is a prop the widget's component accepts (a pin on `/props/polarity` of a `LineChart` is an error at `/pinned/<index>`). Nothing else can be pinned: not `component`, `layout`, `id`, `confidence` or the rest of `query`. A pin is a path, not a value; a pinned path the widget does not have means "keep it absent". Only people set `pinned` (a dashboard save); the model neither sets nor changes it, see `docs/model.md`.
- Aggregations: `count`, `count_distinct`, `sum`, `avg`, `min`, `max`; `field` is optional for `count` only. Time buckets: `hour`, `day`, `week`, `month`, `quarter`, `year`. Condition operators: `eq`, `neq`, `gt`, `gte`, `lt`, `lte`, `contains`, `starts_with`, `in`, `not_in`, `between`, `is_null`, `is_not_null`.

## Components

| Component | Variants | Size min | Size max | Measures | Dimensions | Props |
| --- | --- | --- | --- | --- | --- | --- |
| `KpiCard` | `default`, `compact` | 2 x 2 | 4 x 3 | 1 | 0 to 1, with a bucket | `title` (required), `format`, `unit`, `decimals`, `variant`, `polarity` |
| `LineChart` | `default`, `area` | 4 x 3 | 12 x 8 | 1 to 4 | exactly 1, with a bucket | `title`, `yFormat`, `showLegend`, `variant` |
| `BarChart` | `default`, `horizontal`, `stacked` | 4 x 3 | 12 x 8 | 1 to 4 | exactly 1 | `title`, `yFormat`, `showLegend`, `variant` |
| `DataTable` | `default`, `compact` | 4 x 3 | 12 x 12 | 0 to 12 | 0 to 12 (at most 12 columns together) | `title`, `columns`, `pageSize`, `variant` |
| `Filter` | `default` | 2 x 1 | 6 x 2 | 0 | exactly 1, without a bucket | `label` (required), `control` (required), `targets`, `variant` |

`polarity` of a `KpiCard` is `higher_is_better`, `lower_is_better` or `neutral`; it tells the card whether a rise is favourable. It is optional, and without it the change is shown as neutral. A dashboard saved without it stays valid at version 1.

The usage note of each component, meant for the model, is `catalog[name].usage`.

## Layout rules

12 columns, row unit 72 px, gutter 16 px, widget padding 20 px (the `layout.*` tokens), at most 200 rows and 24 widgets. Widgets must stay inside the grid, respect the size limits of their component and must not overlap. One pairing rule: a `Filter` sits on a row that is not below the row of any widget it targets.

## Validating

```ts
import { validateDashboard, validateWidget } from "@paneloom/catalog";

const result = validateDashboard(modelOutput, { schema }); // schema is optional
if (result.ok) use(result.value);
else repair(result.errors); // at most 50 issues; result.truncated says if there were more
```

`validateWidget(widget, { schema, others })` checks one replacement widget for a point edit; `others` are the other widgets of the dashboard (without the one being replaced).

An issue is `{ code, path, message, widgetIndex?, widgetId?, expected?, received?, allowed? }`. `path` is a JSON Pointer. Issues are sorted by widget, then path, then code. New codes may be added without a version bump: treat an unknown code as a generic failure.

| Code | Meaning |
| --- | --- |
| `invalid_type` | wrong JSON type; `expected` and `received` are type names |
| `required` | a required key is missing |
| `unknown_key` | a key that is not allowed |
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
| `type_mismatch` | a column type that does not fit an aggregation, bucket, operator or value |
| `data_requirement` | the query does not fit the component (measure or dimension count, bucket) |
| `invalid_target` | a Filter target that is unknown, itself, or another Filter |
| `layout_out_of_bounds` | the widget leaves the grid |
| `layout_too_small` | below the component's minimum size |
| `layout_too_large` | above the component's maximum size |
| `layout_overlap` | the widget overlaps an earlier widget |
| `pairing` | a pairing rule is broken |

Source schemas are plain data: `{ sources: { [id]: { tables: { name, columns: { name, type }[] }[] } } }` with column types `number`, `text`, `boolean`, `date`, `timestamp`, `other`. Without one, only structure, layout and data requirements are checked.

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

`packages/catalog/schema/dashboard.v1.schema.json` is the JSON Schema of the description (draft 2020-12). It carries the structural rules only; layout, data-requirement, alias, filter-target and schema-aware rules need `validateDashboard`. `packages/catalog/schema/catalog.v1.json` lists the components and layout constants as data. Both are generated from the zod schemas and committed; a test fails when they are stale. Regenerate with:

```
pnpm --filter @paneloom/catalog build:schemas
```

## Versioning

A dashboard carries `version`, a positive integer, currently `1`. `validateDashboard` accepts only the current version. `migrateDashboard(input, { migrations, target })` brings a stored dashboard forward through a chain of `{ from, to: from + 1, up }` steps and does not validate; the shipped list is `dashboardMigrations` (empty for version 1).

- A change that makes a previously valid description invalid, or changes what a valid one means, bumps `version`, adds a `Migration` from the previous version, adds a new `fixtures/vN/` directory and keeps the old one while migrations from it exist.
- An additive change does not bump the version: a new optional prop, a new variant, a new component, a new issue code.
- The files in `packages/catalog/fixtures/v1/` must stay valid for as long as version 1 is supported.

## Later: a dashboard inside a page

Not built, and not part of the first release. A dashboard is a self-contained document (`version`, `title`, `widgets`) and nothing in it refers to its surroundings: the layout (`col`, `row`, `w`, `h`) and the filter `targets` only mean something inside the dashboard. A page of the app that holds dashboards, and navigation around them, can therefore be a new document type that contains or references a dashboard, without changing the dashboard description. Adding a document type is an additive change and does not bump `version`. What would need a look is the renderer, which today lays a dashboard out over the full width of 12 columns; a nested dashboard may need another width. Navigation components would follow the same rules as widgets (variants and limits) and are for the designer to propose.

## Adding a component

Add its props schema in `src/props.ts`, its widget variant in `src/schema.ts`, its entry in `src/catalog.ts`, run `pnpm --filter @paneloom/catalog build:schemas`, add tests, and list it here.
