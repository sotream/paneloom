# animated-logo Specification

## Purpose
TBD - created by archiving change animated-logo. Update Purpose after archive.

## Requirements

### Requirement: The logo assets

The repository SHALL hold three SVG files made by the designer. The two README files SHALL be committed byte for byte as delivered: `docs/images/paneloom-p-animated-light.svg` (SHA-256 `a5021cbecc0119f53b511aa18816b16062ac1e3a578b77ab3feea259d6817fb8`) and `docs/images/paneloom-p-animated-dark.svg` (SHA-256 `20b43f2ea3d75e56e29057353bba3c6ce0f860a592beba300f06c3cc9ca89ead`). The in-page file SHALL be `packages/frontend/src/assets/paneloom-p-animated.svg` and SHALL be the designer's `paneloom-p-animated.svg` (SHA-256 `de4836f5746c4414473acdf982f8d978c7ef88702b6553296817558ee1370043`) with exactly two edits: its `<style>` element is removed (its content is `packages/frontend/src/ui/paneloom-p.css`, see "The logo stylesheet") and `style="overflow:visible"` is replaced by `class="logo-p"`. No path, rectangle, id, colour, size or `viewBox` SHALL differ from her file. None of the three files SHALL contain a `<script>`, an event handler attribute, an `href` or `xlink:href`, a `url(`, a filter, a `foreignObject` or any reference to another file; the only URL is the `xmlns` namespace.

#### Scenario: The README files are hers

- **WHEN** the SHA-256 of each README file is computed
- **THEN** it equals the value above

#### Scenario: The in-page file is hers with two edits

- **WHEN** the test takes the asset, replaces `class="logo-p"` with `style="overflow:visible"` and inserts `<style>`, a newline, the content of `paneloom-p.css` between its two marker comments, a newline and `</style>`, a newline after the line `<title>Paneloom</title>`
- **THEN** the SHA-256 of the result equals `de4836f5...370043`

#### Scenario: Nothing that loads or runs

- **WHEN** each of the three files is searched for `<script`, ` on[a-z]+=`, `href`, `url(`, `<filter`, `foreignObject` and `@import`
- **THEN** there is no match

### Requirement: The logo stylesheet

`packages/frontend/src/ui/paneloom-p.css` SHALL hold, between the marker comments `/* designer: start */` and `/* designer: end */`, the content of her `<style>` element unchanged (the custom properties `--p2m-*`, the `transform-box` rule, the keyframes `pl-arm`, `pl-bar`, `pl-leg`, `pl-stem`, `pl-bowl-top`, `pl-bowl-bottom` and `pl-base`, the `animation` rules, and her `@media (prefers-reduced-motion: reduce)` rule), and after the end marker only these project rules: `.logo-p { overflow: visible; display: block; pointer-events: none; user-select: none; }` and a colour of `var(--color-text-default)` for the element that holds the SVG, so that `currentColor` is the theme's `text-default`. It SHALL contain no `infinite` and no `animation-iteration-count` (the animation plays once), no colour literal and no custom property other than `--p2m-*`. It is imported once, in `src/main.tsx`, with the other stylesheets. The CSP SHALL NOT change: `style-src 'self'` stays, and no `'unsafe-inline'`, hash or nonce is added.

#### Scenario: Her CSS is unchanged

- **WHEN** the part between the markers is compared with the `<style>` content of her in-page file
- **THEN** it is identical

#### Scenario: Plays once

- **WHEN** the stylesheet is searched for `infinite` and `animation-iteration-count`
- **THEN** there is no match, and every `animation` declaration for the logo ends in `both` with the duration `var(--p2m-duration)`

#### Scenario: The CSP is as before

- **WHEN** the backend serves `index.html`
- **THEN** the `content-security-policy` header is the one asserted by `packages/backend/test/static.test.ts` before this change

### Requirement: CSP-safe in the page

The built page SHALL hold no `<style>` element and no `style` attribute for the logo, neither in `index.html`, in the JavaScript, nor in the DOM of the rendered first-run screen. The animation SHALL come only from the stylesheet file. The minified CSS SHALL still contain the seven `@keyframes` of the logo and, in each of `pl-arm`, `pl-bar`, `pl-leg` and `pl-stem`, a `transform` made of the same sequence of function kinds as in the source (translate, rotate, translate, scale, translate; `scale(0,1)` may be written `scaleX(0)` by the minifier, which is the same primitive), so that the keyframes still interpolate pairwise.

