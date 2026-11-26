## ADDED Requirements

### Requirement: The native select

This requirement refines `select.pl-field-native` of "The connection and token forms use the form components": the select stays a native `<select>`, and besides the class it gets a wrapper that draws its chevron, so it is no longer CSS only. Every `select.pl-field-native` of the app (the `SelectInput` of `src/ui` and the operator select of the alert form) SHALL be rendered inside a `span.pl-select` that holds the select and, after it, the design-system `ChevronDownIcon` (Lucide `chevron-down`, 16 px, `aria-hidden`, `pointer-events: none`).

- **Closed field**: the browser's arrow SHALL be off (`appearance: none`). The chevron SHALL be in `icon-subtle`, vertically centred, `space-3` from the field's right edge, and the select SHALL keep `space-2` between its value and the chevron: its right padding is `space-3` + 16 px + `space-2`. Height, border, radius, fill, focus ring, hover, error and disabled stay those of `pl-field-native`. A disabled select's chevron is `text-subtle`.
- **Open list**, only inside `@supports (appearance: base-select)`: the select and its `::picker(select)` SHALL use `appearance: base-select`, and the list SHALL look like the design-system Menu: `surface-popover`, a 1 px `border-strong` border, `radius-widget`, `shadow-popover`, `space-1` padding top and bottom, at least the width of the field and 4 px (`space-1`) below it. Each `option` SHALL look like a `MenuItem`: `size-control-m` high, `0 space-3` padding, the `control` text style in `text-default`, `surface-sunken` on hover and on keyboard focus. The chosen option SHALL be `accent-wash`. The browser's own marks (`::picker-icon` and `option::checkmark`) SHALL be hidden, since the chevron is drawn by the wrapper.
- **Where `appearance: base-select` is not supported** (Firefox, some Safari versions) the open list SHALL be the browser's own, unstyled; the closed field looks the same as above.

The value, the events, the keyboard and the form submission stay those of the native select. The select of the inspector's sort setting (`setting__sort`, not a `pl-field-native`) is not changed here.

#### Scenario: The closed field

- **WHEN** a `SelectInput` "Role" with the value "editor" is rendered
- **THEN** the `select` has `appearance: none`, the chevron after it is 16 px in `icon-subtle` with its right edge `space-3` from the field's right edge, and the select's right padding is `space-3` + 16 px + `space-2`

#### Scenario: The open list where supported

- **GIVEN** a browser where `CSS.supports("appearance", "base-select")` is true
- **WHEN** the "Role" select is opened
- **THEN** its picker has `surface-popover`, `border-strong`, `radius-widget` and `shadow-popover`, each option is `size-control-m` high, and the chosen option is `accent-wash`

#### Scenario: The fallback

- **GIVEN** a browser without `appearance: base-select`
- **WHEN** the "Role" select is opened
- **THEN** the browser's own list opens, and choosing an option sets the value as before

#### Scenario: The chevron does not catch the pointer

- **WHEN** the chevron of a select is clicked
- **THEN** the select receives the click and opens
