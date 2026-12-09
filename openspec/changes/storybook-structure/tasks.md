## 1. Spec

- [x] 1.1 This change: proposal, design, tasks, deltas (spec only)

## 2. Implementation (three pull requests)

- [x] 2.1 Groups: titles with the group for every story file; `storySort.order` in full; `id` in each meta that keeps the old story ids; `Share` and `Version history` split out of `Dialog.stories.tsx`; the Checkbox story out of `AlertsPanel`; the illustrations out of `EmptyState` into Foundations / Illustrations; the icon-only stories removed where no test needs them; `Introduction` first; `SearchField` in Forms after `TextField`; the kept icon-only stories listed in the pull request. The tests that compare titles (`e.title === title` in `tester-storybook-checks.test.ts`) and any story-id lists in `packages/storybook/test`, `a11y/` and `layout/` follow. A test that a story has a group in the table. `pnpm -r typecheck`.
- [x] 2.2 Foundations: the shared token reader; Colors (both themes side by side), Typography, Spacing & sizes (with the layout tokens), the motion tokens above the Motion stories. Tokens only in the story files. `pnpm -r typecheck`.
- [x] 2.3 Contract: the story for `KpiCard`, `LineChart`, `BarChart`, `DataTable` and `Filter`, first in each, generated from `catalog[name]`; the props reader (design decision 2) and the limits outside the schema (a literal-only validator limit gets an exported constant in `@paneloom/catalog`, no prompt text change); the component in its default state next to it. No change to `packages/model` or any prompt text. `pnpm -r typecheck`.
- [x] 2.4 `docs/design-system.md` and `CHANGELOG.md` (the groups and the two new kinds of page); `pnpm check`; look for orphaned `cli.js serve` and Storybook processes after the run.

## 3. Tests (tester agent, from the specs only)

- [ ] 3.1 Sidebar order from the built `index.json`: Introduction, then the seven groups, the components in each group in the table's order; Contract first in the five components; no component name changed.
- [ ] 3.2 Ids: the old ids (`dialog--confirm`, `dialog--share-restricted`, `dialog--list-many-days`, `button--disabled`, others the existing tester files use) still render; no Share or list story left in Feedback / Dialog; the moved stories are in Product.
- [ ] 3.3 Foundations: every token of each export file appears once per theme with its name; Colors is side by side; adding a fixture token shows it with no story edit; no hex or `rgb(` in the three files; Motion's tokens come first.
- [ ] 3.4 Contract: for each of the five, `usage`, sizes, measures, dimensions, kind, `maxTotal`, prop keys and variants equal the catalog entry; the component beside it renders in the default state; changing a value in a fixture catalog changes the page; the limits outside the schema (`maxTotal`, layout rules, Filter targets) are shown; `packages/model` and every prompt text are unchanged by the change.
- [ ] 3.5 Run the storybook tests, a11y (`pnpm --filter @paneloom/storybook a11y`) and the pnpm layout run (`pnpm --filter @paneloom/storybook layout`) with `A11Y_BROWSER` set, in both themes, and every backend `tester-` file that opens a story by id (ALL backend `tester-*.integration.test.ts` files, not a subset). Every brief includes `pnpm -r typecheck` and a clean build (`pnpm -r build` and `pnpm build-storybook` from scratch) before any browser run; look for orphaned `cli.js serve` processes afterwards.
