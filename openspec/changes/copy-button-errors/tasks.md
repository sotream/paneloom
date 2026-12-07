## 1. Spec

- [x] 1.1 This change: proposal, design, tasks, deltas (spec only)

## 2. Implementation

- [ ] 2.1 Design system: `CopyButton` shows "Couldn't copy" (`caption`, `status-error`) after a failed copy until the next click; `COPY_FAILED` takes the new value (curly apostrophe); `quietFailure` and `onFailed` props; a stories update (failure state, `quietFailure`) in both themes; the existing `inspector.test.tsx` text constant follows. `pnpm -r typecheck`.
- [ ] 2.1b Frontend: `frontend/src/copy.ts` says "Couldn’t copy" (was "Could not copy") for the dashboard menu items, with its comment and tests; `docs/ui.md` (the two places with the old text, including the CopyButton sentence) follows. `pnpm -r typecheck`.
- [ ] 2.2 Frontend: `share-dialog.tsx` uses `quietFailure` and `onFailed`; the block (sentence in `label` / `status-error`, read-only `TextField` "Dashboard link", text selected) between body and footer; it clears on a successful copy and on close; source dialog unchanged; a Dialog story for the Share failure state (Product / Share stays the home once `storybook-structure` lands; until then `Dialog`). `docs/design-system.md` and `CHANGELOG.md` follow. `pnpm -r typecheck`.

## 3. Tests (tester agent, from the specs only)

- [ ] 3.1 `CopyButton` unit checks: denied write, missing `navigator.clipboard`, `getText` rejecting with and without `loadFailed`, the text stays past 10 s and clears on the next click, "Copied" 2 s unchanged, `quietFailure` and `onFailed`, the old sentence nowhere; the menu items show "Couldn’t copy" and never "Could not copy".
- [ ] 3.2 Share in the browser (clipboard forced to reject): sentence, token colour (`status-error`) and text style (`label`), read-only field with the link selected, no text next to the button, a second failure keeps the block, a success removes it, source dialog has none, both themes, narrow viewport; the field cannot be edited and a screen reader name exists.
- [ ] 3.3 Run every backend `tester-` file that opens Share or Dialog UI (ALL backend `tester-*.integration.test.ts` files, not a subset), the design-system and frontend suites, the storybook tests, a11y (`pnpm --filter @paneloom/storybook a11y`) and the layout run (`pnpm --filter @paneloom/storybook layout`), with `A11Y_BROWSER` set. Every brief includes `pnpm -r typecheck` and a clean build (`pnpm -r build`) before any browser run so the served bundle is current; look for orphaned `cli.js serve` processes afterwards.
