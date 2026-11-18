## ADDED Requirements

### Requirement: A menu item can have a leading icon

`MenuItem` SHALL take an optional `leadingIcon`, a 16 px icon before the label in every tone, in `icon-muted` (`status-error` in the `danger` tone), for menus where each item is a type (Add source: "CSV file", "PostgreSQL", "MySQL or MariaDB"). It SHALL be off by default and SHALL NOT change `icon`: a menu without `leadingIcon` SHALL render exactly as before, including the right-hand icon of a danger item. It SHALL be `aria-hidden`.

#### Scenario: A type menu

- **WHEN** a menu holds "CSV file" with `leadingIcon={<FileTextIcon />}`, "PostgreSQL" and "MySQL or MariaDB" with `leadingIcon={<DatabaseIcon />}`
- **THEN** each row shows its icon before the label in `icon-muted`, and the items keep role `menuitem` and their names

#### Scenario: Danger

- **WHEN** a danger item has `leadingIcon` and `icon={<TrashIcon />}`
- **THEN** the leading icon is first, the label next, the trash last, all in `status-error`

#### Scenario: Off by default

- **WHEN** an item has `icon` and no `leadingIcon`
- **THEN** it renders as before: `icon-default` before the label, or last in the danger tone
