The implementation starts only after the owner approves this change **and** the lead says so. Dependency order: `1 -> 2 -> 3 -> 4`; `3 -> 5`; `4, 5 -> 6`; `4, 5 -> 7`; `5 -> 8`; `6, 7, 8 -> 9`. Groups 6, 7 and 8 also wait for `review-fixes-2` to merge (marked **after rf2**): it changes `chat/panel.tsx`, `Sources.tsx` and `Dashboards.tsx` (the New dashboard in-flight flag, the source select of an empty dashboard, the suggestions), and its group 5 and its `source-screens` delta (Create dashboard on a source) are removed from it in favour of group 7 here. Groups 2 to 5 touch no file `review-fixes-2` touches, except the shared stylesheet `ui.css` (small, merge by hand). Each group is one pull request of about 1 500 lines or fewer, feature code plus small tests (a separate tester agent writes the black-box tests from the specs afterwards, as for the other changes); one commit per task group; no AI attribution; no real credential. The Figma file is read only; no screenshot of it is committed.

## 1. Spec

- [x] 1.1 This change (proposal, design with the gap table and the open questions, tasks, deltas)

## 2. Tokens, icons and measures (about 250 lines)

- [x] 2.1 **Not needed: the tokens landed in #296** (`page-title`, `heading`, `layout-max-page`, `layout-max-readable`, `size-dialog`, `size-dialog-form`, `border-width-emphasis` are in the export; no `pending-tokens.css`, no pinning test; `typography.css` gets the two classes). Original text: `packages/design-system/src/styles/pending-tokens.css`: `--typography-page-title-*` (24/32, weight 500, `-0.01em`) and `--typography-heading-*` (16/24, weight 500) with the interim comment; `typography.css` gets `.pl-t-page-title` and `.pl-t-heading`; the styles are copied by `scripts/copy-styles.mjs` like the others. **Pending the token export:** the test `pending-tokens.test.ts` fails when `typography.json` defines either name and names the file to delete
- [x] 2.2 `packages/design-system/src/styles/app-shell.css`: the named measures (the 1200 page, the 320 card minimum, the 16:10 thumbnail, the 200 source card minimum) with the comment; one use of `1200px` (a test searches for a second)
- [x] 2.3 `icons.tsx`: `PlusIcon`, `DatabaseIcon`, `LayoutGridIcon` (Lucide, the existing wrapper pattern, `aria-hidden`); the ellipsis, chevron-left, panel-left-close and sparkles exist
- [x] 2.4 `pnpm check` through `heavy.sh`

## 3. Design system: NavItem, AppNav, PageHeader, EmptyState (about 1 000 lines)

