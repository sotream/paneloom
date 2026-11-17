## MODIFIED Requirements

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

## ADDED Requirements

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
