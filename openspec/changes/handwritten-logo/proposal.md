## Why

The designer's new logo is final (issue #1075, https://github.com/sotream/paneloom/issues/1075): a handwritten wordmark and mark. The app, the favicon, Storybook and the README still show the Geist P (`#D4401A`, six shapes, the animated P). The logo swap blocks publication, and a README that kept the old animated P would show a brand the app no longer has.

## What Changes

- `Logo` (design system): `type="full"` has the viewBox `0 0 104 28`, the word as one `currentColor` path and two `#FA6006` tips; `type="mark"` has `0 0 27 28` and one `#FA6006` path. Orange is `#FA6006` in both themes, not a token.
- The wrapper of the logo in the top bar and in the compact sign-in card sets `icon-muted` (was `text-default`). The top bar draws it 28 px high (was 20).
- Favicon: the mark alone, orange, one file; the `.ink` light/dark rule goes.
- README: the `<picture>` shows the static wordmark (`docs/images/paneloom-light.svg` and `-dark.svg`, `width="208"`). The two animated P files and their requirement are retired until a new animation (a separate issue, after the repository is public).
- The old `paneloom-p.svg`, `paneloom-p-light.svg` and `-dark.svg` and their SHA-256 pins are removed.
- Storybook `Logo` story and the Introduction page show the new logo.
- Not in this change: the new animation, the sign-in page layout, anything outside the repository.

## Impact

- Specs: `sign-in-page` ("The Logo", "The compact view"), `animated-logo` ("The README picture", "Where it must not be"; "The logo assets" and "The static P and the favicon" removed; a new "The wordmark files and the favicon").
- Code: `packages/design-system/src/Logo.tsx`, `AppNav.tsx` and its stories, `packages/frontend/src/App.tsx`, `ui/ui.css`, `screens/sign-in/*`, `public/favicon.svg`, `README.md`, `docs/images/`, `docs/ui.md`, `CHANGELOG.md`, Storybook.
- Tests that pin the old contract change on purpose (listed in `tasks.md`).
