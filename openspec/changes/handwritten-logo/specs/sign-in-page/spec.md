## MODIFIED Requirements

### Requirement: The Logo

The design system SHALL export `Logo` with `type="full" | "mark"`, drawn from the designer's handwritten wordmark and mark (`paneloom-wordmark.svg`, `paneloom-mark.svg` of #1075):

- `full` SHALL have the viewBox `0 0 104 28` and hold the word as one `path` with `fill="currentColor"` and the two tips in `#FA6006`; `mark` SHALL have the viewBox `0 0 27 28` and hold one `path` with `fill="#FA6006"`. The orange SHALL be `#FA6006` (250, 96, 6) in both themes and SHALL NOT be a token (brand colour, not a UI role). The word's colour comes from the page: the wrapper of the `Logo` in the top bar and in the sign-in card SHALL set `icon-muted` (the colour of an unselected nav item: `#514741` light, `#B9B6AE` dark), not `text-default`. One component serves both themes, with no second file;
- `full` is the word "Paneloom" with its two orange tips; `mark` is the handwritten P alone;
- the accessible name SHALL be "Paneloom": `role="img"` and `aria-label="Paneloom"` (one name, no duplicated text), unless the `Logo` is given `aria-hidden` by a parent that carries the name;
- it SHALL carry no `id`, no `<style>` and no `style` attribute, and make no request. Its height SHALL be set by the caller (the header passes 28 px, so its width is about 104 px; the compact card passes its own).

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

### Requirement: The compact view

Below 840 px (839 and narrower) the screen SHALL use the compact view:

- the threads SHALL be static: the same picture at scale 1.3 (stroke 1 and 2.5), centred under the card, with x 404 of 808 on the card's horizontal centre and the middle of the bundle on its vertical centre. They SHALL NOT straighten after sign-in;
- the dark canvas (16 px margin, radius 20) SHALL stay as the background, with the card in the middle;
- the card SHALL be the full width and at most 440 wide, with padding 32 (`space-7`) and radius 12;
- the page SHALL have margins of 48 at the top and bottom and 32 at the sides;
- the card SHALL open with a block: the `Logo` 20 px high (its word `icon-muted`, the tips `#FA6006`), 12 px (`space-3`) under it "Every number, traceable." in `page-title`; the subtitle SHALL be shown under the heading, as in the full view; the block SHALL be 32 px above the form;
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
- **THEN** the logo is 20 px high, "Every number, traceable." is 12 px under it in `page-title`, the form is 32 px under the block, and the heading "Sign in" is 14/20
