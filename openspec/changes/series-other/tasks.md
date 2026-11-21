## 1. Token

- [ ] 1.1 Add `series-other` to `packages/catalog/tokens/export/data.light.json` (`#84817a`) and `data.dark.json` (`#767470`) in the format of `series-context` (`$type` color, `com.figma.codeSyntax` WEB `var(--data-series-other)`), with a `$description`: opaque Other bar colour, at least 3:1 on `surface-default` and `surface-sunken`.
- [ ] 1.2 Check the generated CSS has `--data-series-other` in light and dark (the catalog generates it from the exports; no hand-written variable).

## 2. Bar

- [ ] 2.1 `packages/design-system/src/styles/bar-chart.css`: `.pl-bar-row--other .pl-bar-row__bar { background: var(--data-series-other); }`. Rest and hover use the same token. `series-context` is not touched.
- [ ] 2.2 `packages/design-system/test/helpers.ts`: add `series-other` to the test token set.

## 3. Docs

- [ ] 3.1 `docs/design-system.md` (BarChart paragraph and token table if it lists data tokens): `other` row uses `data-series-other`.
- [ ] 3.2 `CHANGELOG.md`: Changed, the Other bar is `series-other` (3:1).

## 4. Tests

- [ ] 4.1 Unit test (`packages/design-system/test/bar-chart.test.tsx`, replacing the `series-context` expectation): the Other bar rule contains `var(--data-series-other)`.
- [ ] 4.2 Contrast test in the catalog tests: `series-other` against `surface-default` and `surface-sunken` is at least 3:1 in light and in dark, read from the exports.
- [ ] 4.3 `packages/storybook/test/tester-storybook-checks.test.ts` lists `data-series-context` for the Other row; update it to `data-series-other`.
- [ ] 4.4 Storybook: look at the Other row at rest and on hover, light and dark.

## 5. After merge

- [ ] 5.1 Tick task 8.1 of `alerts-review-448` (item 14), pointing to this change.