- [x] 3.1 `NavItem` (a link, 56 high, `body-strong`, `selected`, `aria-current`, an own line only with `indicator`), `AppNav` (a `banner` with `logo`, `links`, `actions` slots; one moving line over the items as `SectionNav` does, the reduced-motion fade; the measures of decisions 5 and 6), the account control's avatar (`AccountButton`: initial, chevron, `aria-label`, tooltip)
- [x] 3.2 `PageHeader` (`level` `top` or `nested`; `title`, `action`, `parent` (label and `href`), `menu` slot, `meta`; the `h1` is the title; `page-title`), `EmptyState` (`icon`, `heading`, `children`, `actions`; `heading` style)
- [x] 3.3 Stories in both themes for each state of each (`design-system-docs` fails without them), unit tests (width does not change between states; the line; the avatar's initial; the ⋯ only with a menu), `docs/design-system.md` entries
- [x] 3.4 `pnpm check`, `pnpm --filter @paneloom/storybook test` (axe) through `heavy.sh`

## 4. Design system: LayoutThumbnail, DashboardCard, SourceCard (about 1 300 lines)

- [x] 4.1 `layout-thumbnail.ts` (pure): the layout to cells, the scaling (the 12 columns, the rows scaled to 216 with a floor of three rows' worth, the 4 gap, the 11 inset, `Filter` skipped); unit tests of the five Figma examples (mixed, product, single, table, empty) as expected rectangles
- [x] 4.2 `LayoutThumbnail` redrawn: the four glyphs, the `empty` variant with its label; the old rectangle-and-icon drawing and its CSS deleted; the existing tests of the thumbnail updated
- [x] 4.3 `DashboardCard` (default, hover, focus, empty; slots for the menu; one stretched link; the lift; `focus-ring-canvas` on the thumbnail), `SourceCard` (the type tile map `csv`, `postgres`; default, hover, new; the meta lines as props; slots for the menu and the Create dashboard button)
- [x] 4.3a The wash of a new source moves from `.list-item--new` to `SourceCard` `new` (same keyframes, held then removed under reduced motion)
- [x] 4.4 Stories in both themes (the Figma's nine states of the two cards and the empty card), tests, `docs/design-system.md`
- [x] 4.5 `pnpm check`, Storybook axe through `heavy.sh`

## 5. Frontend: the shell, the page frame and the page header (about 900 lines; after 3)

- [x] 5.1 `App.tsx`, `topbar.tsx`: the bar is `AppNav` (the static P and "Paneloom" in `title`, the `NavItem`s, New dashboard, the theme toggle, the avatar account menu; the moving line and the narrow menu kept); `border-default`, `space-6` sides; `ui.css` loses `.topbar`, `.brand` and the nav rules that `AppNav` replaces
- [x] 5.2 `ui/index.tsx` `Screen` uses `PageHeader`: `title`, `actions` (top level), `back` as `{ label, href }`, `meta`, the menu slot; the `h1` focus after a navigation kept; the page frame of `app-shell` ("Page frame and grid") for the two list pages (a `width` prop of `Screen`), `space-7` above; Settings and View data keep their width
- [x] 5.3 The dashboard page (`Dashboard.tsx`, `dashboard-header.tsx`) and View data (`SourceOverview.tsx`) use the nested header (the chevron link, the ⋯ only when there are actions); the canvas has `space-6` around it
- [x] 5.4 Frontend tests updated or added (the bar's structure, the account button's name and tooltip, one line, the `h1` focus, the nested header's rows, Settings unchanged apart from the title style); `docs/ui.md`
- [x] 5.5 `pnpm check` through `heavy.sh`; a headless-browser look at 1440, 1024 and 320 in both themes

## 6. Frontend: the Dashboards page (about 800 lines; after 4 and 5; **after rf2**)

- [x] 6.1 `Dashboards.tsx`: the grid of `DashboardCard`s (the meta line, the empty card, the ⋯ menu of #291 in its slot, Rename in place in the name row), `.dcard` rules deleted from `ui.css`
- [x] 6.2 The empty page as `EmptyState` ("Build your first dashboard"; "Add your data" with no source; the viewer's version); the New dashboard button uses `review-fixes-2`'s in-flight flag, which is why this group waits for it
- [x] 6.3 Tests (the six states of the page, the meta line, the empty card, roles, the ⋯ is not inside the link, hover and focus classes); `docs/ui.md`, `CHANGELOG.md`
- [x] 6.4 `pnpm check` through `heavy.sh`

## 7. Frontend: the Sources page (about 1 300 lines; after 4 and 5; **after rf2**, with its group 5 and its `source-screens` delta removed)

- [x] 7.1 `Sources.tsx`: the grid of `SourceCard`s; the type map (`sourceTypes.ts`); the meta lines; "Used in <n> dashboards" from `GET /api/v1/dashboards` (`sourceId`), loaded with the sources; the card is one link, "View data of <name>"; focus and the wash on a new card; `.list-item` rules deleted
- [x] 7.2 The ⋯ menu (admin): Currency (a `Dialog`, the existing select and the one `PATCH`, "Save" and "Cancel"), Replace file, Delete source; the inline currency select of the row deleted
- [x] 7.3 "Add source" (a `Menu`: Upload CSV, Connect PostgreSQL) in the page header while there is a source; the empty page as `EmptyState` with the two buttons and the animated P above it
- [x] 7.4 "Create dashboard" on each card for an editor and an admin (the stored choice of the panel, then `#/dashboards/new`, the in-flight disabled state of `review-fixes-2`); no navigation after adding
- [x] 7.5 Tests (the card's two lines for a CSV and a database, the type map with one more entry, the menu per role, Currency save, cancel and failure, Add source, Create dashboard, no navigation after adding, the empty page per role, the count); `docs/ui.md`, `CHANGELOG.md`
- [x] 7.6 `pnpm check` through `heavy.sh`

## 8. Frontend: the Ask AI panel's states (about 500 lines; after 5; **after rf2**)

- [x] 8.1 `chat.css`, `Chat.tsx`: the header 48, the composer spacing, the placeholder and the box text, the two lines under the box, the unread dot's place
- [x] 8.2 `chat/panel.tsx`: the empty state (the heading, the one line, "Data source" and the select in the composer, the box, the note; the suggestions stay under the line); the source select is the form select as `review-fixes-2` leaves it
- [x] 8.3 Tests (the empty and conversation composers, the dot, the heading text); `docs/ui.md`
- [x] 8.4 `pnpm check` through `heavy.sh`

## 9. Release

- [x] 9.1 `docs/ui.md`, `docs/design-system.md`, `CHANGELOG.md` complete; the Storybook introduction lists the six components (checked: all six components are in `docs/design-system.md`, `docs/ui.md` and `CHANGELOG.md`; the Storybook introduction is the credit page and lists no components, and the sidebar has a story for each, so no gap)
- [x] 9.2 `pnpm check`, `pnpm build`, a headless-browser drive of Dashboards, Sources, the empty pages, the dashboard page with the panel in each state, in both themes at 1440, 1024, 640 and 320 px; no horizontal scroll at 320 (`pnpm check` and `pnpm build` pass; headless drive at 1440, 1024, 640 and 320 px in both themes: 68 checks pass, no horizontal scroll; the collapse step runs at 1440 and 1024 only, as the panel has no collapse button below that)
- [x] 9.3 (Closed by the owner on 2026-11-21 for archiving: the Designer's code-versus-Figma answers come as separate changes, tracked in issue #521.) Send the pull request's "code versus Figma" list and the answers to the open questions to the designer; apply her answers as small follow-ups, not as part of the groups above
