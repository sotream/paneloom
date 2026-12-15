Spec first. The owner approves this change before any code. One commit, one pull request, squash merged.

Rules for every group:
- No AI attribution in a commit or a pull request.
- No real credential; test values only. Never read `.env` files.
- No billed model run. Offline tests use a throwaway local PostgreSQL bound to 127.0.0.1.
- Stop every service you started, and check `ps` for an orphan `cli.js serve` under your worktree before you report.
- Prefix runs with `export PATH="$HOME/.nvm/versions/node/v26.13.1/bin:$PATH"`.

The SVG sources are the designer's exported SVGs from #1075, given to the implementer at a local path. Commit the three files byte for byte; the word and the mark paths are copied into `Logo.tsx`.

## 1. Design system

- [x] 1.1 `packages/design-system/src/Logo.tsx`: new paths and viewBoxes (`0 0 104 28`, `0 0 27 28`); word `fill="currentColor"`, tips and mark `#FA6006` (`const ORANGE`); drop the six-shape mark and the `scale` group; update the doc comment; keep `role="img"`, `aria-label`, no `id`/`style`.
- [x] 1.2 `packages/design-system/test/logo.test.tsx`: pin the new contract on purpose: fills `currentColor` and `#FA6006` (was `#D4401A`), the mark is one `path` (was six shapes), the `full` viewBox is `0 0 104 28`, the mark's is `0 0 27 28`.
- [x] 1.3 `AppNav.tsx` doc comment (brand text), `AppNav` story and the `Logo` story: the wrapper sets `icon-muted`; the `Logo` story shows `full` and `mark` at 28 px in light and dark and says the word is `currentColor` and the orange is `#FA6006`, not a token.
- [x] 1.4 Storybook Introduction page: check the rendered page; if it shows the old mark, replace it with `Logo`.

## 2. Frontend, favicon, README, docs

- [x] 2.1 `packages/frontend/src/ui/ui.css` `.brand-logo`: `color: var(--color-icon-muted)`, svg height `calc(var(--space-6) + var(--space-1))` (28 px). `screens/sign-in/sign-in.css` `.signin-block`: the compact card's logo colour `icon-muted` (height stays 20 px); the canvas logo stays `text-default`.
- [x] 2.2 `packages/frontend/public/favicon.svg`: replace with the designer's `favicon.svg` (mark only, orange, no `<style>`).
- [x] 2.3 `docs/images/paneloom-light.svg` and `paneloom-dark.svg`: add the designer's files; delete `docs/images/paneloom-p-animated-light.svg`, `-animated-dark.svg`, `paneloom-p-light.svg`, `paneloom-p-dark.svg` and `packages/frontend/src/assets/logo/paneloom-p.svg` (nothing in `src` imports it; search first and report if something does).
- [x] 2.4 `README.md`: the `<picture>` under `# Paneloom` shows `paneloom-dark.svg` in the dark `<source>` and `paneloom-light.svg` in the `<img>`, `alt="Paneloom"`, `width="208"`.
- [x] 2.5 `docs/ui.md` "The logo" and `CHANGELOG.md`: describe the new logo, the favicon and the retired animation (no old hashes).
- [x] 2.6 Tests that pinned the old contract, changed on purpose: `packages/frontend/test/static-logo.test.tsx` (new SHA-256 pins of the three files, `#FA6006` assertion, the favicon has no `<style>`, `prefers-color-scheme` or `.ink`, the top bar wrapper computes `icon-muted`), `paneloom-logo.test.tsx` (README picture for the static wordmark; animated files and hash tests removed; keep the "no `#paneloom-p`" checks), `build.test.ts`, `sources.test.tsx`, and the backend tester tests that name the old files (`tester-texts-favicon`, `tester-empty-state-illustrations`, `tester-app-shell-pages`, `tester-designer-review-5-ui`, `tester-sign-in-page`, `tester-app-shell-figma-fixes` and `packages/storybook/test/tester-app-shell-figma-fixes.test.ts`): update only the file names, hashes and colours; do not weaken any other assertion.

## 3. Checks

- [x] 3.1 `pnpm -r typecheck`, `pnpm lint`, unit tests of `design-system` and `frontend`.
- [x] 3.2 Storybook: build, the vitest run of the stories and the layout tests (`A11Y_BROWSER` set so the browser suites do not skip).
- [x] 3.3 Real browser check: the top bar logo at 28 px in light and dark (word `#514741` / `#B9B6AE`, tips `#FA6006`, no clipping, no layout jump), the compact sign-in card, and the favicon at 16 and 32 px in a real browser tab, light and dark browser. Attach screenshots to the pull request.
- [x] 3.4 Search the repository for `D4401A`, `paneloom-p-animated`, `paneloom-p-light`, `paneloom-p-dark`, `paneloom-p.svg` and `.ink`; the only hits left are in `CHANGELOG.md` history, archived changes and the README status badge (`d4401a`, outside this issue).

## 4. Tester and cleanup

- [ ] 4.1 Black-box tester (spec-only, writes tests from the scenarios of this change): `Logo` viewBoxes and fills, the colours in both themes, the favicon in both schemes, the README picture and file sizes, no animated files, the `/favicon.svg` served by the static server.
- [ ] 4.2 Remove the worktree and branch after the merge.
