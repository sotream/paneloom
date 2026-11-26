Implementation starts only after the owner approves this change and the lead says so. Group 2 is one pull request that the designer reviews; group 3 follows it. Each group is one commit, with no AI attribution and no real credential. A separate tester agent writes group 4 from these specs after the features merge; a bug it finds is an `it.fails("BUG: ...")` test. Items marked **WAITING** are not started until the designer answers (see `design.md`).

## 1. Spec

- [x] 1.1 This change: proposal, design, tasks and deltas, approved by the owner

## 2. Design system (the designer reviews)

- [x] 2.1 `WidgetShell` `peek?: boolean`: the class `pl-shell--peek`, which gives 2 px `border-strong` (1 px border plus a 1 px inset `box-shadow`, so the size does not change). `selected` wins over it and it wins over hover. The dashed style stays in `low_confidence`. It changes over `--motion-duration-fast` with `--motion-ease-standard`, the same under reduced motion. There is no ARIA. Update the ladder comment (`styles/widget-shell.css:8-9`) and the `docs/design-system.md:50` row ("not built yet" goes).
- [x] 2.2 Stories in light and dark:
  - `WidgetShell / Peek`, and the ladder side by side (default, hover, peek, selected), plus peek with selected and peek in `low_confidence`.
  - `EmptyState`: `Dashboards no data` (`DatabaseIcon`), `Dashboards viewer` (`LayoutGridIcon`) and `Sources no access` (`DatabaseIcon`), each with no actions. These replace `NoSourceAndNoRole` and `WithoutIcon`, whose texts are not the drawn ones.
  - The `AppNav` `Account` story and the `Chat` `Expanded` story, unchanged; they are checked by 2.4.
- [x] 2.3 Relative-time examples: (Ticked at archive: the first three were already done; `VERSIONS` now reads "Version 7, 2 h ago", "Version 6, Yesterday", "Version 5, 3 days ago", "Version 4, Nov 10" (the words of "Relative time"); storybook typecheck and `pnpm a11y` with `A11Y_BROWSER` pass (250 stories x 2 themes, 0 violations).)
  - `DashboardCard.tsx:23` doc comment: "1 h ago", "just now".
  - `test/shell-components.test.tsx:181-183,202`: "Updated just now".
  - `stories/DashboardCard.stories.tsx:45`: `updated: "just now"`.
  - `Dialog.stories.tsx:136` (`VERSIONS`): **WAITING 4**, changed with her Version history `Dialog` `list`.
- [x] 2.4 Unit tests in `test/widget-shell.test.tsx`:
  - `peek` sets the class and `selected` overrides it.
  - The stylesheet rule uses only `--color-border-strong` and the fast duration.
  - Layout suite (`packages/storybook/layout/components.ts`): the account control is 28 px high with a 24 px avatar, and the summary action word computes to `--color-text-muted`.
- [x] 2.5 Through `heavy.sh`, with `A11Y_BROWSER` set: `pnpm check`, `pnpm --filter @paneloom/storybook a11y` and the layout suite.

## 3. Frontend

- [x] 3.1 `canvas/index.tsx`:
  - Remove the `hoverId` bump of the wash (`:101-104`) and the `held` prop (`:241,322,345,389`).
  - Pass `peek={hoverId === w.id}` to `WidgetShell`.
  - `canvas/motion.ts` `useHighlight` loses `held`.
- [x] 3.2 `screens/Dashboards.tsx:143`: `DatabaseIcon` for "No data yet".
- [x] 3.3 `screens/Sources.tsx:188-207`: for a person who is not an admin, `EmptyState` gets `icon={<DatabaseIcon />}` and there is no `PaneloomLogo`. The admin keeps the logo and no tile. **WAITING 6** only for the answer to the question; the drawn variant is built.
- [x] 3.4 Update the implementer's tests:
  - `test/chat.test.tsx:469-482`: hover gives peek, not the wash; focus gives peek.
  - `test/motion.test.tsx:140-148`: the `held` case goes.
  - `test/dashboards.test.tsx:177-183`: the `database` tile.
  - `test/sources.test.tsx:46-51`: a tile, no `#paneloom-p`.
  - `test/paneloom-logo.test.tsx`, wherever a non-admin is shown the logo.
- [x] 3.5 `docs/ui.md`: the empty pages, the chat hover (peek) and the wash only after a change.

## 4. Tests by the tester (black-box, from these specs)

- [x] 4.1 Peek:
  - Hovering, then focusing, a summary row gives that widget a 2 px `border-strong` border and no wash; leaving removes it.
  - A selected widget keeps its `text-default` border.
  - After a chat change the wash plays once (in, held 1200 ms, out).
- [x] 4.2 The three empty pages: heading, line, the tile's icon, no button and no animated P for a non-admin on Sources; the admin's pages are unchanged.
- [x] 4.3 The account control is 28 px, "Added" is `text-muted`, and an "ago" time reads by "Relative time" on the cards, the header, History and the version dialog.
- [x] 4.4 Tester lines that change (left to the tester): `packages/backend/test/tester-app-shell-pages.integration.test.ts:443-457` (the editor's Sources page now has the tile; check that it has no `#paneloom-p` if the file pins it), and any browser test that waits for `.pl-shell__wash` on a row hover.

## 5. Closing

- [x] 5.1 `pnpm check`, `pnpm build`, the a11y and layout checks, and the tester's browser suites with `A11Y_BROWSER`, in light and dark at 1440, 1024, 640 and 320 px. No orphan `cli.js serve` is left.
- [x] 5.2 `CHANGELOG.md`. Once merged, remove the worktree and the branch.
