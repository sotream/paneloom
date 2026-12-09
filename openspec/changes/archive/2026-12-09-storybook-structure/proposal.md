## Why

Issue [#903](https://github.com/sotream/paneloom/issues/903) (the designer). The component pages in Figma now have seven groups. In Storybook, 59 of the 60 story files sit in one flat list, nothing shows colours, type or spacing, `Dialog` has 38 stories (many are states of Share and the version history), and nothing shows the catalog rules the model gets.

Read on `main` (703efd0f): `packages/storybook/stories/` has 62 files; only `Icons.stories.tsx` has a group (`Foundations/Icons`); `.storybook/preview.ts` sorts with `storySort: { order: ["Introduction", "Foundations"] }`; `Motion`, `Logo` and `Introduction` are top level; the illustrations are a story of `EmptyState`, a Checkbox story is in `AlertsPanel`; `Dialog.stories.tsx` holds the share, list (version history), report, webhook and currency stories. The token CSS already comes from `packages/catalog/tokens/export` (`.storybook/main.ts`). `@paneloom/catalog` exports `catalog` (`usage`, `size`, `data`, `props`) and is already a dev dependency of the storybook package. Tests open stories by id (`dialog--confirm`) and one tester check compares `e.title`.

## What Changes

Three parts, three pull requests.

1. **Groups.** Seven groups in her order after "Introduction": Foundations, Actions, Forms, Navigation, Feedback, Widgets, Product, each with her list of stories in her order (`SearchField` in Forms after `TextField`, `Spacing & sizes` with the layout tokens). Only the group is added to the title; component names do not change. `Dialog` keeps one story per type, the scrim, the phone and the viewport ones; the other Share states move to Product / Share, the version list ones to Product / Version history. The Checkbox story leaves `AlertsPanel`, the illustrations leave `EmptyState`. Stories that only list icons go where no test needs them. Meta `id` keeps old story ids; tests that compare titles are updated.
2. **Foundations.** Colors (both themes side by side), Typography, Spacing & sizes, and the motion tokens on top of the Motion page, built from the token export, each value with its token name.
3. **The AI contract.** A first story "Contract" for `KpiCard`, `LineChart`, `BarChart`, `DataTable` and `Filter`, generated from the catalog entry: `usage`, the grid size (smallest and largest), the data it takes, what the model may set, and the limits the validator checks outside the schema (for example at most 12 columns in a table); next to it the component in its default state.

No prompt text changes: the catalog is only read (a validator limit without an exported constant gets one).

## Impact

Spec: `design-system-docs` (added requirements). Code later: story files and `.storybook/preview.ts` in `packages/storybook` only; no change to `@paneloom/catalog`, the prompt or the design system's exports.