#### Scenario: No inline style in the built output

- **WHEN** `vite build` has run and `dist/index.html`, `dist/assets/*.js` and the rendered first-run DOM are searched for `<style` and for an element with a `style` attribute that belongs to the logo
- **THEN** there is none

#### Scenario: Keyframes survive the build

- **WHEN** `dist/assets/*.css` is read
- **THEN** it has `@keyframes pl-arm`, `pl-bar`, `pl-leg`, `pl-stem`, `pl-bowl-top`, `pl-bowl-bottom` and `pl-base`, each stem, leg, bar and arm frame has a `rotate` and a `translate` and a scale, and the `prefers-reduced-motion` rule with `animation:none` is present

#### Scenario: Same motion as her file in a real browser

- **GIVEN** her original in-page file open as a page and the built app on the first-run screen, in the same browser
- **WHEN** the animations are paused at 0, 300, 700, 1000 and 1700 ms (`animation.currentTime`)
- **THEN** the computed `transform` and `opacity` of each of the seven parts match in the two pages (recorded in the pull request; a manual step, not a CI test)

### Requirement: The README picture

`README.md` SHALL show the logo directly under the `# Paneloom` heading with her snippet: a `<picture>` with a `<source media="(prefers-color-scheme: dark)" srcset="docs/images/paneloom-p-animated-dark.svg">` and an `<img src="docs/images/paneloom-p-animated-light.svg" alt="Paneloom" width="114">`. The paths are relative to the repository root, as the existing screenshots are. The README SHALL NOT embed the SVG as markup and SHALL NOT use it anywhere else in the file.

#### Scenario: The snippet

- **WHEN** `README.md` is read
- **THEN** it has one `<picture>` for `paneloom-p-animated`, with the dark `<source>`, the light `<img>`, `alt="Paneloom"` and `width="114"`, and both `docs/images/` files exist

#### Scenario: Paths and sizes

- **WHEN** the two `srcset` and `src` values are resolved from the repository root
- **THEN** each file exists and its `width` attribute is 114 and its `height` attribute is 129

### Requirement: Inline once on the first-run screen

The frontend SHALL draw the in-page file inline, as markup, in one place: the first-run state of the Sources screen (`source-screens`). It SHALL import the file as text with Vite's `?raw` suffix and write that string once into one element of the page (`PaneloomLogo` in `src/ui`), so that the SVG text in the page is the asset's text. The element SHALL render no state and no effect of its own: it plays when it is inserted, and a re-render of the screen (a dialog opening, a theme change, a refetch that does not change the list) SHALL NOT replay it, because the markup string does not change and the element stays mounted. It SHALL NOT be hidden and shown again (`display: none` restarts a CSS animation). There SHALL be at most one element with the id `paneloom-p` in the document at any time; where the logo is needed elsewhere it SHALL be an `<img>` of a file, never a second inline copy.

#### Scenario: Once on the page

- **GIVEN** the Sources screen with no source
- **WHEN** it is rendered
- **THEN** `document.querySelectorAll("#paneloom-p").length` is 1, and across every route of the app (the dashboards page, a source overview, settings, the sign-in screen, the not-found screen) it is 0

#### Scenario: Plays on insertion, not on re-render

- **GIVEN** the first-run state is shown and the logo element is kept in a variable
- **WHEN** a dialog opens and closes, the theme is toggled and the component is re-rendered with the same list
- **THEN** `document.querySelector("#paneloom-p")` is the same node as before

#### Scenario: Replays when inserted again

- **WHEN** the person leaves the Sources screen and comes back with the list still empty
- **THEN** a new `#paneloom-p` element is in the page (the animation plays again), and there is still exactly one

#### Scenario: The text is the asset's

- **WHEN** the `outerHTML` of the logo element is compared with the asset's text
- **THEN** they are the same SVG (the test normalises whitespace between tags only)

### Requirement: Where it must not be

