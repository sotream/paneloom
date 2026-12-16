## 1. Implementation

- [ ] 1.1 `packages/frontend/src/screens/sign-in/sign-in.css`: the canvas logo (`.signin-logo`) takes `color: var(--color-icon-muted)` instead of `--color-text-default`; the compact `.signin-block .signin-logo-img` height is 28 px (`calc(var(--space-6) + var(--space-1))`, as the canvas logo) instead of `var(--space-5)`.
- [ ] 1.2 `packages/storybook/stories/Logo.stories.tsx`: the doc comment no longer says the card passes 20 px; the rule is 28 px everywhere.
- [ ] 1.3 Check the compact card at 839, 390 and 320 px: no horizontal scroll, the block distances are unchanged.

## 2. Tests

The implementer may edit only the assertions named here (the old value to the new one); no other test changes.

- [ ] 2.1 `packages/backend/test/tester-handwritten-logo.integration.test.ts`: the compact test (about lines 421-455) filters the logo at 20 px (`Math.abs(x.h - 20) < 1`) and is titled "Logo 20 px high": change to 28 px. Check that the filter still finds exactly one logo in the card (the canvas logo is not drawn in the compact view). Add the 840 px canvas logo: 28 px high, word `icon-muted` (`#B9B6AE`) in both schemes.
- [ ] 2.2 `packages/backend/test/tester-sign-in-page.integration.test.ts`: about line 300-301, "the Logo 20 high" and `expect(m.logo!.h).toBeCloseTo(20, 0)` change to 28; check the neighbouring distances (12 px under the logo, 32 px to the form) still hold.
- [ ] 2.3 `packages/frontend/test/static-logo.test.tsx`: the test "the top bar and the compact sign-in card set icon-muted" (lines 37-40) also pins `.signin-logo` to `--color-icon-muted` (there is no `text-default` pin on the canvas logo today; the css is the only place that sets it).
- [ ] 2.4 `packages/frontend/test/sign-in-page.test.tsx` and `packages/backend/test/tester-sign-in-page.integration.test.ts`: search for any other assertion that the canvas logo is `text-default` or the card logo 20 px (none found by grep at spec time); change if present.
- [ ] 2.5 Run the touched tests, `pnpm -r typecheck`, and the tester browser suites with `A11Y_BROWSER`.
