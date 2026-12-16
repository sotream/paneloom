Spec first. The owner approves this change before any code. One commit, one pull request, squash merged.

Rules for every group:
- No AI attribution in a commit or a pull request.
- No real credential; test values only. Never read `.env` files.
- No billed model run. Offline tests use a throwaway local PostgreSQL bound to 127.0.0.1.
- Stop every service you started, and check `ps` for an orphan `cli.js serve` under your worktree before you report.
- Prefix runs with `export PATH="$HOME/.nvm/versions/node/v26.13.1/bin:$PATH"`; run `pnpm -r typecheck` before the pull request.

## 1. Backend

- [ ] 1.1 `packages/backend/src/api/sources.ts` (`PATCH`): accept `name` and `currency` (at least one; `bodyObject` with both keys optional), validate `name` with `textField(body, "name", 1, 80, issues)`, update `sources.name` and `currency` in one transaction, return the updated view; keep `signalCache.drop` for currency; log the name change as the currency change is logged.
- [ ] 1.2 Same place: when the name changed, `insertAudit(c, { kind: "settings", status: "ok", durationMs: 0, sourceId, dashboardId: null, text: \`Renamed source ${old} to ${new}\`, ... })` in the same transaction; no entry for an unchanged name or a currency-only call. Write no dashboard version.
- [ ] 1.3 Tests: `packages/backend/test/source-currency.integration.test.ts` (extend) and a new `source-rename.integration.test.ts`: rename answers `200` with the same key; `""`, 81 characters, a newline, a number are `400` at `/name`; `{}` is `400`; name and currency together; a duplicate name is `200`; the same name writes no audit entry; editor `403`; unknown id `404`; one `settings` entry with the text, `sourceId` and no dashboard; older entries unchanged; no new dashboard version for a used source; the old scenario "The key never changes" now expects `{ name }` to be `200` and `{ key }` `400` (update `sources-api` tests that pinned `{ name }` as `400`, on purpose). Update `roles` and `grants` tables only if a test shows a gap (`PATCH /api/v1/sources/:id` is already `admin`).

## 2. Design system

- [ ] 2.1 `packages/design-system/src/SourceCard.tsx`: a `renaming?: ReactNode` prop, as `DashboardCard` has: when set it takes the place of the name link; the card carries a modifier class while renaming so that `.pl-scard__menu` stays visible.
- [ ] 2.2 `packages/design-system/src/styles/cards.css`: the menu button is visible while the card has the modifier (as on hover and `:focus-within`); the input style is the one of `.title-input--card` (`size-control-s`, `space-2`, `border-control`, `radius-control`, `surface-default`, `title` style, `focus-ring-surface`) — reuse it, do not copy it.
- [ ] 2.3 Tests in `packages/design-system/test/` (the `SourceCard` test): with `renaming` the link is replaced by the node and the modifier class is present; without it nothing changes. Storybook `packages/storybook/stories/SourceCard.stories.tsx`: add `Renaming` for csv and postgres, light and dark.

## 3. Frontend

- [ ] 3.1 `packages/frontend/src/api.ts`: `renameSource(id, name)` (`PATCH /api/v1/sources/:id` with `{ name }`), next to `setSourceCurrency`.
- [ ] 3.2 `packages/frontend/src/messages.ts`: `RENAME_ITEM = "Rename"`, `RENAME_FAILED = "The name could not be saved. It is unchanged."`, the input's label "Source name".
- [ ] 3.3 `packages/frontend/src/screens/Sources.tsx`: "Rename" first in the ⋯ menu (before `CURRENCY_ITEM`); a `SourceRename` input modelled on `CardRename` in `screens/Dashboards.tsx` (select on open, Enter and blur save once, Escape cancels, IME guard, empty or unchanged saves nothing, focus back to the name link, disabled while saving, `maxLength` 80); on failure keep the old name and show the error Notice; update the list state with the answer. Consider moving `CardRename` to a shared component instead of copying it. `ui/ui.css`: reuse `title-input--card`.
- [ ] 3.4 Check that the new name shows without a reload in: the Dashboards meta line and Source filter, the Ask AI source select, and Copy for AI (re-read `GET /api/v1/sources` where a screen caches it).
- [ ] 3.5 Tests: `packages/frontend/test/sources.test.tsx` (menu order for CSV, PostgreSQL and token mode now starts with Rename; Enter saves one `PATCH` with `{ name }`; blur saves once; Escape cancels with no request; empty, spaces and unchanged send nothing; failure keeps the old name and shows the Notice; focus returns to the name link; the ⋯ stays visible while the input is focused; a non-admin has no Rename) and a rename-then-navigate test for the other screens that show the name. Update `currency.test.tsx`, `replace-file.test.tsx` and `source-access.test.tsx` where they pin the menu order. Run the tester browser suites with `A11Y_BROWSER` for the Sources page (they skip silently otherwise).
