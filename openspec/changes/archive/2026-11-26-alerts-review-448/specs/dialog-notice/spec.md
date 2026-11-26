## MODIFIED Requirements

### Requirement: Dialog shell

The design system SHALL provide `Dialog` `{ type, title, onClose, dirty?, describedBy?, role?, children }`, a modal over the scrim, with one shell for all five types. The scrim SHALL fill the viewport, be `surface-scrim` (a token; light 40 % of `text-default`, dark 60 % black), stack at `--z-modal` and centre the box. The box SHALL be `surface-popover`, with a 1 px `border-strong` border, `radius-widget`, `shadow-popover` (`effect-shadow-popover`), `space-5` padding on all sides and `space-4` between its blocks (a column), `text-default` text and `--ring-offset` set to `surface-popover`. Its width SHALL be 440 px for `confirm`, `danger` and `token` and 480 px for `connect` and `upload`, never wider than the scrim's content box (the scrim has `space-4` padding, so on a phone the box is full width with 16 px margins). The box SHALL never be taller than the viewport (`max-height: 100%`) and SHALL never scroll as a whole, for every type, as the `report` dialog already does: the header and the footer stay in place and only the body between them scrolls. The body is the design-system `DialogBody`; every dialog of the app SHALL put what lies between its header and its footer (texts, fields, lists and the `Notice`s above the footer) in one `DialogBody`. The body SHALL end above the footer, `space-4` from it. While the body can scroll (its content is taller than the room it has), a 1 px `border-default` line SHALL be drawn above the footer, across the width of the box's content, and the footer's top padding SHALL be `space-4`; with nothing to scroll there is no line and the padding stays `space-1`. A dialog with no footer (Version history) scrolls its body to the bottom of the box and draws no line. The header SHALL be a row, `space-2` apart, with the title taking the free width and the close button at the right end. The title SHALL be an `h2` in the `title` text style (Medium 14/20) in `text-default`; it names the dialog (`aria-labelledby`). A `form` that is a direct child of the box SHALL be a column with the same `space-4` gap, so the body and the footer inside it are laid out like the box's own blocks, and it SHALL take the box's free height so its body can scroll. Every length, colour, radius, shadow, text style, duration and curve SHALL be a token variable; the widths 440 and 480 and the stacking number have no token and SHALL be named custom properties in `dialog.css`.

#### Scenario: The box

- **WHEN** a `Dialog` of type `danger` is rendered in the light theme
- **THEN** its box is 440 px wide with the padding, gap, border, radius and shadow above, its title is an `h2` named by the dialog, and the scrim behind it is `surface-scrim`

#### Scenario: Widths

- **WHEN** one dialog of each type is rendered
- **THEN** `confirm`, `danger` and `token` are 440 px wide and `connect` and `upload` 480 px

#### Scenario: A phone

- **WHEN** the viewport is 375 px wide
- **THEN** the box is 343 px wide (full width with 16 px margins) and nothing scrolls horizontally

#### Scenario: A tall dialog

- **WHEN** the content of a `danger`, a `connect` or a `report` dialog is taller than the viewport
- **THEN** the box is not taller than the viewport and does not scroll; its header and footer stay visible, its `DialogBody` scrolls, a 1 px `border-default` line is drawn above the footer, and the scrim does not scroll

#### Scenario: A short dialog

- **WHEN** the content of a dialog fits
- **THEN** nothing scrolls and there is no line above the footer

#### Scenario: A form inside

- **WHEN** a `form` holding a `DialogBody` with fields and a `DialogFooter` is the child of the box
- **THEN** the body and the footer are `space-4` apart, as the blocks of the box are

## ADDED Requirements

### Requirement: An open menu is in the top layer

The popover of the design-system `Menu` SHALL be shown in the browser's top layer while it is open, as a `popover="manual"` element shown with `showPopover()` and hidden with `hidePopover()`, so no stacking context, `z-index` or clipping ancestor of the page can cover or cut it (a row of a list, a widget frame, a scroll box). It SHALL stay in the DOM where it is (a child of the `Menu`), so focus, the keyboard and closing on a click outside are unchanged. Since the top layer ignores the page's positioning, its place SHALL be set from the trigger's box with `position: fixed`: `space-1` (4 px) below the trigger, its right edge on the trigger's right edge for `align="end"` and its left edge on the trigger's left edge for `align="start"`; when it does not fit below the trigger within the viewport and fits above, it SHALL open `space-1` above the trigger instead. It SHALL follow the trigger on scroll and resize while open. Its enter and exit motion are those of "Menus and popovers" (`widget-animations`). Where the Popover API is missing (a test DOM), the menu SHALL show as before, in the page. A list SHALL NOT raise the `z-index` of a row or a cell to put a menu above the rows below it.

#### Scenario: A row menu over the rows below

- **GIVEN** the Alerts page with five `AlertRow`s
- **WHEN** the ⋯ of the first row is opened
- **THEN** its menu is in the top layer (`:popover-open` matches it), every item of it is visible and can be clicked, and the ⋯ buttons of the rows below do not show through it

#### Scenario: The last row of a long page

- **GIVEN** a list whose last row is near the bottom of the viewport
- **WHEN** its ⋯ is opened
- **THEN** the menu opens above the trigger, inside the viewport

#### Scenario: Keyboard

- **WHEN** a menu opened from the keyboard is in the top layer
- **THEN** its first item has focus, the arrows move between the items, and `Escape` closes it and returns focus to the trigger, as before
