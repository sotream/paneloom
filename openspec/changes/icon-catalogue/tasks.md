## 1. Design system: one source

- [ ] 1.1 `icons.tsx`: `EllipsisIcon`, `CodeIcon`, `RotateCwIcon`, `TrendUpIcon`, `TrendDownIcon`, `TrendFlatIcon`, `SortedAscIcon`, `SortedDescIcon`, `CircleDashedIcon`; the `copy` gesture on `CopyIcon`
- [ ] 1.2 `CopyButton`, `DataTable`, `Delta`, `Menu`, `ShowQuery`, `ThresholdMeter`, `WidgetShell` use them; no direct import, same class list, size and DOM
- [ ] 1.3 `icon-catalogue.ts` (`ICON_CATALOGUE`), `index.ts` (`icons`, `ICON_CATALOGUE`, the new icons that are public)

## 2. Guard and catalogue tests

- [ ] 2.1 The guard test: a direct `lucide-react` import outside `icons.tsx` in the design system, the frontend and the stories fails and names the file; test files are allowed
- [ ] 2.2 The catalogue test: an export without an entry, an entry without an export, an empty field, a wrong kind
- [ ] 2.3 The rendered class list, size and the Lucide icon of each place that drew Lucide directly are those it had

## 3. Storybook

- [ ] 3.1 `IconButton.stories.tsx` without `lucide-react`; the `lucide-react` entry of `packages/storybook/package.json` removed
- [ ] 3.2 `Foundations / Icons` (`Icons.stories.tsx`): the grid from the exports, both themes; the story-coverage list of `storybook.test.ts` for the new exports; a test for the page's cards

## 4. Docs and checks

- [ ] 4.1 `docs/design-system.md`, `CHANGELOG.md`
- [ ] 4.2 `pnpm lint`, `pnpm typecheck`, `pnpm test`, the Storybook accessibility check, `openspec validate icon-catalogue --strict`
