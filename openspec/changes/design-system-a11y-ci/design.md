## Context

The design system has one Storybook story file per component (`packages/storybook/stories/`), themes through `data-theme` (`light`, `dark`, `side-by-side`), and a static build (`pnpm build-storybook`) that needs no network. CI uses no third-party action: tools run from digest-pinned container images and the repository is fetched with plain git.

## Decisions

1. **Tools.** `axe-core` and `@axe-core/playwright` (4.14.0, both MPL-2.0) and `playwright-core` (1.65.1, Apache-2.0), exact versions in `packages/storybook` devDependencies, so `pnpm audit` and Dependabot cover them. MPL-2.0 is file-level copyleft: it binds only changes to axe's own files. We use it unmodified, as a development dependency that is not in the app, the image or the published packages, so it places no obligation on Paneloom's Apache-2.0 code; its licence text stays in `node_modules` as installed. Playwright has no telemetry and `axe-core` makes no network request.
2. **No browser download.** `PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1` at install; the runner takes the browser from `A11Y_BROWSER` (a path). In CI the job runs in the Playwright image of the same version (`mcr.microsoft.com/playwright:v1.65.1-noble`, pinned by digest like the other images, the digest chosen in the implementation PR), which contains the browser. After install nothing needs the network: the runner serves `storybook-static` itself on `127.0.0.1` (a few lines of `node:http`, no server dependency) and the page loads only that origin; a request to any other origin aborts the story and fails the run.
3. **What is checked.** The runner reads `index.json` of the build, and for every entry of type `story` opens `iframe.html?id=<id>&viewMode=story&globals=theme:<light|dark>` (the side-by-side theme is not run: it is the two others at once). It waits for `#storybook-root` to have content and for fonts, sets `prefers-reduced-motion: reduce`, and runs axe with the tags `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa` and `wcag22aa` (axe 4.14 knows the WCAG 2.2 AA rule `target-size`). The `region` and `page-has-heading-one` rules are off: a story is a fragment of a page, not a page. One browser, sequential pages; the 100 or so stories in two themes take about two minutes.
4. **Allowlist.** `packages/storybook/a11y/allowlist.json`: `{ story, theme, rule, reason }` per known violation (a story id, `light` or `dark`, an axe rule id, a sentence that links to the open point in `docs/design-system.md`). A violation matches an entry on story, theme and rule (not on a CSS selector, which changes with the markup). The job fails for a violation without an entry and for an entry without a violation. The runner prints each failure with the story, theme, rule, impact, the failing selector and axe's help URL.
5. **Who decides what.** A contrast failure of a designer token pair is her decision: it is written as a line in "Open points for the designer" (the pair, the ratio, the story) and allowlisted with that reason; the implementation PR changes no token value. Any other violation (a missing name, a wrong role, a small target, a nested interactive) is a code defect and is fixed in the implementation PR, not allowlisted.
6. **Where it runs.** A `pnpm a11y` script builds Storybook and runs the runner (locally with `A11Y_BROWSER` set). The CI job `a11y` runs it; `scope` gets an `a11y` output that is true for changes under `packages/design-system/`, `packages/storybook/`, `packages/catalog/tokens/`, the root manifests and the workflow. It is not part of `pnpm check`, which stays free of a browser. The pure parts (matching violations against the allowlist, the failure report, the story list) are unit tested inside `pnpm check`.
7. **Docs.** `docs/ci-gates.md` gets the row; `docs/release-checklist.md` row becomes done in the implementation PR. The stale row "Figma-derived tokens and components published with the designer's consent" is corrected in this spec PR: the token export is in `packages/catalog/tokens/export/`; what is open is her consent.

## Risks / Trade-offs

- axe checks about a third of WCAG criteria; the row says "checked in CI", which this makes true for what a tool can check, and the checklist line says so.
- Hover-only and open-menu states are only checked where a story renders them; the runner does not hover. Out of scope and written in the docs.
- A new axe version can add rules: the version is pinned, a bump is a Dependabot pull request that shows its new findings.
- Image digest and a Playwright update move together with `playwright-core`; a test compares the version in the manifest with the image tag in the workflow.

## Open questions

- None for the owner. Whether the contrast pairs found are accepted is the designer's, through the open-points list.
