# illustrations Specification

## Purpose
TBD - created by archiving change empty-state-illustrations. Update Purpose after archive.

## Requirements

### Requirement: The illustration files

The repository SHALL hold the designer's nine illustrations (Figma "Illustration / 1 · First dashboard" to "8 · Ask AI", light theme, delivered on #745 as `paneloom-01-light.svg` to `paneloom-08-light.svg`, and the ninth, "Not found", delivered on #907 as `paneloom-09.svg`, 440 × 240, colours from tokens) as SVG files in `packages/design-system/src/illustrations/`: `paneloom-01.svg` (First dashboard), `paneloom-02.svg` (No data yet), `paneloom-03.svg` (Viewer, no dashboards), `paneloom-04.svg` (Sources), `paneloom-05.svg` (Alerts), `paneloom-06.svg` (Reports), `paneloom-07.svg` (Empty canvas) and `paneloom-08.svg` (Ask AI) and `paneloom-09.svg` (Not found). Each file SHALL be her file with only these edits: every colour value is replaced by the token its element names (the next requirement); the `id`s are prefixed with the file name (`paneloom-04-…`) and every reference to them follows, so two illustrations on one page cannot share an id; a `<title>`, `<desc>` or `<metadata>` is removed; the root `svg` loses `role` and `aria-label` and carries `aria-hidden="true"` and `focusable="false"`. Her shapes, sizes, `viewBox` and opacities (`opacity`, `fill-opacity`, `stroke-opacity`, 0.08 to 0.6) SHALL NOT change. The files are checked in and served from the app's own build; nothing is loaded from another origin.

#### Scenario: Eight files

- **WHEN** `packages/design-system/src/illustrations/` is listed
- **THEN** it holds `paneloom-01.svg` to `paneloom-09.svg`, and the `viewBox` of 01 to 06 and of 09 is 440 by 240, of 07 720 by 320 and of 08 240 by 160

#### Scenario: Ids do not collide

- **WHEN** the `id` attributes of all nine files are collected
- **THEN** each starts with its file's name and no two are equal

#### Scenario: Opacities are kept

- **WHEN** a file is compared with the designer's file of the same name
- **THEN** every `opacity`, `fill-opacity` and `stroke-opacity` value is the same, and the only other differences are the colour values, the id prefix, the removed `<title>`, `<desc>` or `<metadata>`, the removed root `role` and `aria-label`, and the two added root attributes

### Requirement: Illustration colours are tokens

Every element of an illustration that the designer coloured carries `data-token="<token>"`, gradient stops included. In the checked-in file, each colour value of that element (`fill`, `stroke`, `stop-color`) SHALL be `var(--color-<token>)` for its `data-token`, so the drawing follows the theme. The tokens SHALL be among `surface-default`, `surface-popover`, `surface-sunken`, `surface-skeleton-strong`, `border-default`, `border-strong`, `border-control` and `accent-illustration`. The files SHALL hold no colour literal (no `#…`, `rgb(`, `hsl(` or named colour other than `none`, `transparent` and `currentColor`); a `fill` or `stroke` MAY also be `url(#<an id of the same file>)` for a gradient.

#### Scenario: No literal

- **WHEN** the eight files are searched for `#` followed by three to eight hex digits, `rgb(`, `hsl(` and named colours
- **THEN** there is no match outside `url(#…)` references

#### Scenario: The value follows its token

- **WHEN** every element with `data-token` is read
- **THEN** each of its `fill`, `stroke` and `stop-color` values is `var(--color-` + its `data-token` + `)`, and every `data-token` is one of the eight tokens above

#### Scenario: Dark theme

- **WHEN** an illustration is drawn with the dark theme
- **THEN** its computed colours are the dark values of the tokens, with no change to the file

### Requirement: Nothing in an illustration loads or runs

An illustration file SHALL contain no `<script>`, no event handler attribute, no `href` or `xlink:href` to another file or origin, no `<image>`, no `<foreignObject>`, no `<style>` element and no `style` attribute (the CSP allows no inline style), and no URL other than the `xmlns` namespace `http://www.w3.org/2000/svg`. A `url(` SHALL only point to an id of the same file.

#### Scenario: Nothing that loads or runs

- **WHEN** each file is searched for `<script`, ` on[a-z]+=`, `href`, `<image`, `foreignObject`, `<style`, ` style=`, `@import` and `url(` not followed by `#`
- **THEN** there is no match

#### Scenario: The build stays self-contained

- **WHEN** `vite build` has run and `dist` is searched for URLs as `app-shell` "No external requests and a self-contained build" says
- **THEN** the illustrations add no URL to the list that requirement allows

### Requirement: The Illustration component

`@paneloom/design-system` SHALL export `Illustration` with the prop `name` (`"paneloom-01"` to `"paneloom-09"`). It SHALL draw the file inline as SVG markup (not as an `<img>`, which cannot read the page's CSS variables), at its drawn size (440 × 240 for 01 to 06 and 09, 720 × 320 for 07, 240 × 160 for 08) and never wider than its container: in a narrower container it scales down and keeps its ratio, so no page scrolls sideways at 320 px. No screen hides an illustration because the window or the container is narrow. It is decoration next to a heading: `aria-hidden`, not focusable, no accessible name, and it takes no pointer events. `accent-illustration` is used by illustrations only, never by a control, a link, a focus ring, a selection or a status.

#### Scenario: Decoration

- **WHEN** `Illustration` `name="paneloom-04"` is rendered
- **THEN** its `svg` has `aria-hidden="true"`, is not in the tab order, has no `title`, and the axe check passes

#### Scenario: Scales down

- **WHEN** an `EmptyState` with an illustration is shown in a 320 px window
- **THEN** the illustration is as wide as the content box, its ratio is 440:240, and the page has no horizontal scroll

### Requirement: Where each illustration goes

The app SHALL show these illustrations:

| Where | Illustration |
| --- | --- |
| Dashboards, empty, the person can create (editor, admin, with a source) | `paneloom-01` |
| Dashboards, empty, no source yet (admin and editor) | `paneloom-02` |
| Dashboards, empty, viewer | `paneloom-03` |
| Sources, empty, admin | `paneloom-04` |
| Sources, empty, no access (editor, viewer) | `paneloom-02` |
| Monitoring → Alerts, empty | `paneloom-05` |
| Monitoring → Reports, empty | `paneloom-06` |
| The start screen of a dashboard, the data step and the describe step (`dashboard-start-screen`) | `paneloom-07`, smaller than 720 × 320, as in Figma 747:27074 |
| The canvas of "Start from an idea" (no widget, a conversation) | `paneloom-07` |
| The canvas of an empty dashboard for a person who cannot send ("This dashboard is empty.") | `paneloom-07` |
| The not-found screens: a wrong address, a dashboard, a source (`app-navigation` "The not-found screens") | `paneloom-09` |

A screen SHALL show one illustration at most. The Ask AI panel SHALL show none: `paneloom-08` is not shown anywhere in the app (the file and the `Illustration` name stay, for a later place). On a canvas the illustration SHALL be centred above its text, `space-6` (24 px) above it.

#### Scenario: Each place

- **WHEN** each place of the table is shown in its empty state
- **THEN** it shows the illustration of its row, and no other picture

#### Scenario: The canvas and the panel together

- **GIVEN** an editor on a dashboard with no widget and a conversation, the Ask AI panel open
- **WHEN** the page is shown
- **THEN** the canvas shows `paneloom-07`, the panel shows no illustration, and the document holds one illustration and no duplicate `id`
