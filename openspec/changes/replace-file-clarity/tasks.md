## 1. This change

- [ ] 1.1 Proposal, design, delta specs (spec only; owner approval before any code)

## 2. Implementation

Every brief: `pnpm -r typecheck`; a clean build (`pnpm -r build`) before any browser run; Node 26 PATH; look for orphaned `cli.js serve` processes after the run; no write path to a source.

- [x] 2.1 Backend `api/replace.ts`, `csv-replace.ts`: `type` on preview widgets; `dashboards` (only those with affected widgets) in the `200` of `PUT`, read in the swap transaction; OpenAPI; unit and integration tests extended (the answers in `source-replace.integration.test.ts`)
- [x] 2.2 Backend `api/execute-widget.ts`: on `query_rejected` re-validate the widget against the source's columns and add `problem`, `column`, `received`, `allowed` (no cell, no value); OpenAPI; tests
- [x] 2.3 Backend `api/dashboards.ts`: `brokenWidgets` on list rows of level `edit` or `manage`, computed from the current version and the stored columns (CSV only); tests (fixed, viewer, slow does not count, unreadable document)
- [ ] 2.4 Frontend `ReplaceFile.tsx`, `replace-model.ts`, `messages.ts`: step 1 text and disabled button, step 2 ("yes/no value" wording, file line, keep-working sentences, warning Notice, rows with type icon and reason, deletion line, "Choose another file", danger "Replace file anyway", "Replacing…", the 100 cap, scroll past 240 px, 480 px); remove the dashboards list and the old long sentence
- [ ] 2.5 Frontend `Sources.tsx` and the app shell: the result Notice (success / warning with links, no close button), warning state above the screen and success state local to the screen, placement in the "Add source" row at 720 px max and under it on a narrow window
- [ ] 2.6 Frontend router and canvas: `?widget=` scroll and `peek`, dropped after use; the "This column is missing" / "This column changed" states, "Edit widget" (opens Edit), no action for a viewer, "in the source" for a non-CSV source; the general state untouched for other errors
- [ ] 2.7 Design system and Dashboards page: `DashboardCard` prop `needsEditing`, the marker line, Storybook story, `needsEditing` from `brokenWidgets`
- [ ] 2.8 `docs/api.md`, `docs/ui.md`, `CHANGELOG.md`; `pnpm check`

## 3. Tests (tester agent, from the specs only)

Every brief: `pnpm -r typecheck`; a clean build before browser runs; run ALL backend `tester-*.integration.test.ts` files (not only the new one) and the frontend suites with `A11Y_BROWSER` set, which skip silently without it; look for orphaned `cli.js serve` processes.

- [ ] 3.1 API: preview widget `type`; `PUT` `dashboards` for 0, 1 and several broken dashboards and equal to `widgetsAffected`; run `422` with `problem` (missing, type changed, another rejection with none), no cell in the body; `brokenWidgets` for editor, viewer, after a fix, a slow widget, a CSV and a PostgreSQL source
- [ ] 3.2 Step 1 and step 2: every string of the specs verbatim, the three keep-working sentences, thousands grouping, "(now …)" only where a number changes, the warning variant with reasons and icons, the danger button and focus on Cancel, "Choose another file", "Replacing…", the 100 cap, the failure paths unchanged, 360 and 1280 px, both themes, a11y
- [ ] 3.3 The result Notice: both variants, links with `?widget=`, no close button, the success Notice gone after leaving the page, the warning Notice kept after a visit to a dashboard and gone after reload, narrow layout
- [ ] 3.4 The link: scroll, 1 s peek, not selected, the address cleaned, an unknown widget ignored
- [ ] 3.5 The broken widget: both titles and texts, no code line, "Edit widget" opens Edit, viewer sees no action, other rejections unchanged
- [ ] 3.6 The card marker: 1 and 2, absent for a viewer and at 0, goes away after the fix, order with the match line
