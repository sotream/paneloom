Spec first; the code follows in its own pull requests, one commit per task group, squash merged. The Designer answered the open points on issue #586 (proposal, "Decided by the Designer"). Group 2 (backend) goes first or in parallel with group 3; 3.6 needs it. This change carries `per-resource-access` 3.3 to 3.5: tick them there when group 3 lands. No backend change. Node: `export PATH="$HOME/.nvm/versions/node/v26.13.1/bin:$PATH"`.

## 1. Spec

- [x] 1.1 This change: proposal, design, tasks, the deltas of `access-screens`, `dialog-notice`, `form-components`, `app-navigation` and `source-screens` (spec only) (Ticked at archive: spec #585.)

## 2. Backend (`self` in the grants answers)

- [x] 2.1 `packages/backend/src/api/grants-routes.ts`: `self: true` on each grant of `GET /dashboards/:id/grants` and `GET /sources/:id/grants` that is the caller's (user id, token id, or a group in the request's `groups`) and on `owner` when the caller is the owner; the key absent otherwise; never in the `POST` answer; `self` in a `POST` body is `400`
- [x] 2.2 `openapi.ts` and the contract tests (`api-contract`): `self` on the grant and `owner` shapes, optional, `true` only
- [x] 2.3 `docs/api.md` (the grants row), `CHANGELOG.md`
- [x] 2.4 Integration tests: the scenarios of the `resource-access` delta (own user grant, own group grant, nobody else's, a token caller, the owner, read-only), and that the answer holds no id it did not hold before

## 2b. Design system

- [x] 2b.1 Icons: `SearchIcon`, `UserIcon`, `UsersIcon`, `KeyRoundIcon`, `LockIcon`, `CopyIcon` in `icons.tsx`, exported from `index.ts`
- [x] 2b.2 `Radio` and `RadioOption` (native radio, states, `aria-describedby`), stylesheet with the named 16 px and 6 px
- [x] 2b.3 `Combobox` and `ComboboxMenu` (ARIA combobox, listbox in the top layer, keys, Escape before the dialog); `MenuSection` and `MenuMessage` (`loading` with `LoaderCircleIcon` in a `status` region)
- [x] 2b.4 `LevelSelect` (button, listbox with the check mark, the "Can edit and share" tooltip, the ARIA listbox keys) and `GrantRow` (`owner`, `grant`, `self`; kind icons; caption; `LevelSelect`; "Remove <name>"; `busy`)
- [x] 2b.5 `Dialog` `type="share"`: 480 px, `role="dialog"`, scrim and Escape close, initial focus on the checked radio; the width, role, focus and Escape tests of "The five types" and "Dialog shell" for seven types
- [x] 2b.6 Tests in `design-system/test` for every scenario of the new requirements that needs no app; colour-literal test over the new stylesheets
- [x] 2b.7 Storybook: every new component in its states and the `share` dialog in the states of the screens frame (restricted, open, source is restricted, picking a person, change failed, role limits, level menu, source access), light and dark; `storybook.test.ts`, the a11y job and the layout check (four widths, both themes) green
- [x] 2b.8 `docs/design-system.md`, `CHANGELOG.md`

## 3. Frontend

- [x] 3.1 `types.ts`: `Grant.effectiveLevel`, `Grant.limit`, `Grant.self`, `GrantList.owner` (with `self`), `Person.role`; the caption function of "Role captions" with a unit test per table row
- [x] 3.2 The Share dialog (`screens/share-dialog.tsx`): load, mode, owner and grant rows, level change, Remove, Copy link, the open mode, the restricted-source state from the source list and from `409 source_restricted`, the failed-change `Notice` by answer, `404` closes it and shows the not-found screen
- [x] 3.3 The picker: debounced `GET /people`, cancelling the previous request, sections, "Add group", trimming, the 100-character and control-character rule, adding at the chosen level
- [x] 3.4 `dashboard-header.tsx`: the menu order, Share… (person's session, `manage`), Email report… and Delete below `edit`, the view-only meta; `Dashboards.tsx`: `restricted` on `DashboardCard`
- [x] 3.5 The source access dialog and Access… on the source card (admin, person's session); the restrict confirmation from `409 dashboards_open` and the retry with `restrictDashboards: true`
- [x] 3.6 The `self` row from `self: true` (after 2.1): level as text, no Remove; the owner row unchanged
- [x] 3.7 Component tests for the scenarios of `access-screens`, `app-navigation` and `source-screens` in this change; `docs/ui.md`, `CHANGELOG.md`

## 4. Tester

- [x] 4.1 Black-box tests from the specs of this change only (not the code), each area its own file, a found bug as `it.fails("BUG: ...")`: the Share dialog by mode, captions per `limit`, the `self` row, `LevelSelect` by keyboard and pointer, the picker (debounce, sections, Add group, trimming), failures by answer, the restricted source, the source dialog and the restrict confirmation (plural, singular, no jobs, Cancel), the menus by role and level and session kind, the restricted card meta, the view-only page, lost access; browser suites run with `A11Y_BROWSER` set (they skip silently without it); stop services, bind `127.0.0.1`, and check `ps` for an orphan `cli.js serve` under the worktree before reporting (Ticked at archive: tester #663, 104/104 on #664.)

## 5. Checks

- [x] 5.1 `openspec validate share-ui --strict` with no `[ERROR]` (Ticked at archive: 0 ERROR, #730.)
- [x] 5.2 `pnpm check`; the design-system a11y job (`pnpm --filter @paneloom/storybook a11y` with `A11Y_BROWSER`) and the layout check
- [x] 5.3 A hand check in both themes at 375 px and at desktop width: keyboard only through the Share dialog (radios, combobox, menu, selects, Remove, Copy link, Done) and VoiceOver on the combobox and the captions (Closed at archive as optional by the owner, 2026-11-26: automated axe, layout and keyboard browser suites cover it — #663, #664.)
