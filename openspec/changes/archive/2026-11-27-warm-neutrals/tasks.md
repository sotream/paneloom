The implementation starts only after the owner approves this change. One pull request.

## 1. Tokens
- [x] 1.1 Replace `color.light.json` and `data.light.json` under `packages/catalog/tokens/export/` with the designer's files (the corrected `data.light.json` with `series-other`); check `git diff --stat` shows no dark or other token file.
- [x] 1.2 Run `pnpm --filter @paneloom/catalog build:tokens`; commit the generated output the repo commits; confirm `--color-accent-illustration` is present and the 16 values changed.
- [x] 1.3 Update `tokens/export/README.md` only if it states the export date.

## 2. Hard-coded values
- [x] 2.1 Search app code, catalog, Storybook, tests, inline SVGs and CSS for the old hex list and `rgba(103,100,92,…)`; record every hit with file and line.
- [x] 2.2 Replace only unambiguous token-as-literal hits; list all others for the PR description.

## 3. Tests
- [x] 3.1 Add the contrast, dark-unchanged and unused-token checks of the spec; update any visual snapshots and say so in the PR.
- [x] 3.2 Run the catalog, design-system and Storybook accessibility checks in both themes.

## 4. Pull request
- [x] 4.1 One commit, no AI attribution; PR to `main`, label `design-system`, title "Tokens: warm neutrals in the light theme (+ accent-illustration)", description per `proposal.md` plus the remaining-hits list.
