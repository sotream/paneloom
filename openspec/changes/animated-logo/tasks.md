## 1. Assets

- [ ] 1.1 `docs/images/paneloom-p-animated-light.svg` and `-dark.svg`: the designer's files, byte for byte (SHA-256 in the spec); no edit, no reformat
- [ ] 1.2 `packages/frontend/src/assets/paneloom-p-animated.svg`: her in-page file with exactly two edits (the `<style>` element removed, `style="overflow:visible"` replaced by `class="logo-p"`)

## 2. Stylesheet

- [ ] 2.1 `packages/frontend/src/ui/paneloom-p.css`: her `<style>` content unchanged between `/* designer: start */` and `/* designer: end */`, then `.logo-p`, and the `logo-p-box` colour rule; no colour literal, no `infinite`; imported in `src/main.tsx`

## 3. Component and screen

- [ ] 3.1 `PaneloomLogo` in `src/ui/index.tsx`: the asset imported with `?raw`, written once with `dangerouslySetInnerHTML` into `div.logo-p-box`; no state, no effect, no props
- [ ] 3.2 `Sources.tsx`: `PaneloomLogo` after the `h1` and above the first-run sentence, only where "No data source yet..." is shown; not while loading, not on a failed load
- [ ] 3.3 Layout: `var(--space-4)` below the logo, left-aligned, no ancestor `overflow` other than `visible`; checked at 320 px wide

## 4. README

- [ ] 4.1 `README.md`: her `<picture>` (dark `<source>`, light `<img alt="Paneloom" width="114">`) with the `docs/images/` paths, under `# Paneloom`, before the badges

## 5. Tests

- [ ] 5.1 `test/paneloom-logo.test.tsx`: the SHA-256 of the two README files; the rebuild of her in-page file from the asset and the stylesheet (hash); no `<script`, event handler, `href`, `url(`, filter, `foreignObject`, `@import` in the three files; the stylesheet has no `infinite` or `animation-iteration-count` and no colour literal; the marker block equals her CSS; the seven keyframe names are defined in no other stylesheet of the repo
- [ ] 5.2 Same file, rendering: exactly one `#paneloom-p` in the first-run state, none while loading, on a failed load, with sources, on every other route and in the top bar; the same node after a dialog, a theme change and a re-render; a new node after leaving and coming back; the name `Paneloom` by role `img` with the `h1` still "Sources"; no `tabindex`, no ancestor `a` or `button`; no element with a `style` attribute and no `<style>` element in the DOM; `width="95"` and `height="111"` with the ratio of the `viewBox`; shown to a viewer; the logo after the last source is deleted
- [ ] 5.3 `test/motion.test.tsx`: the exception for `ui/paneloom-p.css` only, by path; a test that the exception list is exactly that; a literal added to `ui.css` still fails (proved once by hand, noted in the pull request)
- [ ] 5.4 `test/theme.test.ts`: `paneloom-p.css` in the list of sheets checked for colour literals and own colour/type/space variables, `--p2m-*` accepted
- [ ] 5.5 `test/build.test.ts`: `dist/index.html` and `dist/assets/*.js` hold no `<style` and no `style=` for the logo; `id="paneloom-p"` once in the JavaScript; the built CSS has the seven keyframes with `rotate`, `translate` and a scale in each of `pl-arm`, `pl-bar`, `pl-leg`, `pl-stem`, and the reduced-motion block; only the `w3.org` namespace URL is new
- [ ] 5.6 `test/readme.test.ts` (or in 5.1): the README has the one `<picture>` with the two files that exist and `width="114"`
- [ ] 5.7 `packages/backend/test/static.test.ts` is unchanged and still passes (the CSP did not change); `package.json` and `pnpm-lock.yaml` unchanged

## 6. By hand, recorded in the pull request

- [ ] 6.1 In Chromium, Firefox and Safari: the built first-run screen against her original file at 0, 300, 700, 1000 and 1700 ms (computed `transform` and `opacity` of the seven parts); no layout shift (nothing below the logo moves); both themes; 320 px wide
- [ ] 6.2 With reduced motion emulated: the finished P at once, no hairline
- [ ] 6.3 The README on GitHub in light and dark: the picture shows, plays, and its edges are not cropped
- [ ] 6.4 The a11y job passes with the logo on the screen

## 7. Docs and closing

- [ ] 7.1 `docs/ui.md`: the first-run row of the Sources screen, a short section "The logo" (where it appears and does not, the two edits, the exception, replay), and the CSP paragraph's "Anything added later" gains a pointer to it
- [ ] 7.2 `CHANGELOG.md`
- [ ] 7.3 `pnpm check`, `pnpm build`
