## MODIFIED Requirements

### Requirement: The layout from 840 px

At a window of 840 px and wider the sign-in screen SHALL be a dark canvas with a card on it:

- the canvas SHALL fill the frame with a 16 px margin and radius 20, and SHALL always use the dark values of the colour and data collections, so the logo, the text and the threads are dark in either theme (the card follows the theme);
- the card SHALL be `clamp(404px, 39vw, 560px)` wide, the full height of the frame, `surface-default`, radius 12. The page margins SHALL be 48 at the top, right and bottom (16 edge plus 32 gap) and 16 at the left. The padding inside the card SHALL be at least 32 at the sides;
- the form SHALL be flexible and at most 340 wide, so on a 404 card it is exactly 340;
- the form SHALL hold, in order: the heading "Sign in" (`page-title`), the subtitle, the field "Access token" (`PasswordField`, `size="l"`), a 24 px gap, the button "Sign in" (`Button`, primary, `size="l"`) and the footer "Self-hosted? The token is AUTH_TOKEN in your server settings."; the blocks of the card (a Notice when shown, the heading with its subtitle, the field and the button as one group, the footer) SHALL be 32 px apart, and the field and the button 24 px apart inside their group;
- the logo on the canvas SHALL be 28 px high, its word `icon-muted` (`#B9B6AE` on the dark canvas, as the dark theme's `icon-muted`), its tips `#FA6006`, and 44 px from the top of the frame;
- the threads SHALL be a layer under the card, cut 30 px past the card's left edge, with none to the right of the card. The cut SHALL be computed from the card's real edge.

The radii, opacities, durations, widths, the breakpoint and the scale named here SHALL be defined once, as named constants in one module of the sign-in page, and not as design tokens.

#### Scenario: Card width

- **WHEN** the window is 1440, 1024 and 840 px wide
- **THEN** the card is 560 px wide (39vw is 561.6, capped), 404 px (39vw is 399, raised) and 404 px, and its height is the frame height

#### Scenario: Form width

- **WHEN** the window is 1440 px and then 840 px wide
- **THEN** the form is at most 340 px wide, and exactly 340 px on the 404 px card

#### Scenario: Margins

- **WHEN** the screen is drawn at 1440 px
- **THEN** the card is 48 px from the top, right and bottom edges of the window and 16 px from the left of the canvas frame

#### Scenario: Threads do not leave the card's right

- **WHEN** the threads are drawn at 1440 px
- **THEN** none of them is drawn to the right of the card, and they end 30 px past the card's left edge

#### Scenario: Dark canvas in the light theme

- **WHEN** the theme is light
- **THEN** the canvas background is `surface-sunken` of the dark theme, the headline is the dark theme's `text-default`, the logo's word is the dark theme's `icon-muted` (`#B9B6AE`), and the card is the light theme's `surface-default`

### Requirement: The compact view

Below 840 px (839 and narrower) the screen SHALL use the compact view:

- the threads SHALL be static: the same picture at scale 1.3 (stroke 1 and 2.5), centred under the card, with x 404 of 808 on the card's horizontal centre and the middle of the bundle on its vertical centre. They SHALL NOT straighten after sign-in;
- the dark canvas (16 px margin, radius 20) SHALL stay as the background, with the card in the middle;
- the card SHALL be the full width and at most 440 wide, with padding 32 (`space-7`) and radius 12;
- the page SHALL have margins of 48 at the top and bottom and 32 at the sides;
- the card SHALL open with a block: the `Logo` 28 px high (its word `icon-muted`, the tips `#FA6006`), 12 px (`space-3`) under it "Every number, traceable." in `page-title`; the subtitle SHALL be shown under the heading, as in the full view; the block SHALL be 32 px above the form;
- "Sign in" in the form SHALL be the `title` style (14/20);
- only the form elements SHALL appear in motion, the logo block first.

#### Scenario: 839 and 840

- **WHEN** the window is 839 px and then 840 px wide
- **THEN** 839 shows the compact view (the logo block, with the subtitle) and 840 shows the full layout

#### Scenario: Widths

- **WHEN** the window is 390 and 320 px wide
- **THEN** the card is the width of the window less 64 px (up to 440), has padding 32, there is no horizontal scroll, and the form's controls are fully visible

#### Scenario: Threads in the compact view

- **WHEN** the compact view is shown, and after a successful sign-in
- **THEN** the threads are the same picture at scale 1.3, centred as stated, and do not move

#### Scenario: The block above the form

- **WHEN** the compact view is shown
- **THEN** the logo is 28 px high, "Every number, traceable." is 12 px under it in `page-title`, the form is 32 px under the block, and the heading "Sign in" is 14/20

### Requirement: The Logo

The design system SHALL export `Logo` with `type="full" | "mark"`, drawn from the designer's handwritten wordmark and mark (`paneloom-wordmark.svg`, `paneloom-mark.svg` of #1075):

- `full` SHALL have the viewBox `0 0 104 28` and hold the word as one `path` with `fill="currentColor"` and the two tips in `#FA6006`; `mark` SHALL have the viewBox `0 0 27 28` and hold one `path` with `fill="#FA6006"`. The orange SHALL be `#FA6006` (250, 96, 6) in both themes and SHALL NOT be a token (brand colour, not a UI role). The word's colour comes from the page: the wrapper of every `Logo` SHALL set `icon-muted` (the top bar, the compact sign-in card and the logo on the dark sign-in canvas) (the colour of an unselected nav item: `#514741` light, `#B9B6AE` dark), not `text-default`. One component serves both themes, with no second file;
- `full` is the word "Paneloom" with its two orange tips; `mark` is the handwritten P alone;
- the accessible name SHALL be "Paneloom": `role="img"` and `aria-label="Paneloom"` (one name, no duplicated text), unless the `Logo` is given `aria-hidden` by a parent that carries the name;
- it SHALL carry no `id`, no `<style>` and no `style` attribute, and make no request. Its height SHALL be set by the caller (wherever the `Logo` is drawn, `type="full"` is 28 px high, so its width is about 104 px: the top bar, the compact sign-in card and the logo on the dark canvas).

The app header SHALL show `Logo type="full"` in place of `BrandP` and the text "Paneloom", 28 px high. `BrandP` SHALL be removed from the frontend.

#### Scenario: Colours in both themes

- **WHEN** the `Logo` is drawn in the light and the dark theme
- **THEN** the word's `path` fill is `currentColor`, and with the wrapper's `icon-muted` it computes to `#514741` in light and `#B9B6AE` in dark, while the two tips are `#FA6006` in both

#### Scenario: Name

- **WHEN** the header is read by an accessibility tree
- **THEN** the logo is one image named "Paneloom", and no other element in the header repeats the text

#### Scenario: Types

- **WHEN** `type="mark"` and `type="full"` are drawn
- **THEN** `mark` has the viewBox `0 0 27 28` and one `path` of `#FA6006`, and `full` has the viewBox `0 0 104 28`, the word as one `path` of `currentColor` and the two tips of `#FA6006`

#### Scenario: The header

- **WHEN** a screen with the top bar is rendered
- **THEN** `header.topbar` holds the `Logo` 28 px high in a wrapper of `icon-muted`, no `.brand-p` and no `BrandP`
