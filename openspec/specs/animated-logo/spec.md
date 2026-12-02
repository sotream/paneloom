# animated-logo Specification

## Purpose
TBD - created by archiving change animated-logo. Update Purpose after archive.

## Requirements

### Requirement: The logo assets

The repository SHALL hold two animated SVG files made by the designer, the README files, committed byte for byte as delivered: `docs/images/paneloom-p-animated-light.svg` (SHA-256 `a5021cbecc0119f53b511aa18816b16062ac1e3a578b77ab3feea259d6817fb8`) and `docs/images/paneloom-p-animated-dark.svg` (SHA-256 `20b43f2ea3d75e56e29057353bba3c6ce0f860a592beba300f06c3cc9ca89ead`). The in-page file `packages/frontend/src/assets/paneloom-p-animated.svg` and its stylesheet `packages/frontend/src/ui/paneloom-p.css` SHALL be removed, because the app no longer draws the animated P ("Where it must not be"). Neither file SHALL contain a `<script>`, an event handler attribute, an `href` or `xlink:href`, a `url(`, a filter, a `foreignObject` or any reference to another file; the only URL is the `xmlns` namespace.

#### Scenario: The README files are hers

- **WHEN** the SHA-256 of each README file is computed
- **THEN** it equals the value above

#### Scenario: The in-page file is hers with two edits

- **WHEN** `packages/frontend/src/assets/` and `packages/frontend/src/ui/` are listed
- **THEN** there is no `paneloom-p-animated.svg` and no `paneloom-p.css` any more

#### Scenario: Nothing that loads or runs

- **WHEN** each of the two files is searched for `<script`, ` on[a-z]+=`, `href`, `url(`, `<filter`, `foreignObject` and `@import`
- **THEN** there is no match

### Requirement: The README picture

`README.md` SHALL show the logo directly under the `# Paneloom` heading with her snippet: a `<picture>` with a `<source media="(prefers-color-scheme: dark)" srcset="docs/images/paneloom-p-animated-dark.svg">` and an `<img src="docs/images/paneloom-p-animated-light.svg" alt="Paneloom" width="114">`. The paths are relative to the repository root, as the existing screenshots are. The README SHALL NOT embed the SVG as markup and SHALL NOT use it anywhere else in the file.

#### Scenario: The snippet

- **WHEN** `README.md` is read
- **THEN** it has one `<picture>` for `paneloom-p-animated`, with the dark `<source>`, the light `<img>`, `alt="Paneloom"` and `width="114"`, and both `docs/images/` files exist

#### Scenario: Paths and sizes

- **WHEN** the two `srcset` and `src` values are resolved from the repository root
- **THEN** each file exists and its `width` attribute is 114 and its `height` attribute is 129

### Requirement: Where it must not be

The logo SHALL NOT be a loading indicator: it SHALL NOT be drawn while a request is in flight or by `Skeleton`, `Notice` or any "Loading" state. The animated logo SHALL NOT be in the top bar, the navigation, the account menu or any heading (the top bar has the design-system `Logo` of `sign-in-page`, "The Logo", which is another component, and the sign-in screen's compact card has it too). The app SHALL NOT draw the animated logo anywhere: not inline, not as an `<img>`, and not in an `EmptyState` (the first-run Sources state shows the illustration `paneloom-04`, see `source-screens` "The empty Sources page"). Its only use is the README. A later use in the app SHALL be an `<img>` of a file with its own `alt` and the light/dark pair (`<picture>`), or come with a new requirement.

#### Scenario: Loading

- **WHEN** the Sources screen is loading (`GET /api/v1/sources` pending) or has failed
- **THEN** there is no `#paneloom-p` and the skeleton or notice is shown as before

#### Scenario: The top bar

- **WHEN** any screen is rendered
- **THEN** the `header.topbar` holds no `img` and no element with the id `paneloom-p`; its only `svg` is the design-system `Logo`

#### Scenario: A search of the source

- **WHEN** the files of `packages/frontend/src` are searched for `paneloom-p-animated`, `PaneloomLogo` and `paneloom-p`
- **THEN** there is no match, and no route of the app has an element with the id `paneloom-p`

### Requirement: The static P and the favicon

The repository SHALL hold four more files made by the designer, committed byte for byte as delivered (including her `xmlns:c2pa` attribute and `<metadata>`): `packages/frontend/src/assets/logo/paneloom-p.svg` (SHA-256 `246a39a0fbf3f5a1d7a90f4efb386add607264dc6336bfa40a6e598c4f2cfb56`), `packages/frontend/public/favicon.svg` (`44d2d9cafb4f7c36ded176ba9a6601e4388a9f09457bd362897935d00e08c83a`), `docs/images/paneloom-p-light.svg` (`475045f4a1c47eb6e515d3d72b35551bfcc9f2c2801da57ac158db2cf4cbbb87`) and `docs/images/paneloom-p-dark.svg` (`7bfa5be4cbe77bda6fb4a65731481e9da396526210b8e9f750a846523ad7100b`). The top bar SHALL NOT use `paneloom-p.svg`: it shows the design-system `Logo` (see `sign-in-page`, "The Logo"). `paneloom-p.svg` stays in the repository for its hash. The favicon is `/favicon.svg`; its own `<style>` follows `prefers-color-scheme`, and the static server SHALL NOT send a `content-security-policy` or `sandbox` header on it (none is sent), so that rule applies.

#### Scenario: The files are hers

- **WHEN** the SHA-256 of each of the four files is computed
- **THEN** it equals the value above

#### Scenario: The favicon in both schemes

- **WHEN** `/favicon.svg` from the static server is drawn in an `<img>` with `prefers-color-scheme` light and then dark
- **THEN** the ink parts are `#17181A` and then `#ECEAE4`
