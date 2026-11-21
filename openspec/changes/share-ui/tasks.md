Spec first; the code follows in its own pull requests, one commit per task group, squash merged. The Designer's open texts (proposal, open points 2 to 6 and 10 to 15) do not block group 2; open point 1 (`self` row) waits for the owner and blocks only 3.6. This change carries `per-resource-access` 3.3 to 3.5: tick them there when group 3 lands. No backend change. Node: `export PATH="$HOME/.nvm/versions/node/v26.13.1/bin:$PATH"`.

## 1. Spec

- [ ] 1.1 This change: proposal, design, tasks, the deltas of `access-screens`, `dialog-notice`, `form-components`, `app-navigation` and `source-screens` (spec only)

## 2. Design system

- [ ] 2.1 Icons: `SearchIcon`, `UserIcon`, `UsersIcon`, `KeyRoundIcon`, `LockIcon`, `CopyIcon` in `icons.tsx`, exported from `index.ts`
- [ ] 2.2 `Radio` and `RadioOption` (native radio, states, `aria-describedby`), stylesheet with the named 16 px and 6 px
- [ ] 2.3 `Combobox` and `ComboboxMenu` (ARIA combobox, listbox in the top layer, keys, Escape before the dialog); `MenuSection` and `MenuMessage` (`loading` with `LoaderCircleIcon` in a `status` region)
- [ ] 2.4 `GrantRow` (`owner`, `grant`, `self`; kind icons; caption; native level select with "Can manage" titled "Can edit and share"; "Remove <name>"; `busy`)
- [ ] 2.5 `Dialog` `type="share"`: 480 px, `role="dialog"`, scrim and Escape close, initial focus on the checked radio; the width, role, focus and Escape tests of "The five types" and "Dialog shell" for seven types
- [ ] 2.6 Tests in `design-system/test` for every scenario of the new requirements that needs no app; colour-literal test over the new stylesheets
- [ ] 2.7 Storybook: every new component in its states and the `share` dialog in the states of the screens frame (restricted, open, source is restricted, picking a person, change failed, role limits, level menu, source access), light and dark; `storybook.test.ts`, the a11y job and the layout check (four widths, both themes) green
- [ ] 2.8 `docs/design-system.md`, `CHANGELOG.md`

## 3. Frontend

- [ ] 3.1 `types.ts`: `Grant.effectiveLevel`, `Grant.limit`, `GrantList.owner`, `Person.role`; the caption function of "Role captions" with a unit test per table row
- [ ] 3.2 The Share dialog (`screens/share-dialog.tsx`): load, mode, owner and grant rows, level change, Remove, Copy link, the open mode, the restricted-source state from the source list and from `409 source_restricted`, the failed-change `Notice` by answer, `404` closes it and shows the not-found screen
- [ ] 3.3 The picker: debounced `GET /people`, cancelling the previous request, sections, "Add group", trimming, the 100-character and control-character rule, adding at the chosen level
- [ ] 3.4 `dashboard-header.tsx`: the menu order, Share… (person's session, `manage`), Email report… and Delete below `edit`, the view-only meta; `Dashboards.tsx`: `restricted` on `DashboardCard`
- [ ] 3.5 The source access dialog and Access… on the source card (admin, person's session); the restrict confirmation from `409 dashboards_open` and the retry with `restrictDashboards: true`
- [ ] 3.6 BLOCKED (open point 1, owner): the `self` row once the API says which grant is the caller's
- [ ] 3.7 Component tests for the scenarios of `access-screens`, `app-navigation` and `source-screens` in this change; `docs/ui.md`, `CHANGELOG.md`

## 4. Tester

- [ ] 4.1 Black-box tests from the specs of this change only (not the code), each area its own file, a found bug as `it.fails("BUG: ...")`: the Share dialog by mode, captions per `limit`, the picker (debounce, sections, Add group, trimming), failures by answer, the restricted source, the source dialog and the restrict confirmation (plural, singular, no jobs, Cancel), the menus by role and level and session kind, the restricted card meta, the view-only page, lost access; browser suites run with `A11Y_BROWSER` set (they skip silently without it); stop services, bind `127.0.0.1`, and check `ps` for an orphan `cli.js serve` under the worktree before reporting

## 5. Checks

- [ ] 5.1 `openspec validate share-ui --strict` with no `[ERROR]`
- [ ] 5.2 `pnpm check`; the design-system a11y job (`pnpm --filter @paneloom/storybook a11y` with `A11Y_BROWSER`) and the layout check
- [ ] 5.3 A hand check in both themes at 375 px and at desktop width: keyboard only through the Share dialog (radios, combobox, menu, selects, Remove, Copy link, Done) and VoiceOver on the combobox and the captions
