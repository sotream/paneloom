## ADDED Requirements

### Requirement: Access icons

The design system SHALL export the icons `SearchIcon` (Lucide `search`), `UserIcon` (`user`), `UsersIcon` (`users`), `KeyRoundIcon` (`key-round`), `LockIcon` (`lock`) and `CopyIcon` (`copy`), from the pinned `lucide-react`, each 16 px by default with the `pl-icon` class and `aria-hidden="true"`, like the existing icons of `icons.tsx`. They have no hover gesture. `LoaderCircleIcon` already exists and is reused.

#### Scenario: The icons (Figma 509:13800, 509:13808, 509:13820, 509:13828, 593:22075)

- **WHEN** each new icon is rendered with no props
- **THEN** it is a 16 px `svg` with the class `pl-icon` and `aria-hidden="true"`, drawn from the Lucide icon of its name

#### Scenario: A size

- **WHEN** `LockIcon` is rendered with `size={12}`
- **THEN** it is 12 px

### Requirement: Radio and RadioOption

The design system SHALL provide `Radio`, a native `input type="radio"` drawn as a 16 px circle, and `RadioOption` `{ name, value, checked, onChange, label, description?, disabled? }`, a `Radio` with its label and description, for a choice of one among a few options shown at once. The input SHALL stay native (keyboard, grouping by `name`, the form value and the arrow keys between options of a group are the browser's).

- `Radio`: `appearance: none`, 16 px, a 1 px `border-control` circle on `surface-default`; checked, a filled `accent-fill` circle with a `text-on-accent` dot of 6 px in its centre; on keyboard focus (`:focus-visible`) the focus ring of `TextField`; disabled, `border-default` and, checked, the fill in `text-subtle`, with `cursor: not-allowed`.
- `RadioOption`: a `label` element that holds the `Radio` and a column, `space-2` apart, the radio aligned with the first line; the label text in `body` and `text-default`; the description under it in `label` and `text-muted`, wrapping; at least 56 px high when it has a description. The `Radio` SHALL be described by the description (`aria-describedby`). Disabled, the label text is `text-muted` and the description stays readable (`text-muted`), and a click on it does nothing.
- A group of options SHALL be a `fieldset` with a `legend`; the design system does not add a group component.

Every colour, size and text style SHALL be a token; the 16 px and the 6 px have no token and SHALL be named custom properties in the stylesheet of the radio.

#### Scenario: The states (Figma 512:13861, 512:13901)

- **WHEN** a `RadioOption` is rendered unchecked, checked, focused by keyboard, and disabled in each check state, in the light and the dark theme
- **THEN** each looks as above, the input is an `input type="radio"`, and the a11y check passes with no allowlist entry

#### Scenario: Keyboard

- **GIVEN** two `RadioOption`s with the same `name` in a `fieldset`, the first checked
- **WHEN** focus is on the first and the person presses ArrowDown
- **THEN** the second is checked and has focus, and `onChange` is called once with its value

#### Scenario: Disabled

- **WHEN** the person clicks a disabled `RadioOption`
- **THEN** nothing changes, `onChange` is not called, and its description is still read with the radio

### Requirement: Combobox and ComboboxMenu

The design system SHALL provide `Combobox` `{ label, placeholder, value, onValueChange, open, activeId?, onKeyDown?, children }`, a text field that filters a list shown under it, and `ComboboxMenu`, that list. They follow the ARIA combobox pattern with a listbox popup.

- `Combobox`: a field 32 px high with the look of `TextField` (`border-control`, `radius-control`, `surface-default`, the `control` text style, `text-subtle` placeholder, the same hover, focus and disabled states), the `search` icon (16 px, `icon-muted`, `aria-hidden`) at its left with `space-2` between it and the text. The `input` SHALL have `role="combobox"`, `aria-expanded` (the `open` prop), `aria-controls` naming the `ComboboxMenu`, `aria-autocomplete="list"`, `aria-activedescendant` naming the active option while one is active, and an accessible name (`label`; the visible heading above the field may be that name).
- `ComboboxMenu`: a `role="listbox"` popup under the field, 4 px (`space-1`) below it and as wide as it, with the look of the design-system `Menu` (`surface-popover`, 1 px `border-strong`, `radius-widget`, `shadow-popover`, `space-1` padding top and bottom), in the top layer like an open menu ("An open menu is in the top layer"), at most 320 px high and scrolling past that. Its options SHALL be `role="option"` rows with the look of a `MenuItem` (`size-control-m` high, `0 space-3` padding, the `control` text style, an optional 16 px leading icon in `icon-muted`), `surface-sunken` when active; it can hold `MenuSection`s and a `MenuMessage` (`dialog-notice`, "Menu sections and messages").
- Keys, with focus staying in the field: ArrowDown and ArrowUp move the active option (and open the menu when it is closed and has options), skipping section labels and messages; Enter chooses the active option; Escape closes an open menu and, only when it is closed, is left to the dialog; typing changes the value and keeps the menu open. A pointer click on an option chooses it. Choosing SHALL NOT move focus out of the field.

#### Scenario: The field (Figma 509:13853)

- **WHEN** a `Combobox` is rendered empty and filled, at rest and with keyboard focus, in both themes
- **THEN** it is 32 px high with the `search` icon at its left, the placeholder "Search by name, or type a group" in `text-subtle` when empty, and the focus ring of `TextField` when focused

#### Scenario: Results (Figma 510:13807)

- **WHEN** the menu is open with a section "People" holding "Finn Larsen" and "Fiona Chen" and a section "Groups" holding "finance" and "Add group “fin”"
- **THEN** the field has `aria-expanded="true"`, the popup is a `listbox` with four `option`s in two groups, and ArrowDown twice makes "Fiona Chen" active through `aria-activedescendant` while focus stays in the field

#### Scenario: Empty and loading (Figma 510:13861, 510:13881)

- **WHEN** the menu shows a `MenuMessage` `empty` "No people match “xyz”." with the option "Add group “xyz”", and later only a `MenuMessage` `loading` "Searching…"
- **THEN** in the first case ArrowDown makes "Add group “xyz”" active and the message is skipped; in the second there is no option to make active

#### Scenario: Escape

- **GIVEN** a `Combobox` with its menu open inside a dialog
- **WHEN** the person presses Escape once, then again
- **THEN** the first Escape closes the menu and leaves the dialog open, and the second is the dialog's
