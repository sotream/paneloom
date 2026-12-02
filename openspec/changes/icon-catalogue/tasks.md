## 1. Design system: one source

- [x] 1.1 `icons.tsx`: `EllipsisIcon`, `CodeIcon`, `RotateCwIcon`, `TrendUpIcon`, `TrendDownIcon`, `TrendFlatIcon`, `SortedAscIcon`, `SortedDescIcon`, `CircleDashedIcon`; the `copy` gesture on `CopyIcon`
- [x] 1.2 `CopyButton`, `DataTable`, `Delta`, `Menu`, `ShowQuery`, `ThresholdMeter`, `WidgetShell` use them; no direct import, same class list, size and DOM
- [x] 1.3 `icon-catalogue.ts` (`ICON_CATALOGUE`), `index.ts` (`icons`, `ICON_CATALOGUE`, the new icons that are public)

## 2. Guard and catalogue tests

- [x] 2.1 The guard test: a direct `lucide-react` import outside `icons.tsx` in the design system, the frontend and the stories fails and names the file; test files are allowed
- [x] 2.2 The catalogue test: an export without an entry, an entry without an export, an empty field, a wrong kind
- [x] 2.3 The rendered class list, size and the Lucide icon of each place that drew Lucide directly are those it had

## 3. Storybook

- [x] 3.1 `IconButton.stories.tsx` without `lucide-react`; the `lucide-react` entry of `packages/storybook/package.json` removed
- [x] 3.2 `Foundations / Icons` (`Icons.stories.tsx`): the grid from the exports, both themes; the story-coverage list of `storybook.test.ts` for the new exports; a test for the page's cards

## 4. Corrections on the PR

- [x] 4.1 `EyeIcon` (`shown`) in `icons.tsx`, used by `PasswordField`; `EyeOffIcon` and its entry removed; the stale story comment fixed
- [x] 4.2 The inline-SVG guard with its listed exceptions
- [x] 4.3 Toggle cards on `Foundations / Icons` (Sun/Moon, eye, Pin, Sort), built from the real components

- [x] 4.4 `DownloadIcon`; `query-tab.tsx` uses `DownloadIcon` and `ChevronDownIcon`; the inline-SVG guard covers `packages/frontend/src`
- [x] 4.5 `quietAfterPress` on the sort-direction button, with a test

## 5. Docs and checks

- [x] 5.1 `docs/design-system.md`, `CHANGELOG.md`
- [ ] 5.2 `pnpm lint`, `pnpm typecheck`, `pnpm test`, the Storybook accessibility check, `openspec validate icon-catalogue --strict`
