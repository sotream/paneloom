## MODIFIED Requirements

### Requirement: Access icons

The design system SHALL export the icons `SearchIcon` (Lucide `search`), `UserIcon` (`user`), `UsersIcon` (`users`), `KeyRoundIcon` (`key-round`), `LockIcon` (`lock`) and `CopyIcon` (`copy`), from the pinned `lucide-react`, each 16 px by default with the `pl-icon` class and `aria-hidden="true"`, like the existing icons of `icons.tsx`. `SearchIcon`, `UserIcon`, `UsersIcon`, `KeyRoundIcon` and `LockIcon` have no hover gesture. `CopyIcon` has the `copy` gesture (the front sheet peels off), which plays when a `Button`, `IconButton` or `MenuItem` around it is hovered or focused; where it is not in a control it stays still. `LoaderCircleIcon` already exists and is reused.

#### Scenario: The icons (Figma 509:13800, 509:13808, 509:13820, 509:13828, 593:22075)

- **WHEN** each new icon is rendered with no props
- **THEN** it is a 16 px `svg` with the class `pl-icon` and `aria-hidden="true"`, drawn from the Lucide icon of its name; `CopyIcon` also has the class `pl-gesture--copy`

#### Scenario: A size

- **WHEN** `LockIcon` is rendered with `size={12}`
- **THEN** it is 12 px
