## 1. Package scaffold

- [x] 1.1 `packages/storybook`: `package.json` (private, `type: module`, exact pins from design.md, `workspace:*` on `@paneloom/design-system` and `@paneloom/catalog`, scripts `storybook`, `build-storybook`, `lint`, `typecheck`, `test`; no `build`), `tsconfig.json` extending `../../tsconfig.base.json`, `vitest.config.ts`
- [x] 1.2 Root scripts `storybook` and `build-storybook`; update `pnpm-lock.yaml`; run `pnpm licenses list` and report anything outside the allowed set
- [x] 1.3 Update `packages/backend/test/repo.test.ts`: eight packages and two new workspace edges

## 2. Config

- [x] 2.1 `.storybook/main.ts`: stories glob, framework `@storybook/react-vite`, `viteFinal` with the token plugin and the design-system aliases, telemetry, crash reports and update notices off
- [x] 2.2 `.storybook/preview.ts`: token CSS then `styles.css`, theme toolbar (light, dark, side by side), decorator setting `data-theme`, default from `prefers-color-scheme`
- [x] 2.3 Both scripts pass `--disable-telemetry` and set `STORYBOOK_DISABLE_TELEMETRY=1`; the dev server binds to `127.0.0.1` with `--no-open`

## 3. Stories (one file per export of `packages/design-system/src/index.ts`)

- [x] 3.1 `Button`
- [x] 3.2 `IconButton`
- [x] 3.3 `Tooltip`
- [x] 3.4 `ShowQuery`
- [x] 3.5 `WidgetShell` with `Hint`, `ProgressBar`, `Skeleton` and every `ShellState`
- [x] 3.6 `KpiCard` with each polarity
- [x] 3.7 `Delta`
- [x] 3.8 `Sparkline`
- [x] 3.9 `ThresholdMeter`
- [x] 3.10 The helpers `computeDelta`, `computeMeter` and `sparklineGeometry` appear through the stories above and get no story of their own

## 4. Tests

- [x] 4.1 Every exported component has a story file; a new export without one fails
- [x] 4.2 Story files and `.storybook/` use only token variables (no colour literals, no `font-family`, no `http` URL)
- [x] 4.3 Telemetry settings present in the config and in both scripts
- [x] 4.4 No package depends on `@paneloom/storybook`; the Dockerfile does not name it; the frontend and design-system manifests have no Storybook dependency

## 5. Docs

- [x] 5.1 `docs/design-system.md`: a "Storybook" section (commands, themes, offline, telemetry, where the stories live)
- [x] 5.2 `CHANGELOG.md` entry; `docs/spec.md` progress line for the Storybook intro
- [x] 5.3 `packages/backend/test/docs.test.ts` still passes

## 6. Closing

- [x] 6.1 `pnpm build-storybook` succeeds locally with the network off, and the dev server shows both themes
- [x] 6.2 `pnpm check` passes
