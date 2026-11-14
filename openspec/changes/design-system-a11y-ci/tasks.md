## 1. Runner

- [ ] 1.1 Pinned `axe-core`, `@axe-core/playwright`, `playwright-core` in `packages/storybook`; the runner (static server on 127.0.0.1, story list from `index.json`, two themes, off-origin requests fail); `pnpm a11y`
- [ ] 1.2 Pure matching and report with unit tests; the allowlist file; a test that the Playwright version matches the workflow's image tag

## 2. CI

- [ ] 2.1 Job `a11y` in the pinned Playwright image (digest); `scope` output `a11y`; `docs/ci-gates.md` row

## 3. Findings

- [ ] 3.1 Fix every non-colour violation; list each contrast pair under "Open points for the designer" and allowlist it; `docs/design-system.md`, `docs/release-checklist.md` (the a11y row done), `CHANGELOG.md`
