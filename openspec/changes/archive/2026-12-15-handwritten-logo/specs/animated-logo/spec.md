## MODIFIED Requirements

### Requirement: The README picture

`README.md` SHALL show the logo directly under the `# Paneloom` heading with her snippet: a `<picture>` with a `<source media="(prefers-color-scheme: dark)" srcset="docs/images/paneloom-dark.svg">` and an `<img src="docs/images/paneloom-light.svg" alt="Paneloom" width="208">`, the static wordmark (#1075), not animated. The paths are relative to the repository root, as the existing screenshots are. The README SHALL NOT embed the SVG as markup and SHALL NOT use it anywhere else in the file.

#### Scenario: The snippet

- **WHEN** `README.md` is read
- **THEN** it has one `<picture>` for `paneloom-light` and `paneloom-dark`, with the dark `<source>`, the light `<img>`, `alt="Paneloom"` and `width="208"`, and both `docs/images/` files exist

#### Scenario: Paths and sizes

- **WHEN** the two `srcset` and `src` values are resolved from the repository root
- **THEN** each file exists and its `width` attribute is 208 and its aspect ratio is that of the file's `viewBox` (104 by 28)

### Requirement: Where it must not be

The logo SHALL NOT be a loading indicator: it SHALL NOT be drawn while a request is in flight or by `Skeleton`, `Notice` or any "Loading" state. There is no animated logo now (the animated P is retired until the new animation of a later change); an animated logo SHALL NOT be in the top bar, the navigation, the account menu or any heading (the top bar has the design-system `Logo` of `sign-in-page`, "The Logo", which is another component, and the sign-in screen's compact card has it too). The app SHALL NOT draw the animated logo anywhere: not inline, not as an `<img>`, and not in an `EmptyState` (the first-run Sources state shows the illustration `paneloom-04`, see `source-screens` "The empty Sources page"). Its only use, when it exists, is the README. A later use in the app SHALL be an `<img>` of a file with its own `alt` and the light/dark pair (`<picture>`), or come with a new requirement.

#### Scenario: Loading

- **WHEN** the Sources screen is loading (`GET /api/v1/sources` pending) or has failed
- **THEN** there is no `#paneloom-p` and the skeleton or notice is shown as before

#### Scenario: The top bar

- **WHEN** any screen is rendered
- **THEN** the `header.topbar` holds no `img` and no element with the id `paneloom-p`; its only `svg` is the design-system `Logo`

#### Scenario: A search of the source

- **WHEN** the files of `packages/frontend/src` are searched for `paneloom-p-animated`, `PaneloomLogo` and `paneloom-p`
- **THEN** there is no match, and no route of the app has an element with the id `paneloom-p`

## ADDED Requirements

### Requirement: The wordmark files and the favicon

The repository SHALL hold three files made by the designer (#1075), committed byte for byte as delivered: `packages/frontend/public/favicon.svg`, `docs/images/paneloom-light.svg` and `docs/images/paneloom-dark.svg`. `packages/frontend/test/static-logo.test.tsx` SHALL pin the SHA-256 of each as delivered. The favicon is the mark alone, in `#FA6006`, one file with no theme-dependent part: it SHALL NOT contain a `<style>`, a `prefers-color-scheme` rule or an `.ink` class, and it SHALL look the same in a light and a dark browser. The two README files hold the word as a hard fill for their theme and the two tips in `#FA6006`, because an `<img>` cannot take `currentColor` from the page. The paths of the word and of the mark live in the design-system `Logo` (see `sign-in-page`, "The Logo"), the only place the app draws them; no file of `packages/frontend/src` SHALL import a logo SVG file. `paneloom-wordmark.svg` and `paneloom-mark.svg` of the issue are the source of those paths and are not committed.

#### Scenario: The files are hers

- **WHEN** the SHA-256 of each of the three files is computed
- **THEN** it equals the pin in `static-logo.test.tsx`, the hash of the file as delivered

#### Scenario: The favicon in both schemes

- **WHEN** `/favicon.svg` from the static server is drawn in an `<img>` with `prefers-color-scheme` light and then dark
- **THEN** both pictures are the same and the only fill is `#FA6006`

#### Scenario: The favicon has no theme rule

- **WHEN** `/favicon.svg` is searched for `<style`, `prefers-color-scheme` and `.ink`
- **THEN** there is no match

#### Scenario: The README files

- **WHEN** `docs/images/paneloom-light.svg` and `-dark.svg` are compared
- **THEN** they differ only in the fill of the word, and the tips are `#FA6006` in both

#### Scenario: The favicon in a browser tab

- **WHEN** the app is opened in a real browser, light and dark
- **THEN** the tab shows the orange mark at 16 and 32 px, from `/favicon.svg`

## REMOVED Requirements

### Requirement: The logo assets

**Reason**: The animated P is retired until there is a new animation (a separate issue, after the repository is public); the README shows the static wordmark, so the two animated files and their hash pins have no use.

**Migration**: Delete `docs/images/paneloom-p-animated-light.svg` and `-dark.svg` and their hash and "Nothing that loads or runs" tests in `packages/frontend/test/paneloom-logo.test.tsx`; keep that file's checks that `paneloom-p-animated.svg` and `paneloom-p.css` are absent from `packages/frontend/src`.

### Requirement: The static P and the favicon

**Reason**: The old P files and the favicon with its `.ink` light/dark rule are replaced by the handwritten wordmark and mark.

**Migration**: Delete `packages/frontend/src/assets/logo/paneloom-p.svg` (nothing in `src` imports it) and `docs/images/paneloom-p-light.svg` and `-dark.svg`; the new files are in "The wordmark files and the favicon".
