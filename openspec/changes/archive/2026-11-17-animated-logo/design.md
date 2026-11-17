## Context

The designer sent three files (`notes-2026-11-17`, point 1; her words are in `proposal.md`). I read all three in full. What they contain, which decides the design:

| Check | In-page `paneloom-p-animated.svg` | README `-light.svg` / `-dark.svg` |
| --- | --- | --- |
| Size | `viewBox="0 0 37.583 44"`, `width="95" height="111"` | `viewBox="-3.81 -3.5 45.2 51"`, `width="114" height="129"` (padding for the overshoot) |
| `<script>`, event handlers, `href`, `url()`, filters, `foreignObject`, `@import` | none | none |
| External reference | none; the `xmlns` constant only | same |
| `<style>` element | yes, 5.9 KB (custom properties, 7 keyframes, 7 animation rules, a reduced-motion rule) | yes, the same text |
| `style` attribute | one: `style="overflow:visible"` on the `<svg>` | the same |
| Colours | `currentColor` for the black parts and the hairline; literal `#D4401A` for stem and lower bowl | hard fills: light `#17181A`, dark `#ECEAE4`; `#D4401A` in both |
| Differences between light and dark | | only the four black fills and the hairline stroke (`#17181A` against `#ECEAE4`); identical otherwise (SHA-256 differ) |
| ids | `paneloom-p`, `pl-baseline`, `pl-bowl-top`, `pl-bowl-bottom`, `pl-arm`, `pl-stem`, `pl-bar`, `pl-leg` (page-global) | the same |
| Reduced motion | `@media (prefers-reduced-motion: reduce){#paneloom-p *{animation:none!important}#paneloom-p #pl-baseline{opacity:0}}` inside the `<style>` | the same |
| Name | `role="img"`, `aria-label="Paneloom"` and `<title>Paneloom</title>` | the same |
| Animation | 1700 ms, one iteration, `both` fill mode, no `infinite` | the same |

Things worth knowing that are not obvious from the notes:

- **Both the `<style>` element and the `style` attribute are blocked by the app's CSP** (`style-src 'self'`, `packages/backend/src/static.ts`, `docs/ui.md` "Security rules for the build"). Inlined as it is, the page would show the finished P with no animation, and, without `overflow:visible`, clip the overshoot. In an `<img>` (the README) the file is its own document and the page's CSP does not apply, so the README files need no change.
- **The animation draws outside the `viewBox`.** The hairline runs from x -1 to 39 at y 44.2, and the stem and bowl overshoot: at its widest the stem reaches 40.3 against a right edge of 37.583, about 7 px at 95 px wide. So `overflow: visible` is needed, and no ancestor may clip.
- **Her orange is the light theme's `accent-fill` (`#D4401A`).** The dark theme's `accent-fill` is `#FF6A3D`; she says the logo's orange is the same in both, so it is a literal in the SVG, not a token. Her black parts equal `text-default` in both themes (`#17181A`, `#ECEAE4`), which is why `currentColor` is right.
- **The top bar has no static P.** Its brand is the bold text "Paneloom" (`<span class="brand">` in `src/App.tsx`), and `public/favicon.svg` is an interim blue square. "The static P stays" has nothing to refer to in the app; see "To confirm with her".
- **No flashing.** The only fades are 0 to 1 on the two bowl parts (about 140 ms, once) and a hairline at 18 per cent opacity that fades in and out once. There is no `infinite` and no repeated opacity change, so WCAG 2.3.1 (three flashes) and 2.2.2 (over five seconds) are not at risk.
- **Vite's CSS minifier rewrites her CSS** (checked with the frontend's Vite 8): `1700ms` becomes `1.7s`, `translate(0px,0px)` becomes `translate(0)`, `scale(0,1)` becomes `scaleX(0)` and `scale(1,1)` becomes `scale(1)`. These are the same primitives, so the keyframes still interpolate pairwise, but a keyframe whose function list stopped matching would change the motion without any error, so the tasks check the built CSS and the motion in a real browser against her file.
- **`--p2m-ease-out-expo` is defined and unused** in her CSS. It is kept, since the CSS is moved unchanged.

## Decisions

### 1. Raw import of an asset, one inline copy

The three options for getting an SVG into the page under the repo's rules (`src` imports through `src/ui`, no new dependency, no CDN, a build that must stay self-contained):

- `?raw` import of `src/assets/paneloom-p-animated.svg` and one `dangerouslySetInnerHTML`: the SVG text in the page is the file's text; no dependency (Vite handles `?raw`, `vite/client` already types it); the string is a build-time constant of the repo, not data from the server or the model, so it does not touch the rule that widget text is never rendered as HTML (`docs/threat-model.md`). **Chosen.**
- A file in `public/` used as `<img>`: simple, but an `<img>` cannot take `currentColor`, so the black parts would be fixed, and it would need a light and a dark file in the app and a theme switch (the app also has `data-theme`, which `prefers-color-scheme` in a `<source>` does not follow). Rejected for the in-page use, and used for the README.
- Hand-written JSX of the shapes: no HTML injection, but the text is no longer hers and has to be re-checked against her file on each change. Rejected.

