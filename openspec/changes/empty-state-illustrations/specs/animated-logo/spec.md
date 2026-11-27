## MODIFIED Requirements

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

## REMOVED Requirements

### Requirement: The logo stylesheet

**Reason**: The stylesheet served the in-page animated P only, which the app no longer draws. The owner decided on 27 Nov to remove the animated P from the app and keep it only in the README.

**Migration**: None in the app. The README keeps the animated P ("The README picture").

### Requirement: CSP-safe in the page

**Reason**: There is no in-page animated P left whose styles could break the CSP; the CSP itself does not change. The owner decided on 27 Nov to remove the animated P from the app and keep it only in the README.

**Migration**: None in the app. The README keeps the animated P ("The README picture").

### Requirement: Inline once on the first-run screen

**Reason**: The designer replaced the animated P in the first-run state with the illustration `paneloom-04` (#745). The owner decided on 27 Nov to remove the animated P from the app and keep it only in the README.

**Migration**: None in the app. The README keeps the animated P ("The README picture").

### Requirement: Accessibility of the logo

**Reason**: It described the inline animated P, which is removed; the illustrations are decoration (`illustrations` "The Illustration component"). The owner decided on 27 Nov to remove the animated P from the app and keep it only in the README.

**Migration**: None in the app. The README keeps the animated P ("The README picture").

### Requirement: Reduced motion

**Reason**: The reduced-motion rule belonged to the in-page stylesheet, which is removed. The README files keep the designer's own rule inside them. The owner decided on 27 Nov to remove the animated P from the app and keep it only in the README.

**Migration**: None in the app. The README keeps the animated P ("The README picture").

### Requirement: The literal-timing exception

**Reason**: With `paneloom-p.css` gone, the frontend has no stylesheet with literal timings; the exception list of the motion test becomes empty. The owner decided on 27 Nov to remove the animated P from the app and keep it only in the README.

**Migration**: None in the app. The README keeps the animated P ("The README picture").

### Requirement: A self-contained build

**Reason**: It checked the inline copy of the animated P in the bundle. `app-shell` "No external requests and a self-contained build" still covers the build. The owner decided on 27 Nov to remove the animated P from the app and keep it only in the README.

**Migration**: None in the app. The README keeps the animated P ("The README picture").