The logo SHALL NOT be a loading indicator: it SHALL NOT be drawn while a request is in flight or by `Skeleton`, `Notice` or any "Loading" state. The animated logo SHALL NOT be in the top bar, the navigation, the account menu or any heading (the top bar has the static P of "The static P and the favicon", which is another file). Outside the README and the first-run state, a use of the logo SHALL be an `<img>` of a file with its own `alt`; an `<img>` cannot take `currentColor` from the page, so such a use needs the light/dark pair (`<picture>`) or one fixed-colour file, and the only `<img>` use now is the README.

#### Scenario: Loading

- **WHEN** the Sources screen is loading (`GET /api/v1/sources` pending) or has failed
- **THEN** there is no `#paneloom-p` and the skeleton or notice is shown as before

#### Scenario: The top bar

- **WHEN** any screen is rendered
- **THEN** the `header.topbar` holds no `img` and no element with the id `paneloom-p`; its only `svg` is the static P inside `.brand-p`

#### Scenario: A search of the source

- **WHEN** the files of `packages/frontend/src` are searched for the import of the asset and for `dangerouslySetInnerHTML`
- **THEN** each appears in one file only, the one of `PaneloomLogo`, and `PaneloomLogo` is used by `Sources.tsx` only

### Requirement: Accessibility of the logo

The inline SVG SHALL keep `role="img"`, `aria-label="Paneloom"` and its `<title>` as in her file, so it has the text alternative "Paneloom". It SHALL NOT be focusable (no `tabindex`, and `focusable` is not needed because the element is not interactive), SHALL NOT receive pointer events (`pointer-events: none`, so it shows no tooltip from its `<title>` and cannot be selected or dragged) and SHALL NOT be a link or a control. It SHALL come after the `h1` in the reading order and SHALL NOT replace or repeat the heading. The animation SHALL NOT change the layout: the SVG has `width="95"` and `height="111"` (the `viewBox` ratio, so the space is reserved before and during the play), only `transform` and `opacity` are animated, `overflow: visible` lets the overshoot of the pieces paint outside that box without taking space, and no ancestor of the logo SHALL clip it (`overflow` other than `visible` on `.screen` or the route container is a failure). The animation SHALL NOT flash: it runs once for 1700 ms, the fades are single, and the only element that fades in and out is a hairline (`stroke-width` 0.4 of 44 units, 18 per cent opacity) that does so once, so nothing flashes more than three times in any second (WCAG 2.3.1) and nothing runs longer than five seconds (WCAG 2.2.2). The logo is exempt from the non-text contrast rule as a logotype (WCAG 1.4.11); its black parts take `text-default`.

#### Scenario: A name

- **WHEN** the first-run screen is queried with `getByRole("img", { name: "Paneloom" })`
- **THEN** exactly one element is found, and `getByRole("heading", { level: 1 })` is still "Sources"

#### Scenario: Not interactive

- **WHEN** the logo is rendered and the Tab key is pressed from the top of the page until the focus leaves the screen
- **THEN** focus never lands on the logo, it has no `tabindex` and no ancestor `a` or `button`, and the stylesheet gives it `pointer-events: none`

#### Scenario: No layout shift

- **WHEN** the logo element is inserted
- **THEN** the SVG has `width="95"` and `height="111"`, the ratio 95:111 equals the `viewBox` ratio to within 1 per cent, `.logo-p` is `display: block`, and no `.css` rule of the app other than `paneloom-p.css` sets a `transition` or `animation` on a width, a height, a margin or a position of the logo or of its container

#### Scenario: No flashing

- **WHEN** the logo stylesheet is read
- **THEN** the only keyframes with `opacity` are `pl-bowl-top`, `pl-bowl-bottom` (one fade-in each, 0 to 1) and `pl-base` (one 0 to 1 and one 1 to 0), and the total duration `--p2m-duration` is `1700ms`

### Requirement: Reduced motion

Under `prefers-reduced-motion: reduce` the logo SHALL show the finished P at once, with no movement: this is the rule in her file (`#paneloom-p *{animation:none!important}` and `#paneloom-p #pl-baseline{opacity:0}`), kept unchanged in `paneloom-p.css`. The project adds no second rule and no script for it.

#### Scenario: The rule is shipped

- **WHEN** the built CSS is read
- **THEN** it has a `prefers-reduced-motion: reduce` block with `animation:none` for the descendants of `#paneloom-p` and `opacity:0` for `#pl-baseline`

