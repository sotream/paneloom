## ADDED Requirements

### Requirement: A ghost trigger for the searchable select

The searchable `SelectInput` SHALL take an optional `trigger="ghost"` with an optional `leadingIcon`. A ghost trigger SHALL look like a ghost `Button` of size `s` (`size-control-s` high, no border, no fill at rest, `surface-hover` on hover, the focus ring of a button on keyboard focus) and hold, in one line, the leading icon, the value text (`valueText` of the chosen option, cut as `truncate` says) and `chevron-down`. It SHALL have no visible label; its accessible name SHALL be the `label` followed by the value, as for the framed trigger. Everything else (the keys that open it, `aria-haspopup`, `aria-expanded`, `aria-controls`, the `SelectMenu` popup and its placement, the search, the actions) SHALL be those of the framed trigger. Without `trigger` the framed trigger is unchanged. It SHALL have stories in light and dark: at rest, hovered, keyboard-focused, open, and with a long name cut in the middle.

#### Scenario: A ghost trigger

- **WHEN** a searchable select with `trigger="ghost"`, `label="Data source"`, `leadingIcon` the `database` icon and the value "CRM" is rendered
- **THEN** it is a `button` with no border, the icon, "CRM" and a chevron, named "Data source CRM", with `aria-haspopup="listbox"`; it is `size-control-s` high and its fill is `surface-hover` while hovered

#### Scenario: The framed trigger is unchanged

- **WHEN** the "Time zone" searchable select is rendered with no `trigger`
- **THEN** it looks and behaves as before this change
