## Why

The designer's Figma file (`PTD-Components`, 18 Nov 2026) adds two optional icons to the design system and the Add source flow needs a third source type:

- `MenuItem` (node 253:1829): `showIcon` + `icon`, an optional 16 px leading icon in `icon-muted`, "for menus where each item is a type (Add source: CSV file, PostgreSQL, MySQL or MariaDB). Off by default."
- `Button` (node 50:3): `hasTrailingIcon` + `trailingIcon`, an optional 16 px icon after the label, default chevron-down, "only for buttons that open a menu (Add source)", in the same colour as the leading icon.
- `SourceCard`: `SOURCE_TYPES` has no `mysql` entry although the `mysql-adapter` change adds the type; the file comment already says a new type is one entry.

Decision behind it: the type of a source is chosen in the Add source menu (one item per type); the Connect form then shows a Type `SegmentedControl` (the owner's note). The menu and the form are screens and are not part of this change.

## What Changes

- `MenuItem`: new optional prop `leadingIcon` (16 px, `icon-muted`; `status-error` in the `danger` tone), drawn before the label in every tone. Off by default. The existing `icon` prop is not changed (see design, decision 1).
- `Button`: new optional prop `trailingIcon` (16 px), drawn after the label, in the colour of the leading icon in every variant and state. For a button that opens a menu; the usual one is `ChevronDownIcon`.
- `SourceCard`: `SOURCE_TYPES.mysql = { icon: DatabaseIcon, label: "MySQL" }`; the tests that add and delete this entry by hand use the real one.
- Stories: Menu with icons (CSV file / file-text, PostgreSQL / database, MySQL or MariaDB / database); Button "Add source" with plus on the left and chevron-down on the right.

## Capabilities

### Modified Capabilities

- `controls`: the `Button` requirement (trailing icon).
- `dialog-notice`: the danger menu item requirement (leading icon beside the right-hand one).
- `app-navigation`: a requirement for the `mysql` source type tile.

## Impact

`packages/design-system` (`Button.tsx`, `Menu.tsx`, `SourceCard.tsx`, `styles/`), its tests, `packages/storybook` stories, `docs/design-system.md`, `CHANGELOG.md`. `packages/frontend`: only what the `SOURCE_TYPES` entry needs (its tests, if any, that add or delete `mysql`). The Add source menu and the Connect form are not touched.