The component is `PaneloomLogo` in `src/ui/index.tsx` (screens import only from `src/ui`). It has no state and no effect. Because React does not touch `innerHTML` when the string does not change, a re-render does not restart the animation, and insertion is what plays it, which is her "to play it again, re-insert the element". The stylesheet is imported in `main.tsx` next to `ui.css` and `canvas.css`.

### 2. Moving the CSS, and the one class

Only the two blocked things move. Her `<style>` content moves unchanged into `src/ui/paneloom-p.css` between marker comments, so its selectors (`#paneloom-p #pl-arm`, the custom properties on `#paneloom-p`) keep working as written, and the one `style` attribute becomes a class with one rule. The file's other project rules are `display: block` (no inline gap under the SVG), `pointer-events: none` and `user-select: none` (nothing to hover or drag), and the colour of the holder (`var(--color-text-default)`, which `currentColor` takes; this already is the inherited colour, written down so a future change to the screen's colour does not recolour the logo by accident). The holder is a `div` with the class `logo-p-box`.

Keyframe names (`pl-arm`, `pl-bar`, `pl-leg`, `pl-stem`, `pl-bowl-top`, `pl-bowl-bottom`, `pl-base`) are global in CSS. None exists in the design system or the frontend today (`pl-in-*`, `pl-out-fade`, `pl-dot-*`, `pl-shimmer`, `pl-progress*`, `pl-line-draw`, `pl-bar-grow` and `pulse` are the others), and the design-system classes use `pl-` as a prefix: so a design-system keyframe called `pl-bar` or `pl-base` later would collide. A test asserts that no other stylesheet in the repo defines a keyframe with one of the seven names.

To prove the asset is hers, the test rebuilds her file from the asset and the stylesheet and compares the SHA-256 (the requirement "The logo assets"). If she sends a new version, the hashes and the stylesheet change together.

### 3. The literal-timing exception

The tokens-only rule for time has a test (`test/motion.test.tsx`, "no literal duration or curve in the frontend stylesheets either"): every `transition` and `animation` declaration must contain `var(--motion-duration-` and no `cubic-bezier(` or `ms`/`s` literal. Her `animation: pl-arm var(--p2m-duration) linear both` fails it, and her durations and curves (`--p2m-duration: 1700ms`, four `cubic-bezier` values, the per-frame timing) are the designer's choreography, which no motion token expresses (the tokens are for the interface; this is a logo). The exception is the file `src/ui/paneloom-p.css`, named by path in the test, with a second test that asserts the list is exactly that one entry, so a new file cannot slip in. The design-system tests (`drift.test.ts`, `motion.test.ts`) read only `packages/design-system/src/styles` and do not see the file; nothing changes there. `theme.test.ts` is extended rather than excepted: the file is added to the sheets that must have no colour literal and no colour, type or space variable, with the `--p2m-*` family allowed as `--z-*` is.

### 4. Where, when and how often

Her rule is one play, no loop, three places, and the first-run screen "while data is not connected yet". That screen is the Sources screen's empty state: `Root` (`src/App.tsx`) sends `#/` to `#/sources` when there is no source, and `Sources.tsx` shows "No data source yet..." once the load has answered with none. The logo is part of that block, so it is inserted when the block appears: after the load, never while "Loading sources..." is shown (a loading indicator is forbidden, and the skeleton/status text covers loading). It is shown to an admin and to anyone else.

Each insertion plays once, which is her replay rule. That means it plays again when the person comes back to the screen, after "Try again", and after the last source is deleted. Whether the last case is a "first run" is a judgement (see below); the simplest rule that follows her words is "the empty state shows it", and it keeps `Sources.tsx` free of extra state.

The page-transition container (`RouteView`) never has the old and the new screen mounted at once (the old one is `last.current` while it fades out and the new one is not yet in), so a Sources-to-Sources swap cannot give two ids. The logo mounts after the load, so it does not start under the 4 px rise of the entering page. A test renders the whole app on every route and counts `#paneloom-p`.

Placement: the block is under the `h1`, the logo first, then the sentence, left-aligned in the screen's column, with `var(--space-4)` between them. The logo is 95 by 111 px, her size for the page.

### 5. Accessibility

