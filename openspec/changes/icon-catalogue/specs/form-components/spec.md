## MODIFIED Requirements

### Requirement: Form icons

The design system SHALL export the icons `EyeIcon`, `UploadIcon` (`upload`), `FileTextIcon` (`file-text`) and `CircleAlertIcon` (`circle-alert`) next to the existing ones, with the same props (`size` default 16, `className` default `pl-icon`) and `aria-hidden="true"`; the button or text around an icon carries the name. `UploadIcon`, `FileTextIcon` and `CircleAlertIcon` are the Lucide icons of their names. `EyeIcon` is the Lucide `eye` in a `<g>` under a mask with a separate slash, and takes `shown`: with it the slash is drawn, without it (the default) erased. There SHALL be no `EyeOffIcon` (Lucide `eye-off` has a broken outline). `TrashIcon` SHALL stay Lucide `trash-2` and `MoonIcon` and `SunIcon` SHALL stay as they are; no other icon SHALL be drawn by hand.

#### Scenario: The new icons

- **WHEN** `UploadIcon`, `FileTextIcon` and `CircleAlertIcon` are rendered
- **THEN** each is an `svg` of 16 px with `aria-hidden="true"` and the class `pl-icon`, and it is the Lucide icon of its name

#### Scenario: The eye

- **WHEN** `EyeIcon` is rendered, and then with `shown`
- **THEN** it is a 16 px `svg` with `aria-hidden="true"` and the class `pl-icon pl-eye pl-gesture--eye`, whose `<g>` holds the Lucide `eye`, with `data-shown` "false" and then "true"

#### Scenario: The existing icons

- **WHEN** `TrashIcon`, `MoonIcon` and `SunIcon` are rendered
- **THEN** they are the Lucide `trash-2`, `moon` and `sun`

### Requirement: Access icons

The design system SHALL export the icons `SearchIcon` (Lucide `search`), `UserIcon` (`user`), `UsersIcon` (`users`), `KeyRoundIcon` (`key-round`), `LockIcon` (`lock`) and `CopyIcon` (`copy`), from the pinned `lucide-react`, each 16 px by default with the `pl-icon` class and `aria-hidden="true"`, like the existing icons of `icons.tsx`. `SearchIcon`, `UserIcon`, `UsersIcon`, `KeyRoundIcon` and `LockIcon` have no hover gesture. `CopyIcon` has the `copy` gesture (the front sheet peels off), which plays when a `Button`, `IconButton` or `MenuItem` around it is hovered or focused; where it is not in a control it stays still. `LoaderCircleIcon` already exists and is reused.

#### Scenario: The icons (Figma 509:13800, 509:13808, 509:13820, 509:13828, 593:22075)

- **WHEN** each new icon is rendered with no props
- **THEN** it is a 16 px `svg` with the class `pl-icon` and `aria-hidden="true"`, drawn from the Lucide icon of its name; `CopyIcon` also has the class `pl-gesture--copy`

#### Scenario: A size

- **WHEN** `LockIcon` is rendered with `size={12}`
- **THEN** it is 12 px