#### Scenario: In a real browser

- **GIVEN** the browser's emulation of `prefers-reduced-motion: reduce`
- **WHEN** the first-run screen is shown
- **THEN** `document.getAnimations()` has no animation for the logo's parts and the parts are in their finished places (a manual step, recorded in the pull request)

### Requirement: The literal-timing exception

"Every duration and curve comes from a motion token" SHALL have one exception: the durations and curves in `packages/frontend/src/ui/paneloom-p.css`, which are the designer's and which no token holds. The test of `packages/frontend/test/motion.test.tsx` that checks the frontend stylesheets SHALL skip the `transition` and `animation` declarations of that one file, identified by its path, and of no other file; a second file added to the exception SHALL fail a test that asserts the exception list is exactly `["ui/paneloom-p.css"]`. `test/theme.test.ts` SHALL include the file in its check that a stylesheet writes no colour literal and defines no colour, type or space variable, and SHALL accept the variables `--p2m-*` in it, because the file defines them itself (as `--z-*` are accepted in the others). The design system's tests do not read the frontend and do not change.

#### Scenario: The exception is one file

- **WHEN** the motion test runs with `paneloom-p.css` in place
- **THEN** it passes, and with a literal `animation: x 300ms ease` added to `ui.css` it fails and names `ui.css`

#### Scenario: The list

- **WHEN** the exception list is read
- **THEN** it is `["ui/paneloom-p.css"]`

### Requirement: A self-contained build

The build SHALL need no new dependency and no new Vite plugin: the SVG is imported with `?raw`. The built output SHALL remain self-contained: the SVG text in the JavaScript holds no URL other than the `xmlns` constant `http://www.w3.org/2000/svg`, which `test/build.test.ts` already allows, and `id="paneloom-p"` appears in the built JavaScript once. `package.json` files and the lockfile SHALL NOT change.

#### Scenario: One copy in the bundle

- **WHEN** `dist/assets/*.js` is searched for `id="paneloom-p"`
- **THEN** it is found once in total

#### Scenario: No dependency

- **WHEN** `git diff` of the implementation pull request is checked for `package.json` and `pnpm-lock.yaml`
- **THEN** neither is in it

### Requirement: The static P and the favicon

The repository SHALL hold four more files made by the designer, committed byte for byte as delivered (including her `xmlns:c2pa` attribute and `<metadata>`): `packages/frontend/src/assets/logo/paneloom-p.svg` (SHA-256 `246a39a0fbf3f5a1d7a90f4efb386add607264dc6336bfa40a6e598c4f2cfb56`), `packages/frontend/public/favicon.svg` (`44d2d9cafb4f7c36ded176ba9a6601e4388a9f09457bd362897935d00e08c83a`), `docs/images/paneloom-p-light.svg` (`475045f4a1c47eb6e515d3d72b35551bfcc9f2c2801da57ac158db2cf4cbbb87`) and `docs/images/paneloom-p-dark.svg` (`7bfa5be4cbe77bda6fb4a65731481e9da396526210b8e9f750a846523ad7100b`). The top bar SHALL show `paneloom-p.svg` once, inline (a `?raw` import written by `BrandP`, no request), inside `span.brand-p` with `aria-hidden="true"`, before the text "Paneloom" in `.brand`; its `currentColor` is the theme's `text-default`. It carries no id, `<style>` or `style` attribute. The favicon is `/favicon.svg`; its own `<style>` follows `prefers-color-scheme`, and the static server SHALL NOT send a `content-security-policy` or `sandbox` header on it (none is sent), so that rule applies.

#### Scenario: The files are hers

- **WHEN** the SHA-256 of each of the four files is computed
- **THEN** it equals the value above

#### Scenario: The top bar

- **WHEN** a screen with the top bar is rendered
- **THEN** `.brand` holds one `svg` whose `path` data equals that of `paneloom-p.svg`, inside an `aria-hidden` element, and its text ends with "Paneloom"

#### Scenario: The favicon in both schemes

- **WHEN** `/favicon.svg` from the static server is drawn in an `<img>` with `prefers-color-scheme` light and then dark
- **THEN** the ink parts are `#17181A` and then `#ECEAE4`
