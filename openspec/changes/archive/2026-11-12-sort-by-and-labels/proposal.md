## Why

The designer's answers on four loose ends of the Edit tab and the charts (Figma: Inspector, tab "Edit", field "Sort by"):

1. **Sort** is a single select of "<name>, highest first" / "lowest first" options (`edit-tab-settings-and-pins`). The frame is a **Sort by** select plus an icon toggle for the direction.
2. **Empty category** reads "(empty)" (`label-empty-category`, #104). She wants "(No owner)", in the subtle text colour.
3. The history text for an AI refine, `Changed from "<request>"`, does not pair with `Created from "<request>"`.
4. After "Change" on the direction line the focused segment shows no focus ring, because the focus is programmatic and `:focus-visible` does not match it after a mouse click.

## What Changes

- **Sort by** (Edit tab): a select of what to sort by and an icon toggle for the direction (`arrow-down-wide-narrow` and `arrow-up-narrow-wide`; the direction text is the tooltip). Bar options: the measure, the category (alphabetical) and "Natural order" (the toggle is hidden then). Table options: the same without "Natural order". **Contract:** `categoryOrder` is *not* extended; Sort by writes `query.orderBy` and, for a bar chart, `categoryOrder` (`value_desc` or `natural`). Pins and history follow.
- **Empty category label:** "(No <field label>)", for example "(No owner)", "(No value)" when the field has no usable label; text in `text-subtle`, the bar stays series-1. It replaces "(empty)".
- **History:** an AI refine reads `Refined: "<request>"`.
- **Focus ring:** a control that "Change" focuses shows the `focus-ring-surface` ring, also when the focus is programmatic.
- No prompt change.

## Capabilities

### Modified Capabilities

- `widget-inspector` (see `edit-tab-settings-and-pins`): Sort by, the history text, the focus ring.
- `frontend-components`: the sort direction icons, the subtle empty-category styling of `BarRow` and table cells, the programmatic focus ring.
- `category-labels` (see `label-empty-category`): the new label text and colour.

## Impact

- `packages/design-system` (icons, `BarChartRow`, `TableCell`, controls and segmented CSS, stories, tests), `packages/frontend` (`canvas/settings.tsx`, `settings-model.ts`, `history.tsx`, `data-widgets.ts`, `charts/format.ts`, `canvas/index.tsx`, `messages.ts`, tests), `packages/catalog` (`reading.ts`: `currentSortText` for the new bar semantics), `docs/ui.md`, `CHANGELOG.md`. No contract version change: no new prop value, only different values of the existing `categoryOrder` and `query.orderBy`.

## Out of scope

- A per-category sort for a time dimension ("newest first" wording), multi-column sort, a sort on a `LineChart`.
- Changing what the model writes (it keeps writing `categoryOrder` and `orderBy` as today).