- **Name.** Keep her `role="img"`, `aria-label="Paneloom"` and `<title>`. The alternative, `aria-hidden="true"` because a visible name is nearby, does not hold: the nearby text is the h1 "Sources" and the sentence, not the product name, and "Paneloom" appears as plain text only in the top bar. Keeping her attributes also keeps the asset free of a third edit. A screen reader says "Paneloom, image" once on that screen.
- **No focus, no pointer.** The SVG is not interactive. `pointer-events: none` also stops the native tooltip that its `<title>` would show on hover.
- **Order.** After the `h1`, so the heading stays the first thing after the skip link and the top bar, and `Screen` still moves focus to the `h1` after a route change.
- **Layout.** `width="95" height="111"` on the SVG reserve the space before the first frame; only `transform` and `opacity` animate; `overflow: visible` lets the overshoot paint outside the box without taking space; the check is that no ancestor sets `overflow` other than `visible` (today `.screen` and the route container do not).
- **Flashing and length.** See above: one play of 1.7 s with single fades.
- **Reduced motion.** Her rule, unchanged. A second rule in the project's CSS would only repeat hers, and her rule already includes the hairline. The project's general reduced-motion rules (fade over `--motion-duration-fast`) do not apply: for this logo the answer is the finished P at once, which is what she wrote.
- **Theme.** `currentColor` follows `text-default` when the theme changes, including during a play; the colour change does not restart the animation.
- **The brand's own contrast.** A logo is exempt from WCAG 1.4.11 (logotypes); the orange is her fixed value. The theme contrast test is unchanged.

### 6. README

The `<picture>` is her snippet. Its two paths change from bare file names to `docs/images/...` because the files live next to the other README images (`docs/images/dashboard-light.png`, `dashboard-dark.png`), which the README already references by a relative path; `.github/` holds workflow files and templates, and a root-level file would add two files to the root. GitHub shows an SVG named by a relative path in the `<img>` and `<source>` of a `<picture>` in the same repository; the padding in her files is so the edges are not cropped during the movement. The picture goes directly under the `# Paneloom` heading, before the badges. The `width="114"` stays; the SVG's own `height="129"` gives the ratio, so the layout does not jump.

I could not check the rendering on GitHub from here (the repository is private); the implementation pull request checks it in the pull request's file view and says so.

### 7. Build and tests

- `?raw` costs about 0.8 KB in the JavaScript (the SVG without the style block) and 6 KB in the CSS. No plugin, no dependency.
- The build test already allows the `www.w3.org/` namespace constant and fails on any other URL; the inlined SVG adds only that constant.
- Tests are listed in `tasks.md`; the three that need a real browser (frames match her file, reduced motion emulation, GitHub rendering) are manual steps recorded in the implementation pull request, since the repo's tests run in jsdom, which has neither CSS animations nor media emulation.

## Risks

- The minifier's rewriting of transforms (above) is the only place the animation can silently differ from hers; the build test and the browser comparison cover it. If the minifier ever breaks the lists, the fix is to write the affected frames in the form the minifier leaves alone, or to change `build.cssMinify` (a project-wide setting, so the owner decides).
- The README animation plays when GitHub loads the image, which may be before the reader scrolls to it; nothing can be done about that and it is the designer's choice of place.
- Replaying whenever the empty state is inserted could feel repetitive for a person who deletes sources often; it is one 1.7 s play and only in the empty state.
- `dangerouslySetInnerHTML` is a pattern a later change could copy. The test that it appears in one file only, with a build-time constant, guards that.

## To confirm with her

1. **First-run trigger.** The logo plays each time the Sources empty state appears: on arriving at it, after a failed load is retried, and after the last source is deleted. Or only the first time in a browser (a `localStorage` flag), or only when the app has never had a source?
2. **Name for a screen reader.** The proposal keeps your `role="img"` with `aria-label="Paneloom"`. Or should it be hidden from assistive technology as a decoration, since the product name is in the top bar?
3. **Place and size on the screen.** Above the first-run sentence, left-aligned, at 95 by 111 px with 16 px below it. Or centred, larger, or beside the text?
4. **The header.** You say "the static P stays" in the header. The header today shows the word "Paneloom" in bold text, and the favicon is an interim blue square; there is no static P mark in the app. Do you want a static P in the header and the favicon, and will you send it? Nothing in this change adds one.
5. **README place.** Under the `# Paneloom` heading, before the badges, with the files in `docs/images/`. Or elsewhere?
6. **The orange in the dark theme.** The logo keeps `#D4401A` in both themes, as you wrote; the dark theme's own accent (`accent-fill`) is `#FF6A3D`. Intended?
7. **Two small edits to your in-page file.** The `<style>` block moves to a stylesheet and `style="overflow:visible"` becomes a class, because the app's security policy blocks both; shapes, ids, colours and keyframes are untouched, and a test checks it. Acceptable? The README files are committed as they are.

## To confirm with the owner

- The tokens-only rule for time gets one named exception, the logo's stylesheet (3).
- The first-run logo is also shown to a non-admin, and after deleting the last source (4); changing either is one condition in `Sources.tsx`.
- The CSP does not change (1, 2).
