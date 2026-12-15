## Context

Source: the designer's issue #1075 (https://github.com/sotream/paneloom/issues/1075), "Logo: replace the Geist P with the handwritten wordmark and mark (app, favicon, README, Storybook)". The new logo is final in Figma (PTD-Components, `Logo`, `type=full` and `type=mark`); exported SVGs are attached to the issue: `paneloom-wordmark.svg`, `paneloom-mark.svg`, `paneloom-light.svg`, `paneloom-dark.svg`, `favicon.svg`.

## Decisions

Copied from the issue.

**Decision**

- `Logo` in the design system draws the new files. `type="full"`: viewBox `0 0 104 28`, the word is one path with `fill="currentColor"`, the two tips are `#FA6006`. `type="mark"`: viewBox `0 0 27 28`, one path, `#FA6006`. Height comes from the caller as now; AppNav uses 28 px (width follows, about 104).
- The word takes its colour from the page: the logo's wrapper in AppNav and the sign-in card sets the `icon-muted` token (the same colour as an unselected nav item), not `text-default`. On light it is `#514741`, on dark `#B9B6AE`.
- The orange is `#FA6006` in both themes and is not a token (brand colour, same rule as the old `#D4401A`). The earlier note said `#FA6105`; that was a rounding slip, the Figma value is 250, 96, 6.
- Favicon: the mark alone, orange, one file. It has no theme-dependent part, so the `.ink` light/dark rule goes.
- README: the `<picture>` under `# Paneloom` shows the static wordmark (`docs/images/paneloom-light.svg` for light, `paneloom-dark.svg` for dark, `width="208"`) instead of the animated P. The two animated P files and their spec requirement are retired until there is a new animation (separate issue, after the repository is public).

**Why**

- One logo everywhere. If the README keeps the old animated P, the first thing a visitor sees is a brand the app no longer has.
- `currentColor` for the word lets one component serve both themes; the tips and the mark stay orange without a theme switch.
- The animation is a nice-to-have; the logo swap blocks publication.

**Rejected**

- Keep the animated P in the README until the new animation is drawn: the public first impression would show the old brand, and the animation has no date.
- A fixed dark colour for the word in both themes: unreadable on the dark theme.
- `text-default` for the word: too heavy for a handwritten line; it also reads as a heading, not a mark.
- Orange as a token: the tips and the mark are one brand colour, not a UI role.

## Old decisions this replaces

- The brand red `#D4401A` of `Logo` (`sign-in-page`, "The Logo"), now `#FA6006`.
- The six-shape mark (`mark` had six `path`/`rect` elements); now one path.
- The animated P in the README (`animated-logo`, "The logo assets" and "The README picture", `width="114"`), retired.
- The static P files with SHA-256 pins and the favicon's `.ink` light/dark rule (`animated-logo`, "The static P and the favicon").
- The `text-default` colour of the word in the top bar and the compact sign-in card.

## Notes from reading the code

- The top bar brand is a `span.brand-logo` in `packages/frontend/src/App.tsx` styled in `ui/ui.css` (`color: text-default`, svg height `space-5`, 20 px). It becomes `icon-muted` and 28 px, written as `calc(var(--space-6) + var(--space-1))` as the sign-in canvas logo already does (`sign-in.css`, `.signin-logo-img`); no new token.
- The sign-in canvas logo (`.signin-logo`, 28 px, `text-default` of the always-dark canvas) is not named in the issue and stays `text-default`. The compact card's logo (`.signin-block .signin-logo-img`, 20 px) takes `icon-muted` and keeps its height.
- Nothing in `packages/frontend/src` imports `paneloom-p.svg`; only tests reference it (`static-logo.test.tsx`, the backend tester tests).
- `Introduction.stories.tsx` has no logo or old mark in the code; the issue says it carries one. The implementer checks the rendered page and, if it really shows a mark, replaces it with `Logo`.
